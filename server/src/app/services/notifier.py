"""Email sender shell for the school's email API.

Endpoint: POST {EMAIL_API}/api/v1/emails/send-html
Auth header: motionu-api-key: {API_KEY}
Payload: {"toEmail", "subject", "fromEmail", "htmlContent"}
"""

import logging
from pathlib import Path

import httpx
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


def send_html(to_email: str, subject: str, html_content: str) -> bool:
    settings = get_settings()
    if not settings.email_enabled or not settings.email_api:
        logger.info("[email mock] to=%s subject=%r", to_email, subject)
        return True
    try:
        resp = httpx.post(
            f"{settings.email_api.rstrip('/')}/api/v1/emails/send-html",
            headers={"motionu-api-key": settings.api_key, "Content-Type": "application/json"},
            json={
                "toEmail": to_email,
                "subject": subject,
                "fromEmail": settings.email_from,
                "htmlContent": html_content,
            },
            timeout=15,
        )
        if resp.status_code >= 400:
            logger.warning("[email] send failed %s: %s", resp.status_code, resp.text[:300])
            return False
        return True
    except httpx.HTTPError as exc:
        logger.warning("[email] send error: %s", exc)
        return False