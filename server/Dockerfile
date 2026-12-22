# MITS Booking API — Cloud Run
FROM ghcr.io/astral-sh/uv:python3.13-bookworm-slim

WORKDIR /app

ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy

COPY pyproject.toml uv.lock README.md alembic.ini ./
COPY alembic/ alembic/
COPY scripts/ scripts/
COPY templates/ templates/
COPY src/ src/

# Install dependencies AND the project (editable) at build time so the
# runtime never has to resolve or build packages.
RUN uv sync --frozen --no-dev

ENV PATH="/app/.venv/bin:$PATH"

EXPOSE 8080

# Cloud Run injects PORT; fall back to 8080 for local runs.
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8080}"]
