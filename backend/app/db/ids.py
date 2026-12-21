import uuid


def new_id() -> uuid.UUID:
    """A new random ID (UUIDv4) for a database row.

    Decided in HDN-27: UUIDv4 from the standard library.
    Drawing IDs are the exception: the browser creates them.
    """
    return uuid.uuid4()
