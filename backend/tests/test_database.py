from sqlalchemy import text

from app.db.session import get_db


def test_database_session_executes_and_closes() -> None:
    session_gen = get_db()
    session = next(session_gen)
    try:
        assert session.execute(text("SELECT 1")).scalar_one() == 1
    finally:
        session_gen.close()

    assert not session.is_active
