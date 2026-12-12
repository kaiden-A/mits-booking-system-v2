# MITS Booking API — Cloud Run
FROM ghcr.io/astral-sh/uv:python3.13-bookworm-slim

WORKDIR /app

ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy

COPY pyproject.toml uv.lock alembic.ini ./
COPY alembic/ alembic/
COPY scripts/ scripts/
COPY templates/ templates/
COPY src/ src/

RUN uv sync --frozen --no-dev --no-install-project

EXPOSE 8080

CMD ["sh", "-c", "uv run alembic upgrade head && uv run uvicorn app.main:app --host 0.0.0.0 --port 8080"]