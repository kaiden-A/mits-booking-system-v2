"""Reset the database to zero data.

Truncates all business tables (CASCADE) and keeps the time_slots configuration.
Safe to run anytime - schema is untouched.

Usage: uv run python -m scripts.reset
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from sqlalchemy import text

from app.database import engine

TABLES = ["notifications", "reservations", "news", "venues", "users"]


def main() -> None:
    with engine.begin() as conn:
        conn.execute(text("TRUNCATE TABLE " + ", ".join(TABLES) + " CASCADE"))
        slot_count = conn.execute(text("SELECT count(*) FROM time_slots")).scalar_one()
        print(f"truncated: {', '.join(TABLES)}")
        print(f"kept time_slots: {slot_count} rows (config)")


if __name__ == "__main__":
    main()