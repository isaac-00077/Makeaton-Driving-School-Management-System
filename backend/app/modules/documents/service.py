import base64
from datetime import date
import hashlib
from pathlib import Path
import re
import uuid
from uuid import UUID

from fastapi import UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from backend.app.config import settings
from backend.app.core.exceptions import BadRequestError, ConflictError, NotFoundError
from backend.app.database import utc_now
from backend.app.modules.documents.models import (
    DocumentType,
    DocumentVerificationHistory,
    DocumentVerificationStatus,
    LearnerDocument,
    LearnerSignature,
)
from backend.app.modules.documents.schemas import (
    DocumentVerificationUpdate,
    SignatureCreate,
)
from backend.app.modules.enrollments.models import Enrollment
from backend.app.modules.learners.models import Learner

ALLOWED_MAGIC: list[tuple[bytes, str, str]] = [
    (b"%PDF-", "application/pdf", ".pdf"),
    (b"\x89PNG\r\n\x1a\n", "image/png", ".png"),
    (b"\xff\xd8\xff", "image/jpeg", ".jpg"),
]

SAFE_FILENAME_RE = re.compile(r"[^A-Za-z0-9._-]+")


def _upload_root() -> Path:
    root = Path(settings.upload_dir).resolve()
    root.mkdir(parents=True, exist_ok=True)
    return root


def _resolve_safe_path(storage_key: str) -> Path:
    """Resolve storage_key strictly within upload_dir and block any traversal."""
    if "/" in storage_key or "\\" in storage_key or ".." in storage_key:
        raise BadRequestError("Invalid storage reference.")
    root = _upload_root()
    candidate = (root / storage_key).resolve()
    if root not in candidate.parents:
        raise BadRequestError("Invalid storage path.")
    return candidate


def _sanitize_original_filename(filename: str | None) -> str:
    raw = (filename or "document").replace("\\", "/").split("/")[-1].strip()
    if not raw or ".." in (filename or ""):
        raise BadRequestError("Invalid filename.")
    cleaned = SAFE_FILENAME_RE.sub("_", raw)[:200]
    return cleaned or "document"


def _detect_file_type(content: bytes) -> tuple[str, str]:
    for magic, mime, ext in ALLOWED_MAGIC:
        if content.startswith(magic):
            return mime, ext
    raise BadRequestError("Unsupported file type. Only PDF, JPEG, and PNG files are allowed.")


def _write_private_file(storage_key: str, content: bytes) -> Path:
    path = _resolve_safe_path(storage_key)
    path.write_bytes(content)
    try:
        path.chmod(0o600)
    except OSError:
        pass
    return path


def _safe_remove_file(path: Path | None) -> None:
    if path is not None:
        try:
            path.unlink(missing_ok=True)
        except OSError:
            pass


async def upload_learner_document(
    db: Session,
    learner_id: UUID,
    document_type: DocumentType,
    upload: UploadFile,
    expiry_date: date | None,
    uploaded_by_user_id: UUID,
    replaces_document_id: UUID | None = None,
) -> LearnerDocument:
    if db.get(Learner, learner_id) is None:
        raise NotFoundError("Learner not found.")

    if replaces_document_id is not None:
        old_doc = db.get(LearnerDocument, replaces_document_id)
        if old_doc is None or old_doc.learner_id != learner_id:
            raise NotFoundError("Original document to replace not found.")

    raw_name = upload.filename or ""
    if ".." in raw_name or "/" in raw_name or "\\" in raw_name:
        raise BadRequestError("Invalid filename.")
    original_filename = _sanitize_original_filename(raw_name)

    max_bytes = settings.max_upload_size_bytes
    content = await upload.read(max_bytes + 1)
    if not content:
        raise BadRequestError("Uploaded file is empty.")
    if len(content) > max_bytes:
        raise BadRequestError(
            f"File exceeds the maximum allowed size of {max_bytes // (1024 * 1024)} MB."
        )

    mime_type, ext = _detect_file_type(content)
    storage_key = f"{uuid.uuid4().hex}{ext}"
    saved_path: Path | None = None

    try:
        saved_path = _write_private_file(storage_key, content)
        doc = LearnerDocument(
            learner_id=learner_id,
            document_type=document_type.value,
            original_filename=original_filename,
            storage_key=storage_key,
            mime_type=mime_type,
            file_size=len(content),
            expiry_date=expiry_date,
            verification_status=DocumentVerificationStatus.PENDING.value,
            replaces_document_id=replaces_document_id,
            is_current=True,
            uploaded_by_user_id=uploaded_by_user_id,
        )
        db.add(doc)
        db.flush()

        if replaces_document_id is not None:
            old_doc = db.get(LearnerDocument, replaces_document_id)
            if old_doc is not None:
                old_doc.is_current = False
                db.add(
                    DocumentVerificationHistory(
                        document_id=old_doc.id,
                        previous_status=old_doc.verification_status,
                        new_status=old_doc.verification_status,
                        notes=f"Superseded by replacement document {doc.id}",
                        changed_by_user_id=uploaded_by_user_id,
                    )
                )

        db.add(
            DocumentVerificationHistory(
                document_id=doc.id,
                previous_status=None,
                new_status=DocumentVerificationStatus.PENDING.value,
                notes="Document uploaded"
                if replaces_document_id is None
                else f"Uploaded as replacement for {replaces_document_id}",
                changed_by_user_id=uploaded_by_user_id,
            )
        )
        db.commit()
    except Exception:
        db.rollback()
        _safe_remove_file(saved_path)
        raise

    return get_document_or_404(db, doc.id)


