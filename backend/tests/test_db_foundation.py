"""Checks for the shared database setup from HDN-27, stage 1."""

import uuid
from datetime import datetime

from sqlalchemy import MetaData, String, UniqueConstraint, select, text, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from app.core.config import settings
from app.db.base import NAMING_CONVENTION, Base
from app.db.ids import new_id
from app.models.mixins import IdMixin, TimestampMixin


# A throwaway table used only by these tests. It lives on its own metadata, so it never
# reaches the real migrations, and it is created inside the test transaction, so it is
# rolled back with it.
class _SampleBase(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)


class Sample(IdMixin, TimestampMixin, _SampleBase):
    __tablename__ = "sample"
    __table_args__ = (UniqueConstraint("name"),)

    name: Mapped[str] = mapped_column(String(100))


async def _create_sample_table(session: AsyncSession) -> None:
    connection = await session.connection()
    await connection.run_sync(lambda sync_conn: Sample.__table__.create(sync_conn))


def test_tests_use_the_test_database() -> None:
    assert settings.database_url.endswith("_test")


def test_new_id_is_a_random_uuid() -> None:
    first, second = new_id(), new_id()

    assert first.version == 4
    assert first != second


def test_base_uses_the_naming_convention() -> None:
    assert Base.metadata.naming_convention == NAMING_CONVENTION


def test_constraint_names_follow_the_convention() -> None:
    names = {constraint.name for constraint in Sample.__table__.constraints}

    assert "pk_sample" in names
    assert "uq_sample_name" in names


async def test_new_row_gets_id_and_times(db_session: AsyncSession) -> None:
    await _create_sample_table(db_session)

    row = Sample(name="cat")
    db_session.add(row)
    await db_session.flush()
    await db_session.refresh(row)

    assert isinstance(row.id, uuid.UUID)
    assert isinstance(row.created_at, datetime)
    assert row.created_at.tzinfo is not None
    assert row.updated_at == row.created_at


async def test_updated_at_changes_on_update(db_session: AsyncSession) -> None:
    await _create_sample_table(db_session)
    row = Sample(name="cat")
    db_session.add(row)
    await db_session.flush()

    # Inside one transaction now() never moves, so start from an old value instead.
    await db_session.execute(
        text("UPDATE sample SET updated_at = '2000-01-01T00:00:00Z' WHERE id = :id"),
        {"id": row.id},
    )
    await db_session.execute(update(Sample).where(Sample.id == row.id).values(name="dog"))

    updated_at = await db_session.scalar(select(Sample.updated_at).where(Sample.id == row.id))
    assert updated_at is not None
    assert updated_at.year != 2000


async def test_changes_are_rolled_back_after_each_test(db_session: AsyncSession) -> None:
    # The sample table was created by the tests above; if their transactions had not been
    # rolled back, it would still exist here.
    exists = await db_session.scalar(text("SELECT to_regclass('public.sample') IS NOT NULL"))
    assert exists is False
