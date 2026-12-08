# MITS Booking API

FastAPI + Neon + Zitadel + Brevo.

## Dev login

The dev login is a development-only shortcut that bypasses Zitadel and writes
to a separate database. It is never registered when `APP_ENV=prod`.

Environment (`server/.env`):

```env
APP_ENV=dev
DATABASE_URL_DEV=postgresql://...
DEV_LOGIN_ENABLED=true
DEV_SESSION_TTL_HOURS=12
DEV_EMAIL_RECIPIENTS=amirikhwanfaisal@gmail.com,kaidenadev@gmail.com,kaidenauat@gmail.com
```

Client (`client/.env.development`):

```env
NEXT_PUBLIC_DEV_LOGIN=1
```

Seed the dev database (safe: it refuses to run against `DATABASE_URL`):

```powershell
uv run python -m scripts.seed_dev
uv run python -m scripts.seed_dev --reset
```

Open `http://localhost:3000/dev/login`, pick a persona, choose one or more
roles, and sign in. Requests carrying the `app_dev` cookie use
`DATABASE_URL_DEV`; all other requests use `DATABASE_URL`.

### Email safety

When `APP_ENV=dev` and `DEV_EMAIL_RECIPIENTS` is set, every app-generated email
is redirected round-robin to those addresses. The subject is prefixed with
`[DEV → original@address]` and the HTML gets a DEV banner showing the original
recipient. The original recipient is never contacted in dev.

The dev page also has:

- **Hantar emel ujian** — renders the real reminder template through Brevo.
- **Jalankan peringatan due** — runs the real notification query against the
  dev database.

### Disable

Set `DEV_LOGIN_ENABLED=false`; the `/api/auth/dev/*` routes are then not
registered. Production (`APP_ENV=prod`) refuses to start with dev login or dev
email redirects enabled.
