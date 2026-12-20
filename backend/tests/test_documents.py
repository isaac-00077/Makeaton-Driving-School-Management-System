from pathlib import Path

import pytest

from backend.app.core.exceptions import BadRequestError
from backend.app.modules.documents.service import (
    _detect_file_type,
    _resolve_safe_path,
    _sanitize_original_filename,
)

TINY_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00"
    b"\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
)


def test_mime_sniffing_accepts_pdf_png_jpeg_and_rejects_executables() -> None:
    assert _detect_file_type(b"%PDF-1.4 sample") == ("application/pdf", ".pdf")
    assert _detect_file_type(TINY_PNG) == ("image/png", ".png")
    assert _detect_file_type(b"\xff\xd8\xff\xe0\x00\x10JFIF") == ("image/jpeg", ".jpg")

    with pytest.raises(BadRequestError):
        _detect_file_type(b"#!/bin/bash\nrm -rf /")

    with pytest.raises(BadRequestError):
        _detect_file_type(b"MZ\x90\x00fake-exe")


def test_sanitize_filename_blocks_traversal_and_cleans_chars() -> None:
    with pytest.raises(BadRequestError):
        _sanitize_original_filename("../../etc/passwd")

    assert _sanitize_original_filename("C:\\Users\\demo\\id card.pdf") == "id_card.pdf"
    assert _sanitize_original_filename("") == "document"


def test_resolve_safe_path_blocks_traversal(tmp_path: Path, monkeypatch) -> None:
    from backend.app.config import settings

    monkeypatch.setattr(settings, "upload_dir", str(tmp_path))
    valid = _resolve_safe_path("abc123.pdf")
    assert valid.parent == tmp_path.resolve()

    with pytest.raises(BadRequestError):
        _resolve_safe_path("../../etc/passwd")
