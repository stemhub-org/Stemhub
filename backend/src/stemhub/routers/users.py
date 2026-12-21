"""Public producer profiles and following (issue #352).

Every route needs a signed-in user (bearer token or session cookie), like the
reading of public projects. A deleted or inactive account answers 404, as if
it didn't exist. The queries live in stemhub.follows.
"""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from .. import follows
from ..auth import get_current_user
from ..database import get_db
from ..models import User
from ..schemas import ExploreProjectResponse, FollowUserResponse, OwnerSummary, PublicProfileResponse

router = APIRouter(prefix="/users", tags=["users"])

Limit = Query(20, ge=1, le=100)
Offset = Query(0, ge=0)


async def _visible_user_or_404(db: AsyncSession, username: str) -> User:
    user = await follows.find_visible_user(db, username)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return user


@router.get("/{username}", response_model=PublicProfileResponse)
async def get_public_profile(
    username: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user = await _visible_user_or_404(db, username)
    counts = await follows.load_profile_counts(db, user.id, datetime.now(timezone.utc))
    return PublicProfileResponse(
        id=user.id,
        username=user.username,
        avatar_url=user.avatar_url,
        bio=user.bio,
        location=user.location,
        website=user.website,
        genres=user.genres,
        created_at=user.created_at,
        follower_count=counts.follower_count,
        following_count=counts.following_count,
        public_project_count=counts.public_project_count,
        new_followers_24h=counts.new_followers_24h,
        is_following=await follows.is_following(db, current_user.id, user.id),
    )


@router.get("/{username}/projects", response_model=list[ExploreProjectResponse])
async def list_public_projects(
    username: str,
    limit: int = Limit,
    offset: int = Offset,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """The producer's public projects, newest first, as on the explore page."""
    user = await _visible_user_or_404(db, username)
    rows = await follows.load_page(db, follows.public_projects_query(user.id), limit, offset)
    owner = OwnerSummary(id=user.id, username=user.username)
    return [
        ExploreProjectResponse(
            id=project.id,
            name=project.name,
            description=project.description,
            category=project.category,
            tags=project.tags,
            like_count=project.like_count,
            tempo_bpm=None,
            key=None,
            created_at=project.created_at,
            owner=owner,
        )
        for (project,) in rows
    ]


def _follow_list(rows) -> list[FollowUserResponse]:
    return [
        FollowUserResponse(id=user.id, username=user.username, avatar_url=user.avatar_url, followed_at=followed_at)
        for user, followed_at in rows
    ]


@router.get("/{username}/followers", response_model=list[FollowUserResponse])
async def list_followers(
    username: str,
    limit: int = Limit,
    offset: int = Offset,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Who follows this producer, most recent follow first."""
    user = await _visible_user_or_404(db, username)
    return _follow_list(await follows.load_page(db, follows.followers_query(user.id), limit, offset))


@router.get("/{username}/following", response_model=list[FollowUserResponse])
async def list_following(
    username: str,
    limit: int = Limit,
    offset: int = Offset,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Who this producer follows, most recent follow first."""
    user = await _visible_user_or_404(db, username)
    return _follow_list(await follows.load_page(db, follows.following_query(user.id), limit, offset))


# PUT and DELETE, not POST: both set a state (following or not), so sending
# one twice, as a client retrying on a bad network does, changes nothing.
@router.put("/{username}/follow", status_code=status.HTTP_204_NO_CONTENT)
async def follow_user(
    username: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user = await _visible_user_or_404(db, username)
    if user.id == current_user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You can't follow yourself.")
    await db.execute(follows.follow_statement(current_user.id, user.id))
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/{username}/follow", status_code=status.HTTP_204_NO_CONTENT)
async def unfollow_user(
    username: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user = await _visible_user_or_404(db, username)
    await db.execute(follows.unfollow_statement(current_user.id, user.id))
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
