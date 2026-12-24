"""A project in a real database, and saves to its branches through the routes."""
import uuid
from types import SimpleNamespace

from stemhub.models import Blob, Branch, Collaborator, Project, User
from stemhub.routers.branches import create_branch
from stemhub.routers.versions import create_version_from_manifest
from stemhub.schemas import BranchCreate, VersionFromManifestCreate

SHA = "a" * 64


def manifest(sha: str = SHA) -> dict:
    return {"manifest_version": 2, "source_daw": "FL Studio", "project_file": {"sha256": sha, "size_bytes": 1, "path": "Song.flp"}}


async def seed(sessions) -> SimpleNamespace:
    """An owner, an editor, a viewer, and a project with an empty main branch and one stored file."""
    async with sessions() as db:
        users = {
            name: User(email=f"{name}@example.com", username=name, password_hash="unused")
            for name in ("owner", "editor", "viewer")
        }
        db.add_all(users.values())
        await db.flush()
        project = Project(owner_id=users["owner"].id, name="Night Drive")
        other = Project(owner_id=users["owner"].id, name="Other")
        db.add_all([project, other])
        await db.flush()
        main, elsewhere = Branch(project_id=project.id, name="main"), Branch(project_id=other.id, name="main")
        db.add_all([main, elsewhere])
        for name, role in (("editor", "Editor"), ("viewer", "Viewer")):
            db.add(Collaborator(project_id=project.id, user_id=users[name].id, role=role))
        for owner_project in (project, other):
            db.add(Blob(project_id=owner_project.id, sha256=SHA, size_bytes=1, storage_uri="localfs:a", ref_count=0))
        await db.commit()
        return SimpleNamespace(**users, project=project, main=main, elsewhere=elsewhere)


async def save(sessions, user, branch, *, db=None, **fields):
    payload = VersionFromManifestCreate.model_validate({"manifest": manifest(), **fields})
    if db is not None:
        return await create_version_from_manifest(branch.id, payload, current_user=user, db=db)
    async with sessions() as own:
        return await create_version_from_manifest(branch.id, payload, current_user=user, db=own)


async def start_branch(sessions, user, project, *, start: uuid.UUID | None, name: str = "feature"):
    async with sessions() as db:
        return await create_branch(
            project.id, BranchCreate(name=name, start_version_id=start), current_user=user, db=db
        )
