# MITS Booking API

FastAPI + PostgreSQL (Neon) backend deployed to Cloud Run as
`mits-booking-server-v2` in project `elysiaa-api`, region `asia-southeast1`.

## Deploy

Pushes to `master` that touch `server/**` trigger `.github/workflows/cd.yml`:

1. Build `server/Dockerfile` (context `./server`).
2. Push `kaiden122/mits-booking-server-v2:<short-sha>` and `:latest` to Docker Hub.
3. Deploy the new image tag to Cloud Run.

Required GitHub Actions configuration:

- Secrets: `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`, `GCP_SA_KEY`
- Variable: `APP_NAME=mits-booking-server-v2`

Runtime environment variables are configured on the Cloud Run service.

## Local

```bash
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --host 0.0.0.0 --port 8080
```
