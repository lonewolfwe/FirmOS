# FirmOS API

FastAPI modular monolith for FirmOS. This milestone provides configuration, PostgreSQL connectivity, Alembic, and a health check. It does not define tables or authentication.

The Vite frontend at the repository root is separate. Do not put `DATABASE_URL` or `JWT_SECRET_KEY` in frontend environment files.

## Prerequisites

- Python 3.11 or newer
- Docker with Docker Compose

## Configure

From `backend/`:

```powershell
Copy-Item .env.example .env
```

```bash
cp .env.example .env
```

`.env.example` matches the local Compose database. Change `DATABASE_URL` and `JWT_SECRET_KEY` for any shared or deployed environment. `JWT_SECRET_KEY` is loaded now and used in a later authentication milestone.

| Variable | Purpose |
|---|---|
| `APP_ENV` | Runtime name, such as `development` or `test` |
| `DATABASE_URL` | SQLAlchemy URL using the `postgresql+psycopg` driver |
| `JWT_SECRET_KEY` | Placeholder secret for future JWT signing |
| `STORAGE_ROOT` | Directory reserved for private local files |
| `CORS_ORIGINS` | Comma-separated browser origins. Local Vite uses `http://localhost:3000` |

## Start PostgreSQL

From the repository root:

```powershell
docker compose up -d
docker compose ps
```

Wait until `firmos-postgres` is healthy. The database listens on `localhost:5432` unless `POSTGRES_PORT` is set. Local credentials are user `firmos`, password `firmos`, database `firmos`.

## Run the API

From `backend/`:

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\alembic upgrade head
.\.venv\Scripts\uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

```bash
python -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/alembic upgrade head
.venv/bin/uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Health check: [http://127.0.0.1:8000/api/v1/health](http://127.0.0.1:8000/api/v1/health)

```json
{"application": "ok", "database": "ok"}
```

The process returns HTTP 200 when it can answer. `database` is `unavailable` when PostgreSQL cannot be reached, while `application` stays `ok`.

There are no schema revisions yet. `alembic upgrade head` confirms the migration environment against the empty metadata.

## Tests

Start PostgreSQL first, then from `backend/`:

```powershell
.\.venv\Scripts\python -m pytest
```

## Layout

```
backend/
  app/
    main.py             application factory
    core/               settings and error handlers
    db/                 engine, session dependency, declarative base
    api/v1/             versioned HTTP routes
    modules/            later feature modules
  alembic/              migration environment; versions/ is empty
  tests/
```
