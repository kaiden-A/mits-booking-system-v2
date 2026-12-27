"""Shared helpers for the one-off MITS Booking v1 -> v2 migration.

Nothing in this module writes secrets or password hashes to disk. Password
hashes are fetched only when talking to Zitadel and are never logged.
"""

from __future__ import annotations

import csv
import io
import json
import os
import re
import time
import zipfile
from dataclasses import dataclass
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

import httpx

SERVER_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = SERVER_DIR.parent
EXPORT_DIR = REPO_DIR / "exports"

DEFAULT_V1_BASE_URL = "https://mits-booking-server-rkxx.onrender.com"
KEEP_EMAIL = "kaidenauat@gmail.com"
ADMIN_V1_EMAIL = "mitsklangtech@gmail.com"

USER_COLUMNS = ["legacy_v1_id", "email", "username", "is_active"]
VENUE_COLUMNS = ["legacy_v1_id", "name", "location", "capacity", "active"]
RESERVATION_COLUMNS = [
    "legacy_v1_id",
    "venue_legacy_id",
    "venue_name",
    "user_legacy_id",
    "username",
    "user_email",
    "booking_date",
    "start_time",
    "end_time",
    "slot_raw",
    "duration_min",
    "crosses_midnight",
    "importable_to_v2",
    "reason",
]
KEY_COLUMNS = [
    "legacy_v1_id",
    "venue_legacy_id",
    "venue_name",
    "user_legacy_id",
    "username",
    "keyStatus",
    "takeTime",
    "returnTime",
]
NEWS_COLUMNS = ["legacy_v1_id", "title", "description", "category"]
MAPPING_COLUMNS = ["legacy_v1_id", "email", "username", "zitadel_user_id", "role", "status"]

MONTHS = {
    "january": 1,
    "february": 2,
    "march": 3,
    "april": 4,
    "may": 5,
    "june": 6,
    "july": 7,
    "august": 8,
    "september": 9,
    "october": 10,
    "november": 11,
    "december": 12,
}
SLOT_RE = re.compile(r"^\s*(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2})[:.](\d{2})\s*$")
BCRYPT_RE = re.compile(r"\$2[aby]\$\d{2}\$")


def load_env_file(path: Path | None = None) -> None:
    """Load key=value pairs from server/.env without overriding real env vars."""
    env_path = path or (SERVER_DIR / ".env")
    if not env_path.exists():
        return
    for raw in env_path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        os.environ.setdefault(key.strip(), value)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def local_timestamp() -> str:
    return datetime.now().strftime("%Y%m%d-%H%M%S")


def ensure_export_dir() -> Path:
    EXPORT_DIR.mkdir(parents=True, exist_ok=True)
    gitignore = EXPORT_DIR / ".gitignore"
    if not gitignore.exists():
        gitignore.write_text("*\n!.gitignore\n", encoding="utf-8")
    return EXPORT_DIR


# ---------------------------------------------------------------------------
# v1 HTTP client
# ---------------------------------------------------------------------------


class V1Error(RuntimeError):
    pass


