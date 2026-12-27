"""Scrape MITS Booking v1 through its admin JSON API and write a CSV zip.

Usage (from server/):
    V1_ADMIN_EMAIL=... V1_ADMIN_PASSWORD=... uv run python -m scripts.v1_export
    uv run python -m scripts.v1_export --out ../exports/mits-v1-export.zip

The archive never includes password hashes. The login session is kept in memory.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from scripts.v1_common import (  # noqa: E402
    BCRYPT_RE,
    EXPORT_DIR,
    V1Client,
    ensure_export_dir,
    fetch_v1_password_hashes,
    load_env_file,
    local_timestamp,
    scrape_v1,
    summarize_reservations,
    utc_now_iso,
    verify_export_zip,
    write_export_zip,
)

README = """MITS Booking v1 export
=======================

Scraped from the legacy admin JSON API (not a database dump).
Every CSV is UTF-8 with BOM for Excel compatibility. Dates are ISO (YYYY-MM-DD),
times are 24-hour HH:MM. No password hashes are included in this archive.

Files
-----
users.csv
    legacy_v1_id, email, username, is_active
    (v1 password hashes were deliberately removed.)
venues.csv
    legacy_v1_id, name, location, capacity, active
reservations_history.csv
    All v1 history rows. Slots were stored in v1 as "11:30-12.00"; slot_raw keeps
    the original display value. end_time "24:00" plus crosses_midnight=true marks
    23:30-00:00 slots, which do not fit v2's 07:30-23:30 window.
reservations_active.csv
    v1 active reservations (empty at scrape time).
keys_active.csv / keys_history.csv
    v1 key system. v2 has no key feature; archival only.
news.csv
    v1 news (empty at scrape time).
migration_manifest.json
    Counts, validation checks and per-venue booking totals.
"""


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=None, help="Output zip path")
    parser.add_argument("--no-public-check", action="store_true", help="Skip /api/bookings cross-check")
    args = parser.parse_args()

    load_env_file()
    ensure_export_dir()
    out_path = args.out or (EXPORT_DIR / f"mits-v1-export-{local_timestamp()}.zip")
    if not out_path.is_absolute():
        out_path = (Path.cwd() / out_path).resolve()

    with V1Client() as client:
        client.login()
        print("Logged in to v1 admin API.")
        dataset = scrape_v1(client)
        print(
            "Fetched: users={users} venues={venues} history={history} active={active} "
            "keys_active={ka} keys_history={kh} news={news}".format(
                users=len(dataset["users"]),
                venues=len(dataset["venues"]),
                history=len(dataset["history"]),
                active=len(dataset["active"]),
                ka=len(dataset["keys_active"]),
                kh=len(dataset["keys_history"]),
                news=len(dataset["news"]),
            )
        )

        # Read hashes only to validate their format; they are never exported.
        hashes = fetch_v1_password_hashes(client)
        bcrypt_ok = sum(1 for row in hashes if BCRYPT_RE.match(row["password_hash"]))
        if bcrypt_ok != len(dataset["users"]):
            raise SystemExit(
                f"Password hash precheck failed: {bcrypt_ok} of {len(dataset['users'])} are bcrypt."
            )
        del hashes

        public_counts: dict[str, int] | None = None
        if not args.no_public_check and dataset["venues"]:
            public_counts = client.public_venue_booking_counts(
                [venue["name"] for venue in dataset["venues"]]
            )

    history_summary = summarize_reservations(dataset["history"])
    manifest = {
        "source": client.base_url,
        "generated_at": utc_now_iso(),
        "record_counts": {
            "users": len(dataset["users"]),
            "venues": len(dataset["venues"]),
            "reservations_history": len(dataset["history"]),
            "reservations_active": len(dataset["active"]),
            "keys_active": len(dataset["keys_active"]),
            "keys_history": len(dataset["keys_history"]),
            "news": len(dataset["news"]),
        },
        "raw_response_counts": dataset["raw_counts"],
        "users": {
            "active": sum(1 for row in dataset["users"] if row["is_active"]),
            "inactive": sum(1 for row in dataset["users"] if not row["is_active"]),
            "bcrypt_hashes_checked": bcrypt_ok,
            "password_hashes_exported": 0,
        },
        "venues": {
            "active": sum(1 for row in dataset["venues"] if row["active"]),
            "inactive": sum(1 for row in dataset["venues"] if not row["active"]),
        },
        "reservations_history": history_summary,
        "public_per_venue_crosscheck": (
            {
                "source": "/api/bookings?venue=<name>",
                "counts": public_counts,
                "matches_admin_history": bool(
                    public_counts is not None
                    and all(
                        public_counts.get(name) == count
                        for name, count in history_summary["per_venue"].items()
                    )
                ),
            }
            if public_counts is not None
            else {"skipped": True}
        ),
        "notes": [
            "v1 slot display used a dot before minutes (e.g. 11:30-12.00); normalized in CSV.",
            "23:30-00:00 rows are flagged crosses_midnight=true and importable_to_v2=false.",
            "v2 has no key table; keys are archived only.",
            "No password hashes or admin credentials are present in this archive.",
        ],
    }

    write_export_zip(dataset, manifest, out_path, README)
    verified = verify_export_zip(out_path)
    expected = {
        "users.csv": len(dataset["users"]),
        "venues.csv": len(dataset["venues"]),
        "reservations_history.csv": len(dataset["history"]),
        "reservations_active.csv": len(dataset["active"]),
        "keys_active.csv": len(dataset["keys_active"]),
        "keys_history.csv": len(dataset["keys_history"]),
        "news.csv": len(dataset["news"]),
    }
    if verified != expected:
        raise SystemExit(f"Zip verification failed: expected {expected}, got {verified}")

    print(f"Wrote {out_path} ({out_path.stat().st_size:,} bytes)")
    print(f"Verified row counts: {verified}")
    print(
        "History: {count} rows from {first} to {last}; "
        "importable_to_v2={imp}; crosses_midnight={midnight}".format(
            count=history_summary["count"],
            first=history_summary["first_date"],
            last=history_summary["last_date"],
            imp=history_summary["importable_to_v2"],
            midnight=history_summary["crosses_midnight"],
        )
    )
    cross = manifest["public_per_venue_crosscheck"]
    if "matches_admin_history" in cross:
        print(f"Public /api/bookings per-venue cross-check matches: {cross['matches_admin_history']}")
        if not cross["matches_admin_history"]:
            print("WARNING: public per-venue counts differ from admin history:", cross)
            return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
