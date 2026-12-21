"""All database models.

Import every model module here, so that `Base.metadata` knows all tables.
Alembic (`migrations/env.py`) imports this package for autogenerate.
"""

from app.db.base import Base

__all__ = ["Base"]
