from app.core.config import get_settings


def test_cors_origins_parse_comma_separated(monkeypatch) -> None:
    monkeypatch.setenv("CORS_ORIGINS", "http://localhost:3000, http://127.0.0.1:3000")
    get_settings.cache_clear()
    try:
        assert get_settings().cors_origins == [
            "http://localhost:3000",
            "http://127.0.0.1:3000",
        ]
    finally:
        get_settings.cache_clear()
