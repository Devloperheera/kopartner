"""
Standard HTTP exception classes with error_code support.
All exceptions produce the standard response envelope via the handler in main.py.
"""
from fastapi import HTTPException, status


class AppException(HTTPException):
    """Base class — carries an error_code in addition to detail."""
    def __init__(self, status_code: int, detail: str, error_code: str):
        super().__init__(status_code=status_code, detail=detail)
        self.error_code = error_code


class BadRequestError(AppException):
    def __init__(self, detail: str, error_code: str = "BAD_REQUEST"):
        super().__init__(status.HTTP_400_BAD_REQUEST, detail, error_code)


class UnauthorizedError(AppException):
    def __init__(self, detail: str = "Not authenticated", error_code: str = "UNAUTHORIZED"):
        super().__init__(status.HTTP_401_UNAUTHORIZED, detail, error_code)


class ForbiddenError(AppException):
    def __init__(self, detail: str = "Access denied", error_code: str = "FORBIDDEN"):
        super().__init__(status.HTTP_403_FORBIDDEN, detail, error_code)


class NotFoundError(AppException):
    def __init__(self, detail: str = "Resource not found", error_code: str = "NOT_FOUND"):
        super().__init__(status.HTTP_404_NOT_FOUND, detail, error_code)


class ConflictError(AppException):
    def __init__(self, detail: str, error_code: str = "CONFLICT"):
        super().__init__(status.HTTP_409_CONFLICT, detail, error_code)


class RateLimitError(AppException):
    def __init__(self, detail: str = "Too many requests", error_code: str = "RATE_LIMITED"):
        super().__init__(status.HTTP_429_TOO_MANY_REQUESTS, detail, error_code)


class OTPInvalidError(BadRequestError):
    def __init__(self, detail: str = "Invalid OTP"):
        super().__init__(detail, error_code="OTP_INVALID")


class OTPExpiredError(BadRequestError):
    def __init__(self):
        super().__init__("Invalid or expired OTP. Please request a new one.", error_code="OTP_EXPIRED")


class OTPMaxAttemptsError(BadRequestError):
    def __init__(self):
        super().__init__("Too many wrong attempts. Request a new OTP.", error_code="OTP_MAX_ATTEMPTS")


class OTPAlreadySentError(RateLimitError):
    def __init__(self, retry_after: int):
        super().__init__(
            detail=f"OTP already sent. Try again in {retry_after} seconds.",
            error_code="OTP_ALREADY_SENT",
        )
        self.retry_after = retry_after


class TokenExpiredError(UnauthorizedError):
    def __init__(self):
        super().__init__("Token has expired", error_code="TOKEN_EXPIRED")


class TokenInvalidError(UnauthorizedError):
    def __init__(self):
        super().__init__("Invalid token", error_code="TOKEN_INVALID")


class TokenRevokedError(UnauthorizedError):
    def __init__(self):
        super().__init__("Token has been revoked", error_code="TOKEN_REVOKED")
