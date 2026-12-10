# Hand Draw Notebook

Draw in front of your webcam with a real pen, touchless, and share the drawing in Zoom.

## Repository layout

```
frontend/   React + TypeScript + Vite (Naama)
backend/    FastAPI + PostgreSQL (Itamar)
docker-compose.yml
.github/workflows/ci.yml
```

## Run the backend locally

Requirements: Docker Desktop (running) and, for local development, [uv](https://docs.astral.sh/uv/).

```bash
docker compose up -d --build
```

- API: http://localhost:8000
- Health check: http://localhost:8000/health
- API docs (Swagger): http://localhost:8000/docs

Run migrations (first time and after pulling new ones):

```bash
docker compose exec api alembic upgrade head
```

Stop everything:

```bash
docker compose down
```

### Backend development without Docker for the API

```bash
docker compose up -d db
cd backend
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --reload
```

Before pushing:

```bash
cd backend
uv run ruff check . --fix
uv run ruff format .
uv run pytest
```

## Configuration

Copy `.env.example` to `backend/.env` and adjust if needed. Never commit `.env`.

## Git workflow

- `main` is protected: changes go in only through a pull request approved by the other developer, with green CI.
- Each developer works on a personal branch: `itamar` and `naama`.
- Start every work session by syncing with main:

  ```bash
  git checkout <your-branch>
  git pull origin main
  ```

- Commit messages start with the Jira key, e.g. `HDN-1: add health check`.
