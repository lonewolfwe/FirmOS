import os

# Local Docker Compose defaults. A real environment variable always wins.
os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("DATABASE_URL", "postgresql+psycopg://firmos:firmos@localhost:5432/firmos")
os.environ.setdefault("JWT_SECRET_KEY", "test-only-not-a-production-secret")
os.environ.setdefault("STORAGE_ROOT", "storage")
os.environ.setdefault("CORS_ORIGINS", "http://localhost:3000")
