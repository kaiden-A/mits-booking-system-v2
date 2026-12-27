"""One-off MITS Booking v1 -> Zitadel + v2 Neon migration CLI.

Run from server/ with the v1 admin credentials supplied through the environment
and BOT_TOKEN/DATABASE_URL present in server/.env:

    V1_ADMIN_EMAIL=... V1_ADMIN_PASSWORD=... uv run python -m scripts.v1_migrate preflight
    ... uv run python -m scripts.v1_migrate pilot
    ... uv run python -m scripts.v1_migrate zitadel
    ... uv run python -m scripts.v1_migrate backup
    ... uv run python -m scripts.v1_migrate wipe --yes
    ... uv run python -m scripts.v1_migrate import-db
    ... uv run python -m scripts.v1_migrate verify

Only the target v2 database is wiped. Zitadel accounts are never deleted.
Password hashes are fetched in memory for the Zitadel import and are never
printed or written to disk.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import date, datetime, time
from decimal import Decimal
from pathlib import Path
from typing import Any
from uuid import UUID

SERVER_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = SERVER_DIR.parent
sys.path.insert(0, str(SERVER_DIR))
sys.path.insert(0, str(SERVER_DIR / "src"))

from scripts.v1_common import (  # noqa: E402
    ADMIN_V1_EMAIL,
    EXPORT_DIR,
    KEEP_EMAIL,
    V1Client,
    ZitadelAdmin,
    ZitadelError,
    ensure_export_dir,
    fetch_v1_password_hashes,
    load_env_file,
    local_timestamp,
    read_mapping_csv,
    scrape_v1,
    split_display_name,
    summarize_reservations,
    utc_now_iso,
    verify_export_zip,
    write_mapping_csv,
)

load_env_file()

from sqlalchemy import func, select, text  # noqa: E402
from sqlalchemy.dialects.postgresql import insert as pg_insert  # noqa: E402

from app.config import get_settings  # noqa: E402
from app.database import SessionLocal  # noqa: E402
from app.models.users import User  # noqa: E402
from app.models.venues import Venue  # noqa: E402

MAPPING_PATH = EXPORT_DIR / "zitadel_user_map.csv"
EXPECTED_ALEMBIC = "0006"
REQUIRED_ROLES = {"guru_biasa", "super_admin"}
TABLES = ["alembic_version", "users", "venues", "reservations", "news", "time_slots", "notifications"]
KEPT_VERIFY_TABLES = ["users", "venues", "reservations", "news", "time_slots", "notifications", "sessions"]


# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------


def _jsonable(value: Any) -> Any:
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    if isinstance(value, (datetime, date, time)):
        return value.isoformat()
    if isinstance(value, (UUID, Decimal)):
        return str(value)
    if isinstance(value, (list, dict)):
        return json.loads(json.dumps(value, default=str))
    return str(value)


def _table_counts(db) -> dict[str, int | None]:
    counts: dict[str, int | None] = {}
    for table in KEPT_VERIFY_TABLES:
        try:
            counts[table] = int(db.execute(text(f"SELECT count(*) FROM {table}")).scalar_one())
        except Exception:
            db.rollback()
            counts[table] = None
    return counts


def _alembic_version(db) -> str:
    try:
        return str(db.execute(text("SELECT version_num FROM alembic_version")).scalar_one())
    except Exception:
        db.rollback()
        return ""


def _zitadel_client() -> ZitadelAdmin:
    settings = get_settings()
    token = os.environ.get("BOT_TOKEN", "").strip() or os.environ.get("ZITADEL_BOT_TOKEN", "").strip()
    if not settings.zitadel_project_id:
        raise SystemExit("ZITADEL_PROJECT_ID is empty in server/.env")
    client = ZitadelAdmin(settings.issuer, token, settings.zitadel_project_id)
    client.load_granted_project()
    missing = REQUIRED_ROLES - client.granted_roles
    if missing:
        client.http.close()
        raise SystemExit(f"Zitadel granted project is missing roles: {sorted(missing)}")
    return client


def _zitadel_humans(admin: ZitadelAdmin) -> list[dict[str, Any]]:
    return [user for user in admin.search_users() if user.get("human")]


def _human_email(user: dict[str, Any]) -> str:
    return str(((user.get("human") or {}).get("email") or {}).get("email") or "").strip().lower()


def _mapping_by_legacy() -> dict[str, dict[str, str]]:
    return {row["legacy_v1_id"]: row for row in read_mapping_csv(MAPPING_PATH)}


def _save_mapping(rows_by_legacy: dict[str, dict[str, Any]]) -> None:
    write_mapping_csv(MAPPING_PATH, list(rows_by_legacy.values()))


# ---------------------------------------------------------------------------
# commands
# ---------------------------------------------------------------------------


def cmd_preflight(_args: argparse.Namespace) -> int:
    blockers: list[str] = []
    print("== v1 ==")
    with V1Client() as client:
        client.login()
        dataset = scrape_v1(client)
        hashes = fetch_v1_password_hashes(client)
        del hashes
    summary = summarize_reservations(dataset["history"])
    print(
        f"users={len(dataset['users'])} venues={len(dataset['venues'])} "
        f"history={len(dataset['history'])} active={len(dataset['active'])} "
        f"keys_active={len(dataset['keys_active'])} keys_history={len(dataset['keys_history'])} "
        f"news={len(dataset['news'])}"
    )
    print(
        f"history window={summary['first_date']}..{summary['last_date']} "
        f"importable_to_v2={summary['importable_to_v2']} "
        f"crosses_midnight={summary['crosses_midnight']}"
    )
    v1_users_by_email = {user["email"]: user for user in dataset["users"]}

    print("== Zitadel ==")
    with _zitadel_client() as admin:
        me = admin.me()
        org = admin.org()
        users = admin.search_users()
        grants = admin.search_grants(refresh=True)
        print(
            f"bot={me.get('userName')} state={me.get('state')} org={org.get('name')} "
            f"project={admin.project_id} grant={admin.project_grant_id}"
        )
        print(f"org users={len(users)} users_with_grants={len({g.get('userId') for g in grants})}")
        print(f"target roles available: {sorted(REQUIRED_ROLES)} ok")
        existing_by_email = {}
        for user in _zitadel_humans(admin):
            email = _human_email(user)
            if email:
                existing_by_email[email] = user

        mapping = _mapping_by_legacy()
        already_mapped = 0
        for email in sorted(set(v1_users_by_email) & set(existing_by_email)):
            existing = existing_by_email[email]
            legacy_id = v1_users_by_email[email]["legacy_v1_id"]
            mapped = mapping.get(legacy_id)
            if mapped and mapped.get("zitadel_user_id") == str(existing.get("id")):
                already_mapped += 1
            else:
                blockers.append(
                    f"Zitadel email conflict (unmapped): {email} already exists as user {existing.get('id')}"
                )
        if already_mapped:
            print(f"existing v1 users already mapped in Zitadel: {already_mapped}")

        if not ({"super_admin", "guru_biasa"} <= admin.granted_roles):
            blockers.append("Zitadel granted project lacks super_admin/guru_biasa")

    print("== Neon v2 ==")
    with SessionLocal() as db:
        version = _alembic_version(db)
        counts = _table_counts(db)
        print(f"alembic={version} counts={counts}")
        kept = db.execute(
            text("SELECT id, zitadel_sub, roles, is_active FROM users WHERE lower(email)=:email"),
            {"email": KEEP_EMAIL},
        ).mappings().first()
        if not kept:
            blockers.append(f"Kept super_admin {KEEP_EMAIL} is missing from the target database")
        else:
            print(f"kept user {KEEP_EMAIL}: id={kept['id']} sub={kept['zitadel_sub']} roles={kept['roles']}")
            if "super_admin" not in str(kept["roles"]).split(","):
                blockers.append(f"{KEEP_EMAIL} is not super_admin in the target database")
        existing_emails = {
            str(row[0]).lower()
            for row in db.execute(text("SELECT email FROM users")).all()
        }
        mapped_emails = {row["email"] for row in read_mapping_csv(MAPPING_PATH)}
        collisions = sorted(set(v1_users_by_email) & existing_emails - mapped_emails)
        if collisions:
            blockers.append(f"Target DB users already use v1 emails (other than kept account): {collisions}")

    print(f"== Mapping ==\n{MAPPING_PATH}: {len(read_mapping_csv(MAPPING_PATH))} rows")
    if blockers:
        print("\nBLOCKERS:")
        for blocker in blockers:
            print(" -", blocker)
        return 1
    print("\nPreflight OK. No changes made.")
    return 0


def cmd_pilot(_args: argparse.Namespace) -> int:
    with V1Client() as client:
        client.login()
        dataset = scrape_v1(client)
        hashes = fetch_v1_password_hashes(client)
    target = next((u for u in dataset["users"] if u["email"] == ADMIN_V1_EMAIL), None)
    if target is None:
        raise SystemExit(f"{ADMIN_V1_EMAIL} was not found in v1 users")
    hash_row = next((h for h in hashes if h["email"] == ADMIN_V1_EMAIL), None)
    if hash_row is None:
        raise SystemExit(f"No password hash found for {ADMIN_V1_EMAIL}")

    with _zitadel_client() as admin:
        existing = next((u for u in _zitadel_humans(admin) if _human_email(u) == ADMIN_V1_EMAIL), None)
        if existing:
            user_id = str(existing["id"])
            status = "linked"
            print(f"Pilot Zitadel user already exists: {user_id}")
        else:
            first, last = split_display_name(target["username"])
            user_id = admin.import_human(
                email=target["email"],
                display_name=target["username"],
                first_name=first,
                last_name=last,
                password_hash=hash_row["password_hash"],
            )
            status = "imported"
            print(f"Pilot Zitadel user imported: {user_id}")
        action = admin.ensure_roles(user_id, ["super_admin"])
        print(f"Pilot role super_admin: {action}")

    mapping = _mapping_by_legacy()
    mapping[target["legacy_v1_id"]] = {
        "legacy_v1_id": target["legacy_v1_id"],
        "email": target["email"],
        "username": target["username"],
        "zitadel_user_id": user_id,
        "role": "super_admin",
        "status": status,
    }
    _save_mapping(mapping)
    print(f"Saved mapping: {MAPPING_PATH}")
    print("NEXT: verify a real v2 login with this account before running `zitadel`.")
    return 0


def cmd_zitadel(_args: argparse.Namespace) -> int:
    with V1Client() as client:
        client.login()
        dataset = scrape_v1(client)
        hashes = fetch_v1_password_hashes(client)
    hash_by_email = {row["email"]: row["password_hash"] for row in hashes}
    missing_hashes = [user["email"] for user in dataset["users"] if user["email"] not in hash_by_email]
    if missing_hashes:
        raise SystemExit(f"Missing password hashes for {len(missing_hashes)} v1 users")

    mapping = _mapping_by_legacy()
    existing_mapping_by_email = {row["email"]: row for row in mapping.values()}
    failures: list[str] = []
    counts = {"imported": 0, "linked": 0, "roles_granted": 0, "roles_unchanged": 0}

    with _zitadel_client() as admin:
        existing_by_email = {_human_email(u): u for u in _zitadel_humans(admin) if _human_email(u)}
        admin.search_grants(refresh=True)

        for index, user in enumerate(dataset["users"], start=1):
            email = user["email"]
            role = "super_admin" if email == ADMIN_V1_EMAIL else "guru_biasa"
            try:
                existing = existing_by_email.get(email)
                if existing is not None:
                    user_id = str(existing["id"])
                    mapped = mapping.get(user["legacy_v1_id"]) or existing_mapping_by_email.get(email)
                    if not mapped or mapped.get("zitadel_user_id") != user_id:
                        raise ZitadelError(
                            f"unmapped Zitadel email conflict for {email} (existing user {user_id})"
                        )
                    status = "linked"
                else:
                    first, last = split_display_name(user["username"])
                    user_id = admin.import_human(
                        email=email,
                        display_name=user["username"],
                        first_name=first,
                        last_name=last,
                        password_hash=hash_by_email[email],
                    )
                    status = "imported"
                    existing_by_email[email] = {"id": user_id, "human": {"email": {"email": email}}}
                action = admin.ensure_roles(user_id, [role])
                mapping[user["legacy_v1_id"]] = {
                    "legacy_v1_id": user["legacy_v1_id"],
                    "email": email,
                    "username": user["username"],
                    "zitadel_user_id": user_id,
                    "role": role,
                    "status": status,
                }
                _save_mapping(mapping)
                counts[status] += 1
                counts["roles_granted" if action.startswith("granted") else "roles_unchanged"] += 1
                print(f"[{index:02d}/{len(dataset['users'])}] {user['username']}: {status}, role {role} ({action})")
            except ZitadelError as exc:
                failures.append(f"{email}: {exc}")
                print(f"[{index:02d}/{len(dataset['users'])}] FAILED {email}: {exc}")

    print(f"Summary: {counts}; mapping rows={len(mapping)}; failures={len(failures)}")
    if failures:
        print("Failures:")
        for failure in failures:
            print(" -", failure)
        return 2
    return 0


def cmd_backup(_args: argparse.Namespace) -> int:
    ensure_export_dir()
    out_path = EXPORT_DIR / f"v2-db-backup-{local_timestamp()}.json"
    with SessionLocal() as db:
        version = _alembic_version(db)
        payload: dict[str, Any] = {
            "generated_at": utc_now_iso(),
            "alembic_version": version,
            "tables": {},
            "counts": {},
            "notes": ["sessions omitted (contains session token hashes)"],
        }
        for table in TABLES:
            try:
                rows = db.execute(text(f"SELECT * FROM {table}")).mappings().all()
            except Exception as exc:
                db.rollback()
                payload["tables"][table] = {"error": str(exc)}
                continue
            payload["tables"][table] = [{key: _jsonable(value) for key, value in row.items()} for row in rows]
            payload["counts"][table] = len(rows)
        payload["counts"]["sessions"] = int(db.execute(text("SELECT count(*) FROM sessions")).scalar_one())
    out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Backed up v2 DB to {out_path}")
    print(f"Counts: {payload['counts']}")
    return 0


def cmd_wipe(args: argparse.Namespace) -> int:
    if not args.yes:
        print("Refusing to wipe without --yes.")
        return 1
    with SessionLocal() as db:
        keep = db.execute(
            text("SELECT id, zitadel_sub, email, roles FROM users WHERE lower(email)=:email"),
            {"email": KEEP_EMAIL},
        ).mappings().first()
        if not keep:
            raise SystemExit(f"Kept account {KEEP_EMAIL} not found; refusing to wipe.")
        if "super_admin" not in str(keep["roles"]).split(","):
            raise SystemExit(f"Kept account {KEEP_EMAIL} is not super_admin; refusing to wipe.")
        before = _table_counts(db)
        db.execute(text("DELETE FROM notifications"))
        db.execute(text("DELETE FROM sessions"))
        db.execute(text("DELETE FROM reservations"))
        db.execute(text("DELETE FROM venues"))
        db.execute(text("DELETE FROM news"))
        db.execute(text("DELETE FROM users WHERE id <> :keep_id"), {"keep_id": keep["id"]})
        db.commit()
        after = _table_counts(db)
        remaining_keep = db.execute(
            text("SELECT id, zitadel_sub, email, roles, is_active FROM users WHERE id=:id"),
            {"id": keep["id"]},
        ).mappings().first()
    print(f"Kept account: id={keep['id']} sub={keep['zitadel_sub']} email={keep['email']} roles={keep['roles']}")
    print(f"Wipe counts before: {before}")
    print(f"Wipe counts after:  {after}")
    if not remaining_keep or after["users"] != 1 or after["venues"] != 0 or after["reservations"] != 0:
        raise SystemExit("Post-wipe verification failed")
    return 0


def cmd_import_db(_args: argparse.Namespace) -> int:
    with SessionLocal() as db:
        version = _alembic_version(db)
    if version != EXPECTED_ALEMBIC:
        raise SystemExit(f"Expected alembic {EXPECTED_ALEMBIC}, found {version!r}. Run: uv run alembic upgrade head")

    with V1Client() as client:
        client.login()
        dataset = scrape_v1(client)
    mapping = _mapping_by_legacy()
    missing = [u["email"] for u in dataset["users"] if u["legacy_v1_id"] not in mapping]
    if missing:
        raise SystemExit(f"Mapping is missing {len(missing)} v1 users; run the zitadel stage first.")
    for user in dataset["users"]:
        mapped = mapping[user["legacy_v1_id"]]
        if mapped["email"] != user["email"] or not mapped.get("zitadel_user_id"):
            raise SystemExit(f"Mapping mismatch for {user['email']}")

    venue_rows = [
        {
            "legacy_v1_id": venue["legacy_v1_id"],
            "name": venue["name"],
            "location": venue["location"],
            "capacity": venue["capacity"],
            "active": venue["active"],
        }
        for venue in dataset["venues"]
    ]
    user_rows = [
        {
            "legacy_v1_id": user["legacy_v1_id"],
            "zitadel_sub": mapping[user["legacy_v1_id"]]["zitadel_user_id"],
            "email": user["email"],
            "name": user["username"],
            "roles": mapping[user["legacy_v1_id"]]["role"],
            "email_verified": True,
            "is_active": user["is_active"],
        }
        for user in dataset["users"]
    ]
    mapped_subs = {row["zitadel_sub"] for row in user_rows}

    with SessionLocal() as db:
        try:
            # A different account already holding a v1 email would be merged by
            # accident; stop instead.
            existing = db.execute(
                select(User).where(func.lower(User.email).in_([row["email"] for row in user_rows]))
            ).scalars().all()
            conflicts = [
                f"{user.email} ({user.zitadel_sub})"
                for user in existing
                if user.zitadel_sub not in mapped_subs
            ]
            if conflicts:
                raise SystemExit(f"Email conflicts in target DB: {conflicts}")
            if db.execute(select(User).where(func.lower(User.email) == KEEP_EMAIL)).scalar_one_or_none() is None:
                raise SystemExit(f"Kept account {KEEP_EMAIL} is missing; run backup/wipe/import in order.")

            venue_stmt = pg_insert(Venue).values(venue_rows)
            venue_stmt = venue_stmt.on_conflict_do_update(
                index_elements=[Venue.legacy_v1_id],
                set_={
                    "name": venue_stmt.excluded.name,
                    "location": venue_stmt.excluded.location,
                    "capacity": venue_stmt.excluded.capacity,
                    "active": venue_stmt.excluded.active,
                    "updated_at": func.now(),
                },
            )
            db.execute(venue_stmt)

            user_stmt = pg_insert(User).values(user_rows)
            user_stmt = user_stmt.on_conflict_do_update(
                index_elements=[User.zitadel_sub],
                set_={
                    "legacy_v1_id": user_stmt.excluded.legacy_v1_id,
                    "email": user_stmt.excluded.email,
                    "name": user_stmt.excluded.name,
                    "roles": user_stmt.excluded.roles,
                    "email_verified": user_stmt.excluded.email_verified,
                    "is_active": user_stmt.excluded.is_active,
                    "updated_at": func.now(),
                },
            )
            db.execute(user_stmt)
            db.commit()
        except Exception:
            db.rollback()
            raise

        counts = _table_counts(db)
    print(f"Imported venues={len(venue_rows)} users={len(user_rows)}")
    print(f"DB counts now: {counts}")
    if counts["users"] != len(user_rows) + 1 or counts["venues"] != len(venue_rows):
        raise SystemExit("Unexpected row counts after import")
    return 0


def cmd_verify(_args: argparse.Namespace) -> int:
    failures: list[str] = []
    with SessionLocal() as db:
        counts = _table_counts(db)
        version = _alembic_version(db)
        print(f"alembic={version} counts={counts}")
        if version != EXPECTED_ALEMBIC:
            failures.append(f"alembic version is {version!r}, expected {EXPECTED_ALEMBIC}")

        kept = db.execute(
            text("SELECT id, zitadel_sub, email, roles, legacy_v1_id, is_active FROM users WHERE lower(email)=:email"),
            {"email": KEEP_EMAIL},
        ).mappings().first()
        if not kept:
            failures.append(f"kept account {KEEP_EMAIL} missing")
        else:
            print(f"kept account: id={kept['id']} sub={kept['zitadel_sub']} roles={kept['roles']} legacy={kept['legacy_v1_id']}")
            if "super_admin" not in str(kept["roles"]).split(","):
                failures.append(f"{KEEP_EMAIL} lost super_admin")
            if kept["legacy_v1_id"] is not None:
                failures.append(f"{KEEP_EMAIL} should not have a legacy_v1_id")

        imported_users = db.execute(
            select(User).where(User.legacy_v1_id.is_not(None)).order_by(User.name)
        ).scalars().all()
        imported_venues = db.execute(
            select(Venue).where(Venue.legacy_v1_id.is_not(None)).order_by(Venue.name)
        ).scalars().all()
        print(f"imported users={len(imported_users)} imported venues={len(imported_venues)}")

        if counts["users"] != 51:
            failures.append(f"users count={counts['users']}, expected 51 (kept + 50 v1)")
        if counts["venues"] != 7:
            failures.append(f"venues count={counts['venues']}, expected 7")
        for table in ("reservations", "notifications", "news"):
            if counts.get(table) not in (0, None):
                failures.append(f"{table} count={counts.get(table)}, expected 0")

        with V1Client() as client:
            client.login()
            dataset = scrape_v1(client)
        v1_users = {row["legacy_v1_id"]: row for row in dataset["users"]}
        v1_venues = {row["legacy_v1_id"]: row for row in dataset["venues"]}
        mapping = _mapping_by_legacy()
        mapped_users = {row["zitadel_user_id"]: row for row in mapping.values()}

        for user in imported_users:
            v1_user = v1_users.get(user.legacy_v1_id or "")
            mapped = mapped_users.get(user.zitadel_sub)
            if v1_user is None or mapped is None:
                failures.append(f"user {user.email} has no matching v1/mapping row")
                continue
            if user.email != v1_user["email"]:
                failures.append(f"user {user.email} email mismatch")
            if user.name != v1_user["username"]:
                failures.append(f"user {user.email} name mismatch: {user.name!r}")
            if user.roles != mapped["role"]:
                failures.append(f"user {user.email} role {user.roles!r} != mapping {mapped['role']!r}")
            if not user.email_verified:
                failures.append(f"user {user.email} email_verified is false")
            if user.is_active != v1_user["is_active"]:
                failures.append(f"user {user.email} active state mismatch")

        for venue in imported_venues:
            v1_venue = v1_venues.get(venue.legacy_v1_id or "")
            if v1_venue is None:
                failures.append(f"venue {venue.name} has no matching v1 row")
                continue
            if (venue.name, venue.location, venue.capacity, venue.active) != (
                v1_venue["name"],
                v1_venue["location"],
                v1_venue["capacity"],
                v1_venue["active"],
            ):
                failures.append(f"venue {venue.name} fields differ from v1")

    print("== Zitadel verification ==")
    with _zitadel_client() as admin:
        z_users = admin.search_users()
        z_by_id = {str(user.get("id")): user for user in z_users}
        z_grants = admin.search_grants(refresh=True)
        grants_by_user: dict[str, list[dict[str, Any]]] = {}
        for grant in z_grants:
            grants_by_user.setdefault(str(grant.get("userId")), []).append(grant)
        ok_grants = 0
        for mapping_row in read_mapping_csv(MAPPING_PATH):
            user_id = mapping_row["zitadel_user_id"]
            z_user = z_by_id.get(user_id)
            if not z_user:
                failures.append(f"Zitadel user {mapping_row['email']} ({user_id}) missing")
                continue
            if not z_user.get("human"):
                failures.append(f"Zitadel user {mapping_row['email']} is not human")
            if _human_email(z_user) != mapping_row["email"]:
                failures.append(f"Zitadel user {user_id} email mismatch")
            if z_user.get("state") != "USER_STATE_ACTIVE":
                failures.append(f"Zitadel user {mapping_row['email']} state={z_user.get('state')}")
            project_grants = [
                g for g in grants_by_user.get(user_id, []) if str(g.get("projectId")) == str(admin.project_id)
            ]
            if not project_grants:
                failures.append(f"Zitadel user {mapping_row['email']} has no project grant")
                continue
            grant = project_grants[0]
            if grant.get("state") != "USER_GRANT_STATE_ACTIVE":
                failures.append(f"Zitadel user {mapping_row['email']} grant state={grant.get('state')}")
            if mapping_row["role"] not in (grant.get("roleKeys") or []):
                failures.append(
                    f"Zitadel user {mapping_row['email']} roles={grant.get('roleKeys')} missing {mapping_row['role']}"
                )
            if str(grant.get("projectGrantId")) != str(admin.project_grant_id):
                failures.append(f"Zitadel user {mapping_row['email']} grant projectGrantId mismatch")
            ok_grants += 1
        print(
            f"Zitadel users total={len(z_users)} humans={len(_zitadel_humans(admin))} "
            f"verified v1 grants={ok_grants}/{len(mapping)}"
        )

    print("== Export archive ==")
    zips = sorted(EXPORT_DIR.glob("mits-v1-export-*.zip"), key=lambda p: p.stat().st_mtime)
    if not zips:
        failures.append("no export zip found")
    else:
        latest = zips[-1]
        try:
            zcounts = verify_export_zip(latest)
            print(f"{latest.name}: {zcounts}")
        except Exception as exc:
            failures.append(f"export zip verification failed: {exc}")

    if failures:
        print("\nFAILURES:")
        for failure in failures:
            print(" -", failure)
        return 1
    print("\nVERIFY PASSED")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("preflight", help="Read-only checks against v1, Zitadel and Neon")
    sub.add_parser("pilot", help="Import only the v1 admin into Zitadel for a login smoke test")
    sub.add_parser("zitadel", help="Import all 50 v1 users into Zitadel and grant roles")
    sub.add_parser("backup", help="Back up current v2 Neon data to exports/")
    wipe = sub.add_parser("wipe", help="Delete all v2 data except the kept developer account")
    wipe.add_argument("--yes", action="store_true", help="Confirm destructive wipe")
    sub.add_parser("import-db", help="Import v1 venues and mapped users into Neon")
    sub.add_parser("verify", help="Verify the full migration")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    handlers = {
        "preflight": cmd_preflight,
        "pilot": cmd_pilot,
        "zitadel": cmd_zitadel,
        "backup": cmd_backup,
        "wipe": cmd_wipe,
        "import-db": cmd_import_db,
        "verify": cmd_verify,
    }
    return handlers[args.command](args)


if __name__ == "__main__":
    raise SystemExit(main())
