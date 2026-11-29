# SolarSense API: small Linux image, same as what Render will run.
FROM python:3.12-slim

# uv installs the exact versions from uv.lock
COPY --from=ghcr.io/astral-sh/uv:0.11.32 /uv /bin/uv

ENV PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PATH="/app/backend/.venv/bin:$PATH" \
    FASTEMBED_CACHE_PATH=/app/models \
    OMP_NUM_THREADS=1 \
    MALLOC_ARENA_MAX=2

WORKDIR /app/backend

# 1. Dependencies first (cached layer), without dev tools like pytest/scikit-learn
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --locked --no-dev --no-install-project

# 2. App code
COPY backend/ ./

# 3. Download the embedding model at build time (faster cold starts)
RUN python -c "from app.services.embeddings import FastEmbedder; FastEmbedder()"

# 4. Run as a normal user, not root
RUN useradd --create-home app && chown -R app /app
USER app

EXPOSE 8000
# One worker, no reload: smallest memory footprint. Render sets $PORT.
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1"]
