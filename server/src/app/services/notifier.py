"""Transactional email delivery through the Brevo Python SDK.

Docs: https://developers.brevo.com/docs/send-a-transactional-email
The sender address must be a verified sender (or domain) in the Brevo account.
"""

import logging
from functools import lru_cache
from pathlib import Path
from typing import Any

import httpx
from brevo import Brevo
from brevo.core.api_error import ApiError
from brevo.transactional_emails import (
    SendTransacEmailRequestSender,
    SendTransacEmailRequestToItem,
)
from jinja2 import Environment, FileSystemLoader, select_autoescape

from app.config import get_settings

logger = logging.getLogger(__name__)

TEMPLATES_DIR = Path(__file__).resolve().parent.parent.parent.parent / "templates" / "emails"

_env = Environment(
    loader=FileSystemLoader(str(TEMPLATES_DIR)),
    autoescape=select_autoescape(["html"]),
)


def render_template(template_name: str, **context) -> str:
    return _env.get_template(template_name).render(**context)


@lru_cache
def _client(api_key: str) -> Brevo:
    return Brevo(api_key=api_key, timeout=15.0, max_retries=2)


def send_html(
    to_email: str,
    subject: str,
    html_content: str,
    to_name: str | None = None,
    tags: list[str] | None = None,
) -> bool:
    settings = get_settings()
    if not settings.email_enabled or not settings.brevo_api_key:
        logger.info("[email mock] to=%s subject=%r", to_email, subject)
        return True

    payload: dict[str, Any] = {
        "sender": SendTransacEmailRequestSender(
            email=settings.email_from,
            name=settings.email_from_name,
        ),
        "to": [SendTransacEmailRequestToItem(email=to_email, name=to_name)],
        "subject": subject,
        "html_content": html_content,
    }
    if tags:
        payload["tags"] = tags

    try:
        response = _client(settings.brevo_api_key).transactional_emails.send_transac_email(
            **payload
        )
    except ApiError as exc:
        logger.warning("[email] Brevo rejected send %s: %s", exc.status_code, exc.body)
        return False
    except httpx.HTTPError as exc:
        logger.warning("[email] Brevo send error: %s", exc)
        return False

    logger.info("[email] sent %s to %s", response.message_id, to_email)
    return True
