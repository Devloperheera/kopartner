"""Admin auth dependency."""
from fastapi import Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from app.core.security import decode_access_token
from app.core.exceptions import UnauthorizedError, ForbiddenError

bearer_scheme = HTTPBearer(auto_error=False)


async def get_current_admin(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
):
    """Validates admin JWT. Returns payload dict."""
    if not credentials:
        raise UnauthorizedError("Admin authentication required")

    payload = decode_access_token(credentials.credentials)
    if payload.get("role") != "admin":
        raise ForbiddenError("Admin access required")

    return payload
