from starlette.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app.core.config import get_settings
from app.db.session import get_db
from app.main import app


def test_health_reports_application_and_database() -> None:
    with TestClient(app) as client:
        response = client.get("/api/v1/health")

    assert response.status_code == 200
    assert response.json() == {"application": "ok", "database": "ok"}


def test_health_reports_database_outage_separately() -> None:
    class BrokenSession:
        def execute(self, statement: object) -> None:
            del statement
            raise OperationalError("SELECT 1", {}, Exception("connection refused"))

        def close(self) -> None:
            return None

    def override_db():
        session = BrokenSession()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_db
    try:
        with TestClient(app) as client:
            response = client.get("/api/v1/health")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    assert response.json() == {"application": "ok", "database": "unavailable"}


def test_health_does_not_expose_secrets() -> None:
    settings = get_settings()
    with TestClient(app) as client:
        response = client.get("/api/v1/health")

    body = response.text
    assert settings.jwt_secret_key not in body
    assert settings.database_url not in body


def test_unknown_route_uses_error_shape() -> None:
    with TestClient(app) as client:
        response = client.get("/api/v1/missing")

    assert response.status_code == 404
    assert response.json() == {"error": {"code": "http_error", "message": "Not Found"}}


def test_cors_allows_configured_origin() -> None:
    with TestClient(app) as client:
        response = client.options(
            "/api/v1/health",
            headers={
                "Origin": "http://localhost:3000",
                "Access-Control-Request-Method": "GET",
            },
        )

    assert response.headers.get("access-control-allow-origin") == "http://localhost:3000"
