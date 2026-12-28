"""
User module utilities — S3 upload/delete helpers and file validation.
"""
import uuid
import mimetypes
from typing import Optional

import boto3
from botocore.exceptions import ClientError
from fastapi import UploadFile

from app.core.config import settings
from app.core.exceptions import BadRequestError
from app.core.logger import get_logger

logger = get_logger(__name__)

# Allowed MIME types for profile photos
PHOTO_ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}
PHOTO_MAX_SIZE_MB = 5


def _get_s3_client():
    kwargs = {
        "aws_access_key_id": settings.S3_ACCESS_KEY,
        "aws_secret_access_key": settings.S3_SECRET_KEY,
        "region_name": settings.S3_REGION,
    }
    if settings.S3_ENDPOINT_URL:
        kwargs["endpoint_url"] = settings.S3_ENDPOINT_URL
    return boto3.client("s3", **kwargs)


def _build_public_url(s3_key: str) -> str:
    if settings.S3_PUBLIC_BASE_URL:
        return f"{settings.S3_PUBLIC_BASE_URL.rstrip('/')}/{s3_key}"
    return f"https://{settings.S3_BUCKET_NAME}.s3.{settings.S3_REGION}.amazonaws.com/{s3_key}"


async def validate_photo(file: UploadFile) -> bytes:
    """Validate photo file type and size. Returns file bytes."""
    content = await file.read()
    await file.seek(0)

    size_mb = len(content) / (1024 * 1024)
    if size_mb > PHOTO_MAX_SIZE_MB:
        raise BadRequestError(
            f"Photo exceeds maximum size of {PHOTO_MAX_SIZE_MB}MB",
            error_code="FILE_TOO_LARGE",
        )

    # Detect MIME from content type header or filename
    content_type = file.content_type or ""
    if not content_type:
        guessed, _ = mimetypes.guess_type(file.filename or "")
        content_type = guessed or ""

    if content_type not in PHOTO_ALLOWED_TYPES:
        raise BadRequestError(
            "Photo must be JPEG, PNG, or WebP",
            error_code="INVALID_FILE_TYPE",
        )

    return content


async def validate_document(file: UploadFile, allowed_types: list, max_size_mb: int) -> bytes:
    """Validate document file type and size. Returns file bytes."""
    content = await file.read()
    await file.seek(0)

    size_mb = len(content) / (1024 * 1024)
    if size_mb > max_size_mb:
        raise BadRequestError(
            f"File exceeds maximum size of {max_size_mb}MB",
            error_code="FILE_TOO_LARGE",
        )

    content_type = file.content_type or ""
    if not content_type:
        guessed, _ = mimetypes.guess_type(file.filename or "")
        content_type = guessed or ""

    if content_type not in allowed_types:
        raise BadRequestError(
            f"File type not allowed. Accepted: {', '.join(allowed_types)}",
            error_code="INVALID_FILE_TYPE",
        )

    return content


def upload_to_s3(content: bytes, s3_key: str, content_type: str) -> str:
    """Upload bytes to S3. Returns public URL. Raises on failure."""
    if not settings.S3_BUCKET_NAME or not settings.S3_ACCESS_KEY:
        # Dev mode — return a placeholder URL
        logger.warning("s3_not_configured", s3_key=s3_key)
        return f"https://placeholder.s3.example.com/{s3_key}"

    try:
        client = _get_s3_client()
        client.put_object(
            Bucket=settings.S3_BUCKET_NAME,
            Key=s3_key,
            Body=content,
            ContentType=content_type,
        )
        url = _build_public_url(s3_key)
        logger.info("s3_upload_success", s3_key=s3_key)
        return url
    except ClientError as e:
        logger.error("s3_upload_failed", s3_key=s3_key, exc_info=True)
        from app.core.exceptions import AppException
        raise AppException(500, "File upload failed", "S3_UPLOAD_FAILED") from e


def delete_from_s3(s3_key: str) -> None:
    """Delete object from S3. Logs error but does not raise — non-blocking."""
    if not settings.S3_BUCKET_NAME or not settings.S3_ACCESS_KEY:
        logger.warning("s3_delete_skipped_not_configured", s3_key=s3_key)
        return

    try:
        client = _get_s3_client()
        client.delete_object(Bucket=settings.S3_BUCKET_NAME, Key=s3_key)
        logger.info("s3_delete_success", s3_key=s3_key)
    except ClientError:
        logger.error("s3_delete_failed", s3_key=s3_key, exc_info=True)


def make_photo_s3_key(user_id: str, filename: str) -> str:
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "jpg"
    return f"photos/{user_id}/{uuid.uuid4()}.{ext}"


def make_document_s3_key(user_id: str, doc_type_key: str, filename: str) -> str:
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "bin"
    return f"documents/{user_id}/{doc_type_key}/{uuid.uuid4()}.{ext}"


def generate_presigned_url(s3_key: str, expires_in: int = 300) -> str:
    """
    Generate temporary signed URL for private S3 object.
    """

    if not settings.S3_BUCKET_NAME or not settings.S3_ACCESS_KEY:
        return f"https://kopartner.in/{s3_key}"

    try:
        client = _get_s3_client()

        return client.generate_presigned_url(
            "get_object",
            Params={
                "Bucket": settings.S3_BUCKET_NAME,
                "Key": s3_key,
            },
            ExpiresIn=expires_in,
        )

    except ClientError as e:
        logger.error(
            "s3_presigned_url_failed",
            s3_key=s3_key,
            exc_info=True
        )

        from app.core.exceptions import AppException

        raise AppException(
            500,
            "Failed to generate file URL",
            "S3_URL_GENERATION_FAILED"
        ) from e