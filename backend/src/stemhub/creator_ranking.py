"""How the explore page ranks creators (#332). See docs/explore-creator-ranking.md.

Two rankings, over creators who have at least one public project:

- most viewed: views of their public projects in the last 30 days.
- trending: what happened around them in the last 7 days, recent things
  weighing more than older ones. Each view, new follower and version pushed
  on one of their public projects scores its kind's weight times the weight
  of its age:

      age        < 24 h   < 3 days   < 7 days
      weight     1        0.5        0.25

  so a view today is worth two views from two days ago. Versions stop
  adding up past MAX_VERSION_POINTS: pushing many versions doesn't make
  anyone trend on its own.

Views are counted once per viewer, project and day (project_views.py).
Ties are broken by followers, then by the other ranking, then by username,
so the order never changes between two identical requests.
"""
from __future__ import annotations

import enum
import uuid
from dataclasses import dataclass, field
from datetime import timedelta

MOST_VIEWED_WINDOW = timedelta(days=30)

# Age buckets of the trending score: (events younger than, weight).
TRENDING_BUCKETS: tuple[tuple[timedelta, float], ...] = (
    (timedelta(days=1), 1.0),
    (timedelta(days=3), 0.5),
    (timedelta(days=7), 0.25),
)
TRENDING_WINDOW = TRENDING_BUCKETS[-1][0]

VIEW_WEIGHT = 1.0
FOLLOW_WEIGHT = 5.0
VERSION_WEIGHT = 2.0
MAX_VERSION_POINTS = 10.0


class CreatorSort(str, enum.Enum):
    TRENDING = "trending"
    MOST_VIEWED = "most_viewed"


@dataclass(frozen=True)
class Recent:
    """How many events fell in each trending bucket: younger than a day,
    one to three days old, three to seven days old."""

    day: int = 0
    three_days: int = 0
    week: int = 0

    @property
    def total(self) -> int:
        return self.day + self.three_days + self.week

    @property
    def weighted(self) -> float:
        counts = (self.day, self.three_days, self.week)
        return sum(count * weight for count, (_, weight) in zip(counts, TRENDING_BUCKETS))


@dataclass(frozen=True)
class CreatorSignals:
    user_id: uuid.UUID
    username: str
    public_project_count: int = 0
    follower_count: int = 0
    views_30d: int = 0
    views: Recent = field(default_factory=Recent)
    new_followers: Recent = field(default_factory=Recent)
    versions: Recent = field(default_factory=Recent)


def trending_score(creator: CreatorSignals) -> float:
    return round(
        VIEW_WEIGHT * creator.views.weighted
        + FOLLOW_WEIGHT * creator.new_followers.weighted
        + min(VERSION_WEIGHT * creator.versions.weighted, MAX_VERSION_POINTS),
        2,
    )


def _sort_key(creator: CreatorSignals, sort: CreatorSort) -> tuple:
    trending = trending_score(creator)
    if sort is CreatorSort.MOST_VIEWED:
        primary: tuple = (-creator.views_30d, -creator.follower_count, -trending)
    else:
        primary = (-trending, -creator.follower_count, -creator.views_30d)
    return (*primary, creator.username.lower(), str(creator.user_id))


def rank_creators(creators: list[CreatorSignals], sort: CreatorSort) -> list[CreatorSignals]:
    """Every creator, best first. Creators with nothing to rank them on come
    last, by followers then username, so the list is never empty while
    someone has a public project."""
    return sorted(creators, key=lambda creator: _sort_key(creator, sort))
