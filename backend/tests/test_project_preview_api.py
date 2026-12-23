"""The preview endpoints, on a store that has to download a copy to send it."""
import asyncio
import io
import uuid
from datetime import datetime, timezone

import pytest
from fastapi import FastAPI, UploadFile
from fastapi.testclient import TestClient
from sqlalchemy import select

from pg_helpers import backend_pid, database, requires_postgres, wait_until_locked
from stemhub.auth import get_current_user
from stemhub.database import get_db
from stemhub.models import Project, User
from stemhub.routers import projects
from stemhub.storage import DiskStore, StorageService, get_storage_service
from storage_helpers import opened_store


class _OneProject:
    def __init__(self, project):
        self.project = project

    async def execute(self, _):
        return self

    def scalar_one_or_none(self):
        return self.project


@pytest.fixture
def downloads(tmp_path, monkeypatch):
    folder = tmp_path / "downloads"
    folder.mkdir()
    monkeypatch.setattr("tempfile.tempdir", str(folder))
    return folder


@pytest.mark.parametrize("range_header, status", [
    (None, 200), ("bytes=0-3", 206), ("bytes=999999-", 416), ("bytes=nonsense", 400),
])
def test_no_downloaded_copy_remains_whatever_the_range(range_header, status, tmp_path, downloads):
    user = User(id=uuid.uuid4(), email="demo@example.com", username="demo")
    project = Project(id=uuid.uuid4(), owner_id=user.id, name="Demo", created_at=datetime.now(timezone.utc))
    with opened_store("gcs", tmp_path) as store:
        storage = StorageService(store)
        storage.store_project_preview(project_id=project.id, filename="mix.mp3", source=io.BytesIO(b"audio data"))
        app = FastAPI()
        app.include_router(projects.router)
        app.dependency_overrides[get_db] = lambda: _OneProject(project)
        app.dependency_overrides[get_current_user] = lambda: user
        app.dependency_overrides[get_storage_service] = lambda: storage

        response = TestClient(app).get(
            f"/projects/{project.id}/preview", headers={"Range": range_header} if range_header else {}
        )

    assert response.status_code == status
    if status == 200:
        assert (response.content, response.headers["content-type"]) == (b"audio data", "audio/mpeg")
    assert list(downloads.iterdir()) == []


@requires_postgres
def test_two_previews_uploaded_at_once_wait_for_each_other(tmp_path):
    async def scenario():
        storage = StorageService(DiskStore(tmp_path))
        async with database() as (engine, sessions):
            async with sessions() as db:
                owner = User(email="owner@example.com", username="owner", password_hash="unused")
                db.add(owner)
                await db.flush()
                db.add(Project(owner_id=owner.id, name="Night Drive"))
                await db.commit()
                project_id = (await db.execute(select(Project.id))).scalar_one()

            def upload(db, name):
                return projects.upload_project_preview(
                    project_id, preview=UploadFile(io.BytesIO(name.encode()), filename=name),
                    current_user=owner, db=db, storage=storage,
                )

            async with sessions() as second:
                second_pid = await backend_pid(second)
                async with sessions() as first:
                    await upload(first, "a.wav")
                    waiting = asyncio.create_task(upload(second, "b.wav"))
                    await wait_until_locked(engine, second_pid)
                await asyncio.wait_for(waiting, timeout=5)
            with storage.fetch_project_preview(project_id) as path:
                assert path.name == "b.wav"
    asyncio.run(scenario())