def get_document_or_404(db: Session, document_id: UUID) -> LearnerDocument:
    doc = db.scalar(
        select(LearnerDocument)
        .options(selectinload(LearnerDocument.history))
        .where(LearnerDocument.id == document_id)
    )
    if doc is None:
        raise NotFoundError("Document not found.")
    return doc


def list_learner_documents(
    db: Session, learner_id: UUID, include_replaced: bool = True
) -> list[LearnerDocument]:
    if db.get(Learner, learner_id) is None:
        raise NotFoundError("Learner not found.")
    stmt = (
        select(LearnerDocument)
        .options(selectinload(LearnerDocument.history))
        .where(LearnerDocument.learner_id == learner_id)
        .order_by(LearnerDocument.is_current.desc(), LearnerDocument.uploaded_at.desc())
    )
    if not include_replaced:
        stmt = stmt.where(LearnerDocument.is_current == True)
    return list(db.scalars(stmt).all())


def get_document_file(db: Session, document_id: UUID) -> tuple[LearnerDocument, Path]:
    doc = get_document_or_404(db, document_id)
    path = _resolve_safe_path(doc.storage_key)
    if not path.exists():
        raise NotFoundError("Stored document file is unavailable.")
    return doc, path


def verify_document(
    db: Session,
    document_id: UUID,
    payload: DocumentVerificationUpdate,
    verified_by_user_id: UUID,
) -> LearnerDocument:
    doc = get_document_or_404(db, document_id)
    prev = doc.verification_status
    new_status = payload.verification_status.value

    if new_status == DocumentVerificationStatus.REJECTED.value and not payload.verification_notes:
        raise ConflictError("Please provide verification notes explaining why the document was rejected.")

    doc.verification_status = new_status
    doc.verification_notes = payload.verification_notes
    doc.verified_by_user_id = verified_by_user_id
    doc.verified_at = utc_now()

    db.add(
        DocumentVerificationHistory(
            document_id=doc.id,
            previous_status=prev,
            new_status=new_status,
            notes=payload.verification_notes,
            changed_by_user_id=verified_by_user_id,
        )
    )
    db.commit()
    return get_document_or_404(db, document_id)


def create_learner_signature(
    db: Session,
    learner_id: UUID,
    payload: SignatureCreate,
    recorded_by_user_id: UUID,
) -> LearnerSignature:
    """Capture an immutable electronic signature PNG (prototype only, not a DSC/eSign)."""
    if db.get(Learner, learner_id) is None:
        raise NotFoundError("Learner not found.")
    if not payload.consent_confirmed:
        raise ConflictError("Learner must confirm agreement consent before saving a signature.")

    if payload.enrollment_id is not None:
        enr = db.get(Enrollment, payload.enrollment_id)
        if enr is None or enr.learner_id != learner_id:
            raise NotFoundError("Enrollment not found for this learner.")

    data_url = payload.signature_data_url.strip()
    if not data_url.startswith("data:image/png;base64,"):
        raise BadRequestError("Signature must be submitted as a PNG data URL.")
    b64_part = data_url.split(",", 1)[1].strip()
    if not b64_part:
        raise BadRequestError("Signature image cannot be empty.")

    try:
        png_bytes = base64.b64decode(b64_part, validate=True)
    except Exception as exc:
        raise BadRequestError("Invalid base64 signature encoding.") from exc

    if not png_bytes.startswith(b"\x89PNG\r\n\x1a\n") or len(png_bytes) < 120:
        raise BadRequestError("Invalid or empty PNG signature image.")
    if len(png_bytes) > 1_000_000:
        raise BadRequestError("Signature image exceeds 1 MB limit.")

    agreement_hash = hashlib.sha256(payload.agreement_text.encode("utf-8")).hexdigest()
    storage_key = f"sig_{uuid.uuid4().hex}.png"
    saved_path: Path | None = None

    try:
        saved_path = _write_private_file(storage_key, png_bytes)
        sig = LearnerSignature(
            learner_id=learner_id,
            enrollment_id=payload.enrollment_id,
            storage_key=storage_key,
            agreement_version=payload.agreement_version.strip(),
            agreement_text=payload.agreement_text,
            agreement_hash=agreement_hash,
            consent_confirmed=True,
            recorded_by_user_id=recorded_by_user_id,
        )
        db.add(sig)
        db.commit()
    except Exception:
        db.rollback()
        _safe_remove_file(saved_path)
        raise

    db.refresh(sig)
    return sig


def list_learner_signatures(db: Session, learner_id: UUID) -> list[LearnerSignature]:
    if db.get(Learner, learner_id) is None:
        raise NotFoundError("Learner not found.")
    return list(
        db.scalars(
            select(LearnerSignature)
            .where(LearnerSignature.learner_id == learner_id)
            .order_by(LearnerSignature.signed_at.desc())
        ).all()
    )


def get_signature_file(db: Session, signature_id: UUID) -> tuple[LearnerSignature, Path]:
    sig = db.get(LearnerSignature, signature_id)
    if sig is None:
        raise NotFoundError("Signature not found.")
    path = _resolve_safe_path(sig.storage_key)
    if not path.exists():
        raise NotFoundError("Stored signature image is unavailable.")
    return sig, path
