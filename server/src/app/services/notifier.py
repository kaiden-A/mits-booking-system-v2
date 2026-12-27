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
    SendTransacEmailRequestMessageVersionsItem,
    SendTransacEmailRequestMessageVersionsItemToItem,
    SendTransacEmailRequestSender,
    SendTransacEmailRequestToItem,
)
from jinja2 import Environment, FileSystemLoader, select_autoescape

from app.config import get_settings

logger = logging.getLogger(__name__)

TEMPLATES_DIR = Path(__file__).resolve().parent.parent.parent.parent / "templates" / "emails"

# =============================================================================
# TODO(TEST ONLY): DELETE THIS BLOCK WHEN TESTING IS FINISHED.
# @mitsai.com addresses are fake test accounts that do not exist. Redirect
# their mail to a real inbox so booking and reminder emails can be verified.
# =============================================================================
TEST_RECIPIENT_DOMAIN = "@mitsai.com"
TEST_RECIPIENT_REDIRECT = "kaidenadev@gmail.com"


def _redirect_test_recipient(to_email: str) -> str:
    if (to_email or "").strip().lower().endswith(TEST_RECIPIENT_DOMAIN):
        return TEST_RECIPIENT_REDIRECT
    return to_email


# =============================================================================
# END OF TEST-ONLY REDIRECT BLOCK.
# =============================================================================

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
    # TODO(TEST ONLY): remove this redirect when testing is finished.
    recipient = _redirect_test_recipient(to_email)
    if recipient != to_email:
        logger.info("[email][TEST] redirected %s -> %s", to_email, recipient)

    if not settings.email_enabled or not settings.brevo_api_key:
        logger.info("[email mock] to=%s subject=%r", recipient, subject)
        return True

    payload: dict[str, Any] = {
        "sender": SendTransacEmailRequestSender(
            email=settings.email_from,
            name=settings.email_from_name,
        ),
        "to": [SendTransacEmailRequestToItem(email=recipient, name=to_name)],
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

    logger.info("[email] sent %s to %s", response.message_id, recipient)
    return True


# Keep each Brevo request bounded; Brevo allows up to 2000 recipients per request.
BULK_CHUNK_SIZE = 99


def send_bulk_html(
    messages: list[dict[str, Any]],
    tags: list[str] | None = None,
) -> int:
    """Send personalized emails to many recipients using Brevo message versions.

    Each message is a dict with ``to_email``, ``subject``, ``html_content`` and
    an optional ``to_name``. Recipients never see each other's addresses because
    every message version carries a single ``to`` entry. Returns the number of
    messages accepted for delivery.
    """
    if not messages:
        return 0

    settings = get_settings()
    prepared: list[dict[str, Any]] = []
    for message in messages:
        email = (message.get("to_email") or "").strip()
        if not email:
            continue
        recipient = _redirect_test_recipient(email)
        if recipient != email:
            logger.info("[email][TEST] redirected %s -> %s", email, recipient)
        prepared.append(
            {
                "to_email": recipient,
                "to_name": message.get("to_name"),
                "subject": message["subject"],
                "html_content": message["html_content"],
            }
        )
    if not prepared:
        return 0

    if not settings.email_enabled or not settings.brevo_api_key:
        for item in prepared:
            logger.info("[email mock] to=%s subject=%r", item["to_email"], item["subject"])
        return len(prepared)

    sent = 0
    client = _client(settings.brevo_api_key)
    for start in range(0, len(prepared), BULK_CHUNK_SIZE):
        chunk = prepared[start : start + BULK_CHUNK_SIZE]
        versions = [
            SendTransacEmailRequestMessageVersionsItem(
                to=[
                    SendTransacEmailRequestMessageVersionsItemToItem(
                        email=item["to_email"], name=item["to_name"]
                    )
                ],
                subject=item["subject"],
                html_content=item["html_content"],
            )
            for item in chunk
        ]
        payload: dict[str, Any] = {
            "sender": SendTransacEmailRequestSender(
                email=settings.email_from,
                name=settings.email_from_name,
            ),
            "subject": chunk[0]["subject"],
            "html_content": chunk[0]["html_content"],
            "message_versions": versions,
        }
        if tags:
            payload["tags"] = tags

        try:
            response = client.transactional_emails.send_transac_email(**payload)
        except ApiError as exc:
            logger.warning("[email] Brevo rejected bulk send %s: %s", exc.status_code, exc.body)
            continue
        except httpx.HTTPError as exc:
            logger.warning("[email] Brevo bulk send error: %s", exc)
            continue

        sent += len(chunk)
        logger.info(
            "[email] sent batch %s to %d recipients",
            response.message_id,
            len(chunk),
        )

    return sent
