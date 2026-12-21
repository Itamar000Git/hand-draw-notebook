"""Shared test setup.

Tests run on their own database (`hdn_test` by default), never on the development
database. At the start of a test run the test database is dropped, created again and
migrated to the latest revision. Each test that uses `db_session` runs inside a
transaction that is rolled back at the end, so every test starts from an empty database.
"""

import os

TEST_DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+asyncpg://hdn:hdn@localhost:5432/hdn_test"
)
# Set before the app is imported, so the app, Alembic and the tests all use the test database.
os.environ["DATABASE_URL"] = TEST_DATABASE_URL

import asyncio  # noqa: E402
from collections.abc import AsyncIterator  # noqa: E402
from pathlib import Path  # noqa: E402

import asyncpg  # noqa: E402
import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from sqlalchemy.engine import URL, make_url  # noqa: E402
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine  # noqa: E402
from sqlalchemy.pool import NullPool  # noqa: E402

BACKEND_DIR = Path(__file__).resolve().parent.parent


async def _recreate_database(url: URL) -> None:
    name = url.database
    if not name or not name.endswith("_test"):
        # Safety net: never drop a database that is not clearly a test database.
        raise RuntimeError(f"Refusing to recreate {name!r}: test database names must end in _test")

    connection = await asyncpg.connect(
        user=url.username,
        password=url.password,
        host=url.host,
        port=url.port or 5432,
        database="postgres",
    )
    try:
        await connection.execute(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)')
        await connection.execute(f'CREATE DATABASE "{name}"')
    finally:
        await connection.close()


@pytest.fixture(scope="session", autouse=True)
def test_database() -> str:
    """Create a fresh test database and run all migrations on it, once per test run."""
    asyncio.run(_recreate_database(make_url(TEST_DATABASE_URL)))

    config = Config(str(BACKEND_DIR / "alembic.ini"))
    command.upgrade(config, "head")
    return TEST_DATABASE_URL


@pytest.fixture
async def db_session() -> AsyncIterator[AsyncSession]:
    """A session whose changes are all rolled back when the test ends.

    Code under test may call `commit()`: with `create_savepoint` that only releases a
    savepoint, and the outer transaction is still rolled back at the end.
    """
    engine = create_async_engine(TEST_DATABASE_URL, poolclass=NullPool)
    async with engine.connect() as connection:
        transaction = await connection.begin()
        session = AsyncSession(
            bind=connection,
            expire_on_commit=False,
            join_transaction_mode="create_savepoint",
        )
        try:
            yield session
        finally:
            await session.close()
            await transaction.rollback()
    await engine.dispose()
