from urllib.parse import urlsplit


def local_path(value: str | None, fallback: str = "/") -> str:
    """Returns a same-site path, or the fallback for anything external."""
    if not value:
        return fallback
    candidate = value.strip()
    if not candidate.startswith("/") or candidate.startswith("//") or "\\" in candidate:
        return fallback
    parts = urlsplit(candidate)
    if parts.scheme or parts.netloc:
        return fallback
    return candidate
