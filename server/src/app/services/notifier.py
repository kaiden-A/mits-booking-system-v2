"""Transactional email delivery through the Brevo Python SDK.

Docs: https://developers.brevo.com/docs/send-a-transactional-email
The sender address must be a verified sender (or domain) in the Brevo account.
"""

import logging
import threading
from dataclasses import dataclass
from functools import lru_cache
from html import escape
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


@dataclass
class DeliveryResult:
    ok: bool
    to: str
    original_to: str
    redirected: bool = False
    mocked: bool = False
    message_id: str | None = None


_dev_lock = threading.Lock()
_dev_next = 0


def render_template(template_name: str, **context) -> str:
    return _env.get_template(template_name).render(**context)


@lru_cache
def _client(api_key: str) -> Brevo:
    return Brevo(api_key=api_key, timeout=15.0, max_retries=2)


def _pick_dev_recipient(recipients: list[str]) -> str:
    global _dev_next
    with _dev_lock:
        address = recipients[_dev_next % len(recipients)]
        _dev_next += 1
    return address


def _resolve_recipient(to_email: str) -> tuple[str, bool]:
    settings = get_settings()
    if settings.app_env == "dev" and settings.dev_email_recipients:
        return _pick_dev_recipient(settings.dev_email_recipients), True
    return to_email, False


def _dev_banner(original_to: str, actual_to: str) -> str:
    return (
        '<div style="margin:0 0 16px;padding:10px 14px;border:1px solid #f0c36d;'
        "border-radius:10px;background:#fff7e0;color:#7a4a00;font-family:Arial,"
        'Helvetica,sans-serif;font-size:12px;line-height:1.5;">'
        "<strong>E-MEL DEV</strong> — asalnya kepada "
        f"<strong>{escape(original_to)}</strong>; dihantar kepada "
        f"<strong>{escape(actual_to)}</strong>."
        "</div>"
    )


def _with_dev_banner(html_content: str, original_to: str, actual_to: str) -> str:
    """Inserts the banner inside <body> so the email stays valid HTML."""
    banner = _dev_banner(original_to, actual_to)
    body_start = html_content.lower().find("<body")
    if body_start == -1:
        return banner + html_content
    body_end = html_content.find(">", body_start)
    if body_end == -1:
        return banner + html_content
    return html_content[: body_end + 1] + banner + html_content[body_end + 1 :]


def deliver_html(
    to_email: str,
    subject: str,
    html_content: str,
    to_name: str | None = None,
    tags: list[str] | None = None,
) -> DeliveryResult:
    settings = get_settings()
    actual_to, redirected = _resolve_recipient(to_email)
    subject_out = f"[DEV → {to_email}] {subject}" if redirected else subject
    html_out = _with_dev_banner(html_content, to_email, actual_to) if redirected else html_content

    if not settings.email_enabled or not settings.brevo_api_key:
        logger.info(
            "[email mock] to=%s original=%s subject=%r",
            actual_to,
            to_email,
            subject_out,
        )
        return DeliveryResult(
            ok=True,
            to=actual_to,
            original_to=to_email,
            redirected=redirected,
            mocked=True,
        )

    payload: dict[str, Any] = {
        "sender": SendTransacEmailRequestSender(
            email=settings.email_from,
            name=settings.email_from_name,
        ),
        "to": [SendTransacEmailRequestToItem(email=actual_to, name=to_name)],
        "subject": subject_out,
        "html_content": html_out,
    }
    if tags:
        payload["tags"] = tags

    try:
        response = _client(settings.brevo_api_key).transactional_emails.send_transac_email(
            **payload
        )
    except ApiError as exc:
        logger.warning("[email] Brevo rejected send %s: %s", exc.status_code, exc.body)
        return DeliveryResult(
            ok=False, to=actual_to, original_to=to_email, redirected=redirected
        )
    except httpx.HTTPError as exc:
        logger.warning("[email] Brevo send error: %s", exc)
        return DeliveryResult(
            ok=False, to=actual_to, original_to=to_email, redirected=redirected
        )

    logger.info(
        "[email] sent %s to %s (original=%s, redirected=%s)",
        response.message_id,
        actual_to,
        to_email,
        redirected,
    )
    return DeliveryResult(
        ok=True,
        to=actual_to,
        original_to=to_email,
        redirected=redirected,
        message_id=response.message_id,
    )


def send_html(
    to_email: str,
    subject: str,
    html_content: str,
    to_name: str | None = None,
    tags: list[str] | None = None,
) -> bool:
    return deliver_html(
        to_email,
        subject,
        html_content,
        to_name=to_name,
        tags=tags,
    ).ok