class V1Client:
    """Cookie-session client for the legacy Express API.

    Login responses and /admin/users include bcrypt hashes. Callers must never
    log response bodies from those endpoints.
    """

    def __init__(self, base_url: str | None = None, timeout: float = 180.0) -> None:
        self.base_url = (base_url or os.environ.get("V1_BASE_URL") or DEFAULT_V1_BASE_URL).rstrip("/")
        self.http = httpx.Client(
            timeout=httpx.Timeout(timeout, connect=30.0),
            follow_redirects=True,
        )

    def __enter__(self) -> "V1Client":
        return self

    def __exit__(self, *_exc: object) -> None:
        self.http.close()

    def _request(self, method: str, path: str, **kwargs: Any) -> httpx.Response:
        last_exc: Exception | None = None
        for attempt in range(3):
            try:
                response = self.http.request(method, f"{self.base_url}{path}", **kwargs)
                if response.status_code in (429, 500, 502, 503, 504) and attempt < 2:
                    time.sleep(2 * (attempt + 1))
                    continue
                if response.status_code >= 400:
                    raise V1Error(f"{method} {path} returned HTTP {response.status_code}")
                return response
            except (httpx.TransportError, httpx.TimeoutException) as exc:
                last_exc = exc
                if attempt < 2:
                    time.sleep(3 * (attempt + 1))
        raise V1Error(f"{method} {path} failed after retries: {last_exc}")

    def login(self) -> None:
        email = os.environ.get("V1_ADMIN_EMAIL", "").strip()
        password = os.environ.get("V1_ADMIN_PASSWORD", "")
        if not email or not password:
            raise V1Error("Set V1_ADMIN_EMAIL and V1_ADMIN_PASSWORD before running.")
        response = self._request(
            "POST",
            "/admin/login",
            json={"email": email, "password": password},
        )
        try:
            payload = response.json()
        except ValueError as exc:
            raise V1Error("v1 admin login returned non-JSON response") from exc
        if not payload.get("success"):
            raise V1Error("v1 admin login was rejected")
        check = self.get_json("/admin")
        if not check.get("cookies"):
            raise V1Error("v1 admin session cookie was not accepted")

    def get_json(self, path: str) -> Any:
        response = self._request("GET", path)
        try:
            return response.json()
        except ValueError as exc:
            raise V1Error(f"GET {path} returned non-JSON response") from exc

    # --- endpoint helpers -------------------------------------------------

    def raw_users(self) -> list[dict[str, Any]]:
        payload = self.get_json("/admin/users")
        users = payload.get("users")
        if not isinstance(users, list):
            raise V1Error("Unexpected /admin/users payload")
        return users

    def raw_venues(self) -> list[dict[str, Any]]:
        payload = self.get_json("/admin/venues/inventories")
        venues = payload.get("venues")
        if not isinstance(venues, list):
            raise V1Error("Unexpected /admin/venues/inventories payload")
        return venues

    def raw_history(self) -> list[dict[str, Any]]:
        payload = self.get_json("/admin/past/reservations")
        rows = payload.get("venues")
        if not isinstance(rows, list):
            raise V1Error("Unexpected /admin/past/reservations payload")
        return rows

    def raw_active(self) -> list[dict[str, Any]]:
        payload = self.get_json("/admin/active/reservations")
        rows = payload.get("venues")
        if not isinstance(rows, list):
            raise V1Error("Unexpected /admin/active/reservations payload")
        return rows

    def raw_keys(self) -> dict[str, Any]:
        payload = self.get_json("/admin/keys")
        if not isinstance(payload.get("active"), list) or not isinstance(payload.get("past"), list):
            raise V1Error("Unexpected /admin/keys payload")
        return payload

    def raw_dashboard(self) -> dict[str, Any]:
        payload = self.get_json("/admin/dashboard")
        if not isinstance(payload, dict):
            raise V1Error("Unexpected /admin/dashboard payload")
        return payload

    def public_venue_booking_counts(self, venue_names: list[str]) -> dict[str, int]:
        counts: dict[str, int] = {}
        for name in venue_names:
            query = httpx.QueryParams({"venue": name})
            payload = self.get_json(f"/api/bookings?{query}")
            rows = payload.get("venue")
            if not isinstance(rows, list):
                raise V1Error(f"Unexpected /api/bookings payload for {name!r}")
            counts[name] = len(rows)
        return counts


# ---------------------------------------------------------------------------
# Normalisation
# ---------------------------------------------------------------------------


class DataError(RuntimeError):
    pass


def parse_v1_date(value: str) -> date:
    parts = str(value).strip().split()
    if len(parts) != 3:
        raise DataError(f"Unparseable v1 date: {value!r}")
    day, month_name, year = parts
    month = MONTHS.get(month_name.lower())
    if not month:
        raise DataError(f"Unknown month in v1 date: {value!r}")
    return date(int(year), month, int(day))


@dataclass(frozen=True)
class ParsedSlot:
    start_min: int
    end_min: int
    crosses_midnight: bool

    @property
    def start_time(self) -> str:
        return f"{self.start_min // 60:02d}:{self.start_min % 60:02d}"

    @property
    def end_time(self) -> str:
        if self.crosses_midnight:
            return "24:00"
        return f"{self.end_min // 60:02d}:{self.end_min % 60:02d}"

    @property
    def duration_min(self) -> int:
        return self.end_min - self.start_min


