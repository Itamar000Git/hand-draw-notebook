"""All database models.

Import every model module here, so that `Base.metadata` knows all tables.
Alembic (`migrations/env.py`) imports this package for autogenerate.
"""

from app.db.base import Base
from app.models.auth import EmailLoginToken, Session
from app.models.user import User, UserIdentity

__all__ = ["Base", "EmailLoginToken", "Session", "User", "UserIdentity"]
