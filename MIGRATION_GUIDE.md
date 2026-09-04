# MongoDB → Neon Data Migration Guide

Goal: preserve existing MITS Booking data so the transition to FastAPI + Neon + Next.js + Zitadel works smoothly.

## Recommended Strategy

Use a staged, repeatable migration instead of a one-time manual export:

1. Back up MongoDB.
2. Create the Neon schema.
3. Export MongoDB into staging tables.
4. Transform and validate the data.
5. Import into production tables.
6. Freeze old writes.
7. Run a final delta migration.
8. Switch FastAPI to Neon.
9. Keep the old system available for rollback.

## MongoDB → Neon Mapping

| MongoDB | Neon |
|---|---|
| `user` | `users` |
| `venue` | `venues` |
| `reserve` | `reservations` with `status = 'active'` |
| `history` | `reservations` with `status = 'history'` |
| `activeKey` | `venue_keys` |
| `historyKey` | `key_history` |
| `news` | `news` |

Use **one** `reservations` table instead of separate active/history collections.

## Preserve Legacy IDs

Do not use MongoDB ObjectIds directly as your main PostgreSQL IDs.

Use UUIDs for Neon records and preserve the old IDs:

```text
users
- id UUID
- legacy_mongo_id TEXT UNIQUE
- zitadel_subject TEXT UNIQUE
- email
- username
- is_active
- created_at
- updated_at
```

```text
venues
- id UUID
- legacy_mongo_id TEXT UNIQUE
- name
- location
- capacity
- active
```

The `legacy_mongo_id` fields make the migration:

- Repeatable
- Idempotent
- Easy to audit
- Safe for foreign-key mapping
- Easier to roll back or compare

## Important Authentication Decision

**Do not migrate `users.password` into the new application database.**

Zitadel should own:

- Passwords
- Login sessions
- MFA
- Password resets
- Account recovery

Migrate the following user data:

- MongoDB user ID
- Email
- Username
- Deleted/deactivated state
- Zitadel user ID

Recommended migration process:

1. Create or invite users in Zitadel.
2. Match users by verified email.
3. Store the Zitadel user ID as `zitadel_subject`.
4. Link their existing bookings using the old MongoDB user ID.
5. Require a password reset if Zitadel cannot import the existing bcrypt hashes.

Existing passwords will not automatically work with Zitadel unless Zitadel explicitly supports importing your current bcrypt hash format.

## Reservation Migration

The current system has inconsistent slot formats:

- Some records may contain `07:30`
- Some may contain `07:30-08:00`
- Display formatting can produce `08.00` instead of `08:00`

Normalize every record during migration:

```text
start_time = 07:30
end_time   = 08:00
```

Recommended table:

```text
reservations
- id UUID
- legacy_mongo_id TEXT UNIQUE
- user_id UUID
- venue_id UUID
- booking_date DATE
- start_time TIME
- end_time TIME
- reason TEXT
- status TEXT
- created_at TIMESTAMPTZ
- updated_at TIMESTAMPTZ
```

Add this constraint:

```sql
UNIQUE (venue_id, booking_date, start_time)
```

Import rules:

- Records from `reserve` become `status = 'active'`.
- Records from `history` become `status = 'history'`.
- Preserve the original collection in a migration field or audit table.
- Do not automatically archive old active records during migration.
- Preserve the original state first, then let the new archival job handle future transitions.

## Key Migration

For each `activeKey` record:

- Map `venueId` through the venue ID map.
- Map `userId` through the user ID map.
- Convert `keyStatus: 'active'` to `status: 'checked_out'`.
- Convert `keyStatus: 'available'` or `'returned'` to `status: 'available'`.
- Preserve `takeTime` and `returnTime`.

Recommended tables:

```text
venue_keys
- id UUID
- legacy_mongo_id TEXT UNIQUE
- venue_id UUID UNIQUE
- status
- current_user_id UUID NULL
- taken_at TIMESTAMPTZ NULL
```

```text
key_history
- id UUID
- legacy_mongo_id TEXT UNIQUE
- venue_id UUID
- user_id UUID
- taken_at TIMESTAMPTZ
- returned_at TIMESTAMPTZ
```

The unique `venue_id` constraint ensures each venue has only one active key record.

## Migration Tool

Use a Python migration CLI with:

- `pymongo` for reading MongoDB
- `psycopg` or SQLAlchemy for Neon
- A transaction per logical dataset
- JSONL export files for repeatable dry runs

Recommended phases inside the script:

1. Export users, venues, reservations, keys, and news.
2. Convert ObjectIds to strings.
3. Insert users and build the user ID map.
4. Insert venues and build the venue ID map.
5. Insert reservations using both maps.
6. Insert keys and key history.
7. Insert news.
8. Run validation queries.
9. Produce a migration report.

The script should be safe to run multiple times using `legacy_mongo_id` with `ON CONFLICT DO UPDATE`.

## Cutover Process

For minimal downtime:

1. Run the initial migration while the old system is still active.
2. Compare MongoDB and Neon counts.
3. Test FastAPI against Neon in read-only mode.
4. Announce a short maintenance window.
5. Disable booking writes in the old application.
6. Export only records changed after the first migration.
7. Import the final changes.
8. Run the validation report again.
9. Switch FastAPI to the Neon connection.
10. Enable the Next.js application.
11. Keep the old application available but read-only for rollback.

Do not allow both systems to write bookings at the same time. That can create duplicate or conflicting reservations.

## Validation Checklist

Before switching production traffic, verify:

- User count matches, including deactivated users.
- Every booking user maps to a Neon user.
- Every booking venue maps to a Neon venue.
- Venue count matches.
- Active reservation count matches.
- Historical reservation count matches.
- Key count and key history count match.
- News count matches.
- No duplicate `(venue_id, booking_date, start_time)` values exist.
- All slot times are valid 30-minute intervals.
- All dates are interpreted using `Asia/Kuala_Lumpur`.
- Deleted users remain deactivated.
- The admin account has the correct Zitadel role.
- User dashboard results match the old system.
- Availability results match the old system.
- Admin booking results match the old system.

## Information Needed Before Execution

Before writing the migration script, confirm:

1. Whether production data exists in the current MongoDB.
2. Whether existing users must keep their current passwords.
3. Whether a short maintenance window is acceptable.
4. Whether reservations should use one table with a `status` field.
5. The exact MongoDB collection names and approximate record counts.
6. Whether all existing users can be matched to Zitadel by email.

The safest path is: **initial import, validation, short write freeze, final delta import, then cutover**.