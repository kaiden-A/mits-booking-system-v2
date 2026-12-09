"""Readable error logging and JSON error bodies.

FastAPI's access log only prints the status code, so a rejected request shows
up as a bare ``422 Unprocessable Content``. These handlers log the reason and
the offending fields (with the request body) so the terminal explains what
failed, and return the same readable message to the client.

Register with :func:`install` from ``app.main``.
"""

import json
import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exception_handlers import (
    http_exception_handler as default_http_exception_handler,
)
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

log = logging.getLogger("app.errors")

_SENSITIVE_KEYS = ("password", "token", "secret", "api_key", "apikey", "authorization")
_LOCATION_PREFIXES = {"body", "query", "path", "header", "cookie"}
_MAX_BODY_CHARS = 4000


def configure_logging(level: int = logging.INFO) -> None:
    """Print this app's log records with a consistent prefix.

    Scoped to the ``app`` logger so third-party INFO chatter (httpx,
    SQLAlchemy) stays out of the dev terminal.
    """
    logger = logging.getLogger("app")
    logger.setLevel(level)
    if not logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(logging.Formatter("%(levelname)s:     %(name)s: %(message)s"))
        logger.addHandler(handler)
    logger.propagate = False


def _redact(value: Any) -> Any:
    if isinstance(value, dict):
        return {
            key: "***"
            if any(marker in str(key).lower() for marker in _SENSITIVE_KEYS)
            else _redact(item)
            for key, item in value.items()
        }
    if isinstance(value, list):
        return [_redact(item) for item in value]
    return value


async def _body_preview(request: Request) -> str:
    """Best-effort view of the JSON body; the body is cached by Starlette."""
    try:
        raw = await request.body()
    except Exception:  # pragma: no cover - defensive, never fail error logging
        return "<unreadable>"
    if not raw:
        return "<empty>"
    try:
        text = json.dumps(_redact(json.loads(raw)), ensure_ascii=False, default=str)
    except (ValueError, UnicodeDecodeError):
        text = raw.decode("utf-8", "replace")
    if len(text) > _MAX_BODY_CHARS:
        text = text[:_MAX_BODY_CHARS] + "… (truncated)"
    return text


def _field_name(loc: Any) -> str:
    parts = [str(part) for part in (loc or ()) if part not in _LOCATION_PREFIXES]
    if not parts or all(part.isdigit() for part in parts):
        return "<body>"
    return ".".join(parts)


def _describe(errors: list[dict[str, Any]]) -> list[str]:
    return [
        f"{_field_name(error.get('loc'))}: {error.get('msg', 'invalid value')}"
        for error in errors
    ]


async def validation_error_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    raw_errors = exc.errors()
    problems = _describe(raw_errors)
    log.warning(
        "%s %s -> 422 Unprocessable Content\n  body: %s\n  %s",
        request.method,
        request.url.path,
        await _body_preview(request),
        "\n  ".join(problems) or "no validation details",
    )
    return JSONResponse(
        status_code=422,
        content={
            "error": "Pengesahan gagal: " + ("; ".join(problems) or "input tidak sah"),
            "detail": jsonable_encoder(raw_errors),
        },
    )


async def http_error_handler(
    request: Request, exc: StarletteHTTPException
) -> JSONResponse:
    status_code = exc.status_code
    detail = exc.detail
    line = "%s %s -> %s %s | %s"
    args = (request.method, request.url.path, status_code, _status_text(status_code), detail)
    if status_code >= 500:
        log.error(line, *args)
    elif status_code == 404 and not request.url.path.startswith("/api/"):
        # Unknown non-API paths (static files, favicons) are not useful noise.
        log.debug(line, *args)
    else:
        log.warning(line, *args)
    return await default_http_exception_handler(request, exc)


async def unhandled_error_handler(request: Request, exc: Exception) -> JSONResponse:
    log.error(
        "%s %s -> 500 Ralat dalaman pelayan (%s)",
        request.method,
        request.url.path,
        type(exc).__name__,
        exc_info=exc,
    )
    return JSONResponse(
        status_code=500,
        content={"error": "Ralat dalaman pelayan. Sila cuba lagi."},
    )


def _status_text(status_code: int) -> str:
    return {
        400: "Bad Request",
        401: "Unauthorized",
        403: "Forbidden",
        404: "Not Found",
        405: "Method Not Allowed",
        409: "Conflict",
        422: "Unprocessable Content",
        429: "Too Many Requests",
        500: "Internal Server Error",
    }.get(status_code, "")


def install(app: FastAPI) -> None:
    """Attach the handlers to a FastAPI app."""
    app.add_exception_handler(RequestValidationError, validation_error_handler)
    app.add_exception_handler(StarletteHTTPException, http_error_handler)
    app.add_exception_handler(Exception, unhandled_error_handler)
