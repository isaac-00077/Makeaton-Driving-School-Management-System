from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from backend.app.core.dependencies import require_admin
from backend.app.database import get_db
from backend.app.modules.auth.models import User
from backend.app.modules.documents import service
from backend.app.modules.documents.models import DocumentType
from backend.app.modules.documents.schemas import (
    DocumentVerificationUpdate,
    LearnerDocumentResponse,
    SignatureCreate,
    SignatureResponse,
)

router = APIRouter(tags=["Documents & Signatures"])
DB = Annotated[Session, Depends(get_db)]
Admin = Annotated[User, Depends(require_admin)]


@router.post(
    "/learners/{learner_id}/documents",
    response_model=LearnerDocumentResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_document(
    learner_id: UUID,
    db: DB,
    admin: Admin,
    document_type: DocumentType = Form(...),
    file: UploadFile = File(...),
    expiry_date: date | None = Form(default=None),
) -> LearnerDocumentResponse:
    doc = await service.upload_learner_document(
        db, learner_id, document_type, file, expiry_date, admin.id
    )
    return LearnerDocumentResponse.model_validate(doc)


@router.get("/learners/{learner_id}/documents", response_model=list[LearnerDocumentResponse])
def get_learner_documents(
    learner_id: UUID,
    db: DB,
    _: Admin,
    include_replaced: bool = Query(default=True),
) -> list[LearnerDocumentResponse]:
    return [
        LearnerDocumentResponse.model_validate(d)
        for d in service.list_learner_documents(db, learner_id, include_replaced)
    ]


@router.get("/documents/{document_id}/download")
def download_document(document_id: UUID, db: DB, _: Admin) -> FileResponse:
    doc, path = service.get_document_file(db, document_id)
    return FileResponse(
        path=path,
        media_type=doc.mime_type,
        filename=doc.original_filename,
        headers={"X-Content-Type-Options": "nosniff"},
    )


@router.get("/documents/{document_id}/preview")
def preview_document(document_id: UUID, db: DB, _: Admin) -> FileResponse:
    doc, path = service.get_document_file(db, document_id)
    return FileResponse(
        path=path,
        media_type=doc.mime_type,
        headers={
            "Content-Disposition": f'inline; filename="{doc.original_filename}"',
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.patch("/documents/{document_id}/verification", response_model=LearnerDocumentResponse)
def update_document_verification(
    document_id: UUID,
    payload: DocumentVerificationUpdate,
    db: DB,
    admin: Admin,
) -> LearnerDocumentResponse:
    doc = service.verify_document(db, document_id, payload, admin.id)
    return LearnerDocumentResponse.model_validate(doc)


@router.post(
    "/documents/{document_id}/replace",
    response_model=LearnerDocumentResponse,
    status_code=status.HTTP_201_CREATED,
)
async def replace_document(
    document_id: UUID,
    db: DB,
    admin: Admin,
    file: UploadFile = File(...),
    expiry_date: date | None = Form(default=None),
) -> LearnerDocumentResponse:
    old = service.get_document_or_404(db, document_id)
    doc = await service.upload_learner_document(
        db,
        old.learner_id,
        DocumentType(old.document_type),
        file,
        expiry_date,
        admin.id,
        replaces_document_id=old.id,
    )
    return LearnerDocumentResponse.model_validate(doc)


@router.post(
    "/learners/{learner_id}/signatures",
    response_model=SignatureResponse,
    status_code=status.HTTP_201_CREATED,
)
def save_signature(
    learner_id: UUID,
    payload: SignatureCreate,
    db: DB,
    admin: Admin,
) -> SignatureResponse:
    sig = service.create_learner_signature(db, learner_id, payload, admin.id)
    return SignatureResponse.model_validate(sig)


@router.get("/learners/{learner_id}/signatures", response_model=list[SignatureResponse])
def get_signatures(learner_id: UUID, db: DB, _: Admin) -> list[SignatureResponse]:
    return [SignatureResponse.model_validate(s) for s in service.list_learner_signatures(db, learner_id)]


@router.get("/signatures/{signature_id}/image")
def get_signature_image(signature_id: UUID, db: DB, _: Admin) -> FileResponse:
    _, path = service.get_signature_file(db, signature_id)
    return FileResponse(
        path=path,
        media_type="image/png",
        headers={"X-Content-Type-Options": "nosniff"},
    )