def parse_v1_slot(raw: str) -> ParsedSlot:
    match = SLOT_RE.match(str(raw))
    if not match:
        raise DataError(f"Unparseable v1 slot: {raw!r}")
    start_h, start_m, end_h, end_m = (int(part) for part in match.groups())
    if start_h > 23 or end_h > 24 or start_m > 59 or end_m > 59:
        raise DataError(f"Out-of-range v1 slot: {raw!r}")
    start_min = start_h * 60 + start_m
    end_min = end_h * 60 + end_m
    crosses = False
    if end_min <= start_min:
        if end_h == 0 and end_m == 0:
            end_min = 24 * 60
            crosses = True
        else:
            raise DataError(f"v1 slot ends before it starts: {raw!r}")
    if end_min - start_min <= 0 or end_min - start_min > 12 * 60:
        raise DataError(f"Implausible v1 slot duration: {raw!r}")
    return ParsedSlot(start_min=start_min, end_min=end_min, crosses_midnight=crosses)


def normalize_users(raw_users: list[dict[str, Any]]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    seen_emails: set[str] = set()
    seen_usernames: set[str] = set()
    for raw in raw_users:
        legacy_id = str(raw.get("_id") or "").strip()
        email = str(raw.get("email") or "").strip().lower()
        username = str(raw.get("username") or "").strip()
        if not legacy_id or not email or not username:
            raise DataError(f"v1 user missing id/email/username: {legacy_id!r}")
        if legacy_id in seen_ids:
            raise DataError(f"Duplicate v1 user id: {legacy_id}")
        if email in seen_emails:
            raise DataError(f"Duplicate v1 email: {email}")
        if username.lower() in seen_usernames:
            raise DataError(f"Duplicate v1 username: {username}")
        seen_ids.add(legacy_id)
        seen_emails.add(email)
        seen_usernames.add(username.lower())
        rows.append(
            {
                "legacy_v1_id": legacy_id,
                "email": email,
                "username": username,
                "is_active": not bool(raw.get("isDeleted", False)),
            }
        )
    rows.sort(key=lambda row: row["username"].casefold())
    return rows


def normalize_venues(raw_venues: list[dict[str, Any]]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    for raw in raw_venues:
        legacy_id = str(raw.get("_id") or "").strip()
        name = str(raw.get("name") or "").strip()
        location = str(raw.get("location") or "").strip()
        capacity = int(raw.get("capacity") or 0)
        if not legacy_id or not name or not location:
            raise DataError(f"v1 venue missing id/name/location: {legacy_id!r}")
        if legacy_id in seen_ids:
            raise DataError(f"Duplicate v1 venue id: {legacy_id}")
        if capacity <= 0:
            # v2 has CHECK (capacity > 0); keep the raw value in the export
            # but refuse to silently invent a number.
            raise DataError(f"v1 venue {name!r} has non-positive capacity {capacity}")
        seen_ids.add(legacy_id)
        rows.append(
            {
                "legacy_v1_id": legacy_id,
                "name": name,
                "location": location,
                "capacity": capacity,
                "active": bool(raw.get("active", True)),
            }
        )
    rows.sort(key=lambda row: row["name"].casefold())
    return rows


def _name_maps(
    users: list[dict[str, Any]], venues: list[dict[str, Any]]
) -> tuple[dict[str, dict[str, Any]], dict[str, dict[str, Any]]]:
    user_by_username = {user["username"].casefold(): user for user in users}
    venue_by_name = {venue["name"].strip().upper(): venue for venue in venues}
    if len(user_by_username) != len(users):
        raise DataError("v1 usernames are not unique case-insensitively")
    if len(venue_by_name) != len(venues):
        raise DataError("v1 venue names are not unique case-insensitively")
    return user_by_username, venue_by_name


def normalize_reservations(
    raw_rows: list[dict[str, Any]],
    users: list[dict[str, Any]],
    venues: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    user_by_username, venue_by_name = _name_maps(users, venues)
    rows: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    for raw in raw_rows:
        legacy_id = str(raw.get("id") or raw.get("_id") or "").strip()
        venue_name = str(raw.get("name") or "").strip()
        username = str(raw.get("username") or "").strip()
        venue = venue_by_name.get(venue_name.upper())
        user = user_by_username.get(username.casefold())
        if not legacy_id:
            raise DataError("v1 reservation missing id")
        if legacy_id in seen_ids:
            raise DataError(f"Duplicate v1 reservation id: {legacy_id}")
        if venue is None:
            raise DataError(f"Reservation {legacy_id} references unknown venue {venue_name!r}")
        if user is None:
            raise DataError(f"Reservation {legacy_id} references unknown user {username!r}")
        booking_date = parse_v1_date(str(raw.get("date") or ""))
        slot = parse_v1_slot(str(raw.get("slot") or ""))
        reason = str(raw.get("reason") or "").strip()
        importable = (
            not slot.crosses_midnight
            and slot.start_min >= 7 * 60 + 30
            and slot.end_min <= 23 * 60 + 30
        )
        seen_ids.add(legacy_id)
        rows.append(
            {
                "legacy_v1_id": legacy_id,
                "venue_legacy_id": venue["legacy_v1_id"],
                "venue_name": venue["name"],
                "user_legacy_id": user["legacy_v1_id"],
                "username": user["username"],
                "user_email": user["email"],
                "booking_date": booking_date.isoformat(),
                "start_time": slot.start_time,
                "end_time": slot.end_time,
                "slot_raw": str(raw.get("slot") or ""),
                "duration_min": slot.duration_min,
                "crosses_midnight": slot.crosses_midnight,
                "importable_to_v2": importable,
                "reason": reason,
            }
        )
    rows.sort(key=lambda row: (row["booking_date"], row["venue_name"], row["start_time"], row["legacy_v1_id"]))
    return rows


def normalize_keys(
    raw_active: list[dict[str, Any]],
    raw_past: list[dict[str, Any]],
    users: list[dict[str, Any]],
    venues: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    user_by_username, venue_by_name = _name_maps(users, venues)
    users_by_id = {user["legacy_v1_id"]: user for user in users}
    venues_by_id = {venue["legacy_v1_id"]: venue for venue in venues}

    def make_row(raw: dict[str, Any]) -> dict[str, Any]:
        venue_obj = raw.get("venueId")
        if isinstance(venue_obj, dict):
            venue = venues_by_id.get(str(venue_obj.get("_id") or ""))
            venue_name = str(venue_obj.get("name") or "")
        else:
            venue_name = str(raw.get("name") or "")
            venue = venue_by_name.get(venue_name.upper())
        if venue is None and venue_name:
            venue = venue_by_name.get(venue_name.upper())
        if venue is None:
            raise DataError(f"Key {raw.get('_id')!r} references unknown venue {venue_name!r}")

        user_obj = raw.get("userId")
        username = ""
        user = None
        if isinstance(user_obj, dict):
            username = str(user_obj.get("username") or "")
            user = users_by_id.get(str(user_obj.get("_id") or "")) or user_by_username.get(username.casefold())
        else:
            username = str(raw.get("username") or "")
            if username:
                user = user_by_username.get(username.casefold())
        return {
            "legacy_v1_id": str(raw.get("_id") or ""),
            "venue_legacy_id": venue["legacy_v1_id"],
            "venue_name": venue["name"],
            "user_legacy_id": user["legacy_v1_id"] if user else "",
            "username": user["username"] if user else username,
            "keyStatus": str(raw.get("keyStatus") or ""),
            "takeTime": str(raw.get("takeTime") or ""),
            "returnTime": str(raw.get("returnTime") or ""),
        }

    active = sorted((make_row(raw) for raw in raw_active), key=lambda row: row["venue_name"])
    past = sorted(
        (make_row(raw) for raw in raw_past),
        key=lambda row: (row["takeTime"], row["legacy_v1_id"]),
    )
    return active, past


def normalize_news(raw_news: list[dict[str, Any]]) -> list[dict[str, Any]]:
    rows = []
    for raw in raw_news:
        rows.append(
            {
                "legacy_v1_id": str(raw.get("_id") or ""),
                "title": str(raw.get("title") or ""),
                "description": str(raw.get("description") or ""),
                "category": str(raw.get("category") or ""),
            }
        )
    return rows


def scrape_v1(client: V1Client) -> dict[str, Any]:
    """Fetch and normalise every v1 dataset except password hashes."""
    dashboard = client.raw_dashboard()
    raw_users = client.raw_users()
    raw_venues = client.raw_venues()
    raw_history = client.raw_history()
    raw_active = client.raw_active()
    raw_keys = client.raw_keys()

    users = normalize_users(raw_users)
    venues = normalize_venues(raw_venues)
    history = normalize_reservations(raw_history, users, venues)
    active = normalize_reservations(raw_active, users, venues) if raw_active else []
    keys_active, keys_history = normalize_keys(raw_keys["active"], raw_keys["past"], users, venues)
    news = normalize_news(dashboard.get("news") or [])

    return {
        "users": users,
        "venues": venues,
        "history": history,
        "active": active,
        "keys_active": keys_active,
        "keys_history": keys_history,
        "news": news,
        "raw_counts": {
            "dashboard_users": len(dashboard.get("users") or []),
            "dashboard_venues": len(dashboard.get("venues") or []),
            "dashboard_reserve": len(dashboard.get("reserve") or []),
            "dashboard_history": len(dashboard.get("history") or []),
            "dashboard_news": len(dashboard.get("news") or []),
            "users": len(raw_users),
            "venues": len(raw_venues),
            "history": len(raw_history),
            "active": len(raw_active),
            "keys_active": len(raw_keys["active"]),
            "keys_history": len(raw_keys["past"]),
        },
    }


def fetch_v1_password_hashes(client: V1Client) -> list[dict[str, str]]:
    """Fetch bcrypt hashes for Zitadel import. Keep in memory only."""
    raw_users = client.raw_users()
    result: list[dict[str, str]] = []
    for raw in raw_users:
        legacy_id = str(raw.get("_id") or "").strip()
        email = str(raw.get("email") or "").strip().lower()
        username = str(raw.get("username") or "").strip()
        password_hash = str(raw.get("password") or "")
        if not BCRYPT_RE.match(password_hash):
            raise DataError(f"v1 user {legacy_id} does not have a bcrypt hash")
        result.append(
            {
                "legacy_v1_id": legacy_id,
                "email": email,
                "username": username,
                "password_hash": password_hash,
            }
        )
    return result


def summarize_reservations(history: list[dict[str, Any]]) -> dict[str, Any]:
    per_venue: dict[str, int] = {}
    per_user: dict[str, int] = {}
    for row in history:
        per_venue[row["venue_name"]] = per_venue.get(row["venue_name"], 0) + 1
        per_user[row["user_legacy_id"]] = per_user.get(row["user_legacy_id"], 0) + 1
    return {
        "count": len(history),
        "first_date": history[0]["booking_date"] if history else None,
        "last_date": history[-1]["booking_date"] if history else None,
        "diagnostic_30min": sum(
            1 for row in history if row["duration_min"] == 30 and not row["crosses_midnight"]
        ),
        "crosses_midnight": sum(1 for row in history if row["crosses_midnight"]),
        "importable_to_v2": sum(1 for row in history if row["importable_to_v2"]),
        "not_importable_to_v2": sum(1 for row in history if not row["importable_to_v2"]),
        "distinct_users": len(per_user),
        "per_venue": dict(sorted(per_venue.items())),
    }


# ---------------------------------------------------------------------------
# CSV / zip
# ---------------------------------------------------------------------------


def csv_text(columns: list[str], rows: list[dict[str, Any]]) -> str:
    buffer = io.StringIO(newline="")
    writer = csv.DictWriter(buffer, fieldnames=columns, extrasaction="ignore", lineterminator="\n")
    writer.writeheader()
    for row in rows:
        writer.writerow({key: row.get(key, "") for key in columns})
    return buffer.getvalue()


def write_export_zip(
    dataset: dict[str, Any],
    manifest: dict[str, Any],
    out_path: Path,
    readme: str,
) -> None:
    files: dict[str, str] = {
        "users.csv": csv_text(USER_COLUMNS, dataset["users"]),
        "venues.csv": csv_text(VENUE_COLUMNS, dataset["venues"]),
        "reservations_history.csv": csv_text(RESERVATION_COLUMNS, dataset["history"]),
        "reservations_active.csv": csv_text(RESERVATION_COLUMNS, dataset["active"]),
        "keys_active.csv": csv_text(KEY_COLUMNS, dataset["keys_active"]),
        "keys_history.csv": csv_text(KEY_COLUMNS, dataset["keys_history"]),
        "news.csv": csv_text(NEWS_COLUMNS, dataset["news"]),
        "migration_manifest.json": json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        "README.txt": readme,
    }

    # Safety gate: no password material may leave this process in the archive.
    for name, content in files.items():
        if not name.endswith(".csv"):
            continue
        header = content.splitlines()[0].lower() if content.splitlines() else ""
        if "password" in header or "hash" in header:
            raise DataError(f"Refusing to export {name}: header contains credential fields")
        if BCRYPT_RE.search(content):
            raise DataError(f"Refusing to export {name}: bcrypt hash detected")

    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = out_path.with_suffix(out_path.suffix + ".tmp")
    with zipfile.ZipFile(tmp_path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for name, content in files.items():
            archive.writestr(name, content.encode("utf-8-sig"))
    tmp_path.replace(out_path)


def verify_export_zip(path: Path) -> dict[str, int]:
    counts: dict[str, int] = {}
    with zipfile.ZipFile(path) as archive:
        for name in archive.namelist():
            if not name.endswith(".csv"):
                continue
            text = archive.read(name).decode("utf-8-sig")
            lines = [line for line in text.splitlines() if line.strip()]
            header = lines[0] if lines else ""
            if "password" in header.lower() or BCRYPT_RE.search(text):
                raise DataError(f"Export archive contains credential material in {name}")
            counts[name] = max(0, len(lines) - 1)
    return counts


def write_mapping_csv(path: Path, rows: list[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    rows = sorted(rows, key=lambda row: str(row.get("username") or "").casefold())
    tmp_path = path.with_suffix(path.suffix + ".tmp")
    tmp_path.write_text(csv_text(MAPPING_COLUMNS, rows), encoding="utf-8-sig")
    tmp_path.replace(path)


def read_mapping_csv(path: Path) -> list[dict[str, str]]:
    if not path.exists():
        return []
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


# ---------------------------------------------------------------------------
# Zitadel Management API client (bot token)
# ---------------------------------------------------------------------------


class ZitadelError(RuntimeError):
    def __init__(self, message: str, status: int | None = None, body: str = "") -> None:
        super().__init__(message)
        self.status = status
        self.body = body


class ZitadelAdmin:
    """Minimal Management API client authenticated with the bot token."""

    def __init__(
        self,
        issuer: str,
        token: str,
        project_id: str,
        timeout: float = 45.0,
    ) -> None:
        if not token:
            raise ZitadelError("BOT_TOKEN is missing from server/.env")
        self.issuer = issuer.rstrip("/")
        self.project_id = project_id
        self.http = httpx.Client(
            timeout=httpx.Timeout(timeout, connect=15.0),
            headers={"Authorization": f"Bearer {token}"},
        )
        self.project_grant_id: str = ""
        self.granted_roles: set[str] = set()
        self._grants: list[dict[str, Any]] | None = None

    def __enter__(self) -> "ZitadelAdmin":
        return self

    def __exit__(self, *_exc: object) -> None:
        self.http.close()

    def _request(self, method: str, path: str, **kwargs: Any) -> dict[str, Any]:
        last_exc: Exception | None = None
        for attempt in range(4):
            try:
                response = self.http.request(method, f"{self.issuer}{path}", **kwargs)
                if response.status_code in (429, 500, 502, 503, 504) and attempt < 3:
                    time.sleep(2 * (attempt + 1))
                    continue
                if response.status_code >= 400:
                    body = response.text[:500]
                    raise ZitadelError(
                        f"Zitadel {method} {path} returned HTTP {response.status_code}: {body}",
                        status=response.status_code,
                        body=body,
                    )
                if not response.content:
                    return {}
                return response.json()
            except (httpx.TransportError, httpx.TimeoutException) as exc:
                last_exc = exc
                if attempt < 3:
                    time.sleep(2 * (attempt + 1))
        raise ZitadelError(f"Zitadel {method} {path} failed after retries: {last_exc}")

    # --- reads ------------------------------------------------------------

    def me(self) -> dict[str, Any]:
        payload = self._request("GET", "/auth/v1/users/me")
        return payload.get("user") or {}

    def org(self) -> dict[str, Any]:
        payload = self._request("GET", "/management/v1/orgs/me")
        return payload.get("org") or {}

    def search_users(self) -> list[dict[str, Any]]:
        results: list[dict[str, Any]] = []
        offset = 0
        limit = 100
        while True:
            payload = self._request(
                "POST",
                "/management/v1/users/_search",
                json={"limit": limit, "offset": offset},
            )
            batch = payload.get("result") or []
            results.extend(batch)
            total = int((payload.get("details") or {}).get("totalResult") or 0)
            offset += len(batch)
            if not batch or len(results) >= total:
                break
        return results

    def load_granted_project(self) -> dict[str, Any]:
        payload = self._request("POST", "/management/v1/granted_projects/_search", json={})
        for project in payload.get("result") or []:
            if str(project.get("projectId")) == str(self.project_id):
                self.project_grant_id = str(project.get("grantId") or "")
                self.granted_roles = set(project.get("grantedRoleKeys") or [])
                return project
        raise ZitadelError(
            f"Project {self.project_id} is not a granted project of the bot's organization"
        )

    def search_grants(self, refresh: bool = False) -> list[dict[str, Any]]:
        if self._grants is not None and not refresh:
            return self._grants
        results: list[dict[str, Any]] = []
        offset = 0
        limit = 100
        while True:
            payload = self._request(
                "POST",
                "/management/v1/users/grants/_search",
                json={"limit": limit, "offset": offset},
            )
            batch = payload.get("result") or []
            results.extend(batch)
            total = int((payload.get("details") or {}).get("totalResult") or 0)
            offset += len(batch)
            if not batch or len(results) >= total:
                break
        self._grants = results
        return results

    def project_grants_for_user(self, user_id: str) -> dict[str, Any] | None:
        for grant in self.search_grants():
            if str(grant.get("userId")) == str(user_id) and str(grant.get("projectId")) == str(
                self.project_id
            ):
                return grant
        return None

    # --- writes -----------------------------------------------------------

    def import_human(
        self,
        *,
        email: str,
        display_name: str,
        first_name: str,
        last_name: str,
        password_hash: str,
    ) -> str:
        body = {
            "userName": email,
            "profile": {
                "firstName": first_name,
                "lastName": last_name,
                "displayName": display_name,
                "preferredLanguage": "en",
            },
            "email": {"email": email, "isEmailVerified": True},
            "hashedPassword": {"value": password_hash, "algorithm": "bcrypt"},
            "passwordChangeRequired": False,
        }
        payload = self._request("POST", "/management/v1/users/human/_import", json=body)
        user_id = str(payload.get("userId") or "")
        if not user_id:
            raise ZitadelError(f"ImportHumanUser returned no userId for {email}")
        return user_id

    def ensure_roles(self, user_id: str, role_keys: list[str]) -> str:
        """Add or update the project grant for this user. Returns action taken."""
        grant = self.project_grants_for_user(user_id)
        if grant is None:
            body: dict[str, Any] = {
                "projectId": self.project_id,
                "projectGrantId": self.project_grant_id,
                "roleKeys": role_keys,
            }
            created = self._request("POST", f"/management/v1/users/{user_id}/grants", json=body)
            self._grants = None
            return f"granted:{created.get('userGrantId', '')}"
        grant_id = str(grant.get("id") or "")
        existing_roles = set(grant.get("roleKeys") or [])
        if existing_roles == set(role_keys):
            return "unchanged"
        body = {"roleKeys": role_keys}
        self._request("PUT", f"/management/v1/users/{user_id}/grants/{grant_id}", json=body)
        self._grants = None
        return "updated"


def split_display_name(display_name: str) -> tuple[str, str]:
    parts = display_name.split()
    if not parts:
        return display_name, "."
    if len(parts) == 1:
        return parts[0], "."
    return " ".join(parts[:-1]), parts[-1]
