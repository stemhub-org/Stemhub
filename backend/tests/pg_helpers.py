"""A disposable PostgreSQL schema per test, for what a fake session cannot show:
row locks, concurrent transactions and real SQL.

Run with STEMHUB_TEST_DATABASE_URL pointing to a disposable PostgreSQL database;
the tests marked ``requires_postgres`` are skipped without it. Each test creates
and removes its own schema; existing schemas are untouched.
"""
import asyncio
import os
import uuid
from contextlib import asynccontextmanager

import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from stemhub.database import Base

DATABASE_URL = os.getenv("STEMHUB_TEST_DATABASE_URL")
requires_postgres = pytest.mark.skipif(not DATABASE_URL, reason="Requires STEMHUB_TEST_DATABASE_URL (PostgreSQL)")


@asynccontextmanager
async def database():
    schema = f"stemhub_test_{uuid.uuid4().hex}"
    admin = create_async_engine(DATABASE_URL)
    engine = None
    try:
        async with admin.begin() as conn:
            await conn.execute(text(f'CREATE SCHEMA "{schema}"'))
        engine = create_async_engine(DATABASE_URL, connect_args={"server_settings": {"search_path": schema}})
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        yield engine, async_sessionmaker(engine, expire_on_commit=False)
    finally:
        if engine is not None:
            await engine.dispose()
        async with admin.begin() as conn:
            await conn.execute(text(f'DROP SCHEMA IF EXISTS "{schema}" CASCADE'))
        await admin.dispose()


async def backend_pid(db) -> int:
    """The PostgreSQL process serving this session, to watch it with ``wait_until_locked``."""
    return (await db.execute(text("SELECT pg_backend_pid()"))).scalar_one()


async def wait_until_locked(engine, pid: int) -> None:
    """Return once the session is really waiting for another one's lock: no
    assumption about how the tasks are scheduled."""
    for _ in range(200):
        async with engine.connect() as conn:
            waiting = (await conn.execute(text(
                "SELECT wait_event_type = 'Lock' FROM pg_stat_activity WHERE pid = :pid"
            ), {"pid": pid})).scalar_one()
        if waiting:
            return
        await asyncio.sleep(0.01)
    pytest.fail("The session never waited for another one's lock")
