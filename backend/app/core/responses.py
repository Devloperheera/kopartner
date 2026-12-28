"""
Standard response envelope for all API endpoints.

Success:  {"success": true,  "message": "...", "data": {...}}
Error:    {"success": false, "message": "...", "error_code": "...", "details": {...}}
"""
import json
from datetime import datetime, date
from decimal import Decimal
from typing import Any, Optional
from fastapi.responses import Response


def _default(obj: Any) -> Any:
    """JSON serializer for types not handled by stdlib json."""
    if isinstance(obj, (datetime, date)):
        return obj.isoformat()
    if isinstance(obj, Decimal):
        return float(obj)
    raise TypeError(f"Object of type {type(obj).__name__} is not JSON serializable")


def _dumps(data: Any) -> str:
    return json.dumps(data, default=_default)


class AppJSONResponse(Response):
    media_type = "application/json"

    def __init__(self, content: Any, status_code: int = 200, **kwargs):
        super().__init__(
            content=_dumps(content),
            status_code=status_code,
            media_type="application/json",
            **kwargs,
        )


def success(
    data: Any = None,
    message: str = "Success",
    status_code: int = 200,
) -> AppJSONResponse:
    return AppJSONResponse(
        content={"success": True, "message": message, "data": data},
        status_code=status_code,
    )


def created(data: Any = None, message: str = "Created successfully") -> AppJSONResponse:
    return success(data=data, message=message, status_code=201)


def error(
    message: str,
    error_code: str = "ERROR",
    status_code: int = 400,
    details: Optional[Any] = None,
) -> AppJSONResponse:
    body: dict = {
        "success": False,
        "message": message,
        "error_code": error_code,
    }
    if details is not None:
        body["details"] = details
    return AppJSONResponse(content=body, status_code=status_code)
