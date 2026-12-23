"""Constraint checks for the auth tables (HDN-27, stage 2)."""

import hashlib
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import EmailLoginToken, Session, User, UserIdentity


def _hash(token: str) -> bytes:
    return hashlib.sha256(token.encode()).digest()


def _in_one_day() -> datetime:
    return datetime.now(UTC) + timedelta(days=1)


async def _add_user(db: AsyncSession, email: str = "dana@example.com") -> User:
    user = User(email=email)
    db.add(user)
    await db.flush()
    return user


async def test_email_is_unique(db_session: AsyncSession) -> None:
    await _add_user(db_session)

    with pytest.raises(IntegrityError, match="uq_users_email"):
        async with db_session.begin_nested():
            await _add_user(db_session)


async def test_email_must_be_lower_case(db_session: AsyncSession) -> None:
    with pytest.raises(IntegrityError, match="ck_users_email_lower_case"):
        async with db_session.begin_nested():
            await _add_user(db_session, "Dana@Example.com")


async def test_same_google_account_cannot_belong_to_two_users(db_session: AsyncSession) -> None:
    dana = await _add_user(db_session, "dana@example.com")
    noa = await _add_user(db_session, "noa@example.com")
    db_session.add(UserIdentity(user_id=dana.id, provider="google", provider_user_id="123"))
    await db_session.flush()

    with pytest.raises(IntegrityError, match="uq_user_identities_provider_provider_user_id"):
        async with db_session.begin_nested():
            db_session.add(UserIdentity(user_id=noa.id, provider="google", provider_user_id="123"))
            await db_session.flush()


async def test_unknown_provider_is_refused(db_session: AsyncSession) -> None:
    user = await _add_user(db_session)

    with pytest.raises(IntegrityError, match="ck_user_identities_provider_known"):
        async with db_session.begin_nested():
            db_session.add(UserIdentity(user_id=user.id, provider="apple", provider_user_id="1"))
            await db_session.flush()


async def test_session_token_hash_is_unique(db_session: AsyncSession) -> None:
    user = await _add_user(db_session)
    db_session.add(Session(user_id=user.id, token_hash=_hash("a"), expires_at=_in_one_day()))
    await db_session.flush()

    with pytest.raises(IntegrityError, match="uq_sessions_token_hash"):
        async with db_session.begin_nested():
            db_session.add(
                Session(user_id=user.id, token_hash=_hash("a"), expires_at=_in_one_day())
            )
            await db_session.flush()


async def test_deleting_a_user_removes_identities_and_sessions(db_session: AsyncSession) -> None:
    user = await _add_user(db_session)
    db_session.add_all(
        [
            UserIdentity(user_id=user.id, provider="email", provider_user_id=user.email),
            Session(user_id=user.id, token_hash=_hash("a"), expires_at=_in_one_day()),
        ]
    )
    await db_session.flush()

    await db_session.execute(delete(User).where(User.id == user.id))

    assert await db_session.scalar(select(func.count()).select_from(UserIdentity)) == 0
    assert await db_session.scalar(select(func.count()).select_from(Session)) == 0


async def test_email_link_defaults(db_session: AsyncSession) -> None:
    link = EmailLoginToken(
        email="dana@example.com", token_hash=_hash("link"), expires_at=_in_one_day()
    )
    db_session.add(link)
    await db_session.flush()
    await db_session.refresh(link)

    assert link.return_to == "/"
    assert link.used_at is None
