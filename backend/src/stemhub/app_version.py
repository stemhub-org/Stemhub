"""Refuses the desktop app's versions that are too old to talk to this backend.

The app sends its version with every request. STEMHUB_MIN_APP_VERSION is the
oldest one still accepted; raise it only when an older app would lose or damage
someone's work. The website and the StemHub plugin don't send the header and are
never refused.
"""
import os
import re

from starlette.datastructures import Headers
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

APP_VERSION_HEADER = "X-StemHub-App-Version"
MINIMUM_VERSION_VARIABLE = "STEMHUB_MIN_APP_VERSION"

# A pre-release counts as the version it prepares: 1.2.0-beta.3 is 1.2.0.
_VERSION = re.compile(r"(\d{1,6})\.(\d{1,6})\.(\d{1,6})(?:[-+][0-9A-Za-z.+-]*)?", re.ASCII)


def parse_version(value: str) -> tuple[int, ...] | None:
    match = _VERSION.fullmatch(value.strip())
    return tuple(int(part) for part in match.groups()) if match else None


def minimum_app_version() -> str | None:
    """The configured version, checked at startup: a typo must not go unnoticed
    until an app that should have been refused saves something."""
    value = os.getenv(MINIMUM_VERSION_VARIABLE, "").strip()
    if not value:
        return None
    if parse_version(value) is None:
        raise RuntimeError(f"{MINIMUM_VERSION_VARIABLE} must look like 1.2.0, not {value!r}")
    return value


class MinimumAppVersionMiddleware:
    """Answers 426 to a desktop app older than ``minimum``."""

    def __init__(self, app: ASGIApp, minimum: str | None) -> None:
        self.app = app
        self.minimum = minimum
        self._oldest = parse_version(minimum) if minimum else None

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http" and self._is_too_old(Headers(scope=scope).get(APP_VERSION_HEADER)):
            response = JSONResponse(
                {"detail": {"error": "app_update_required", "minimum_version": self.minimum}}, status_code=426
            )
            await response(scope, receive, send)
            return
        await self.app(scope, receive, send)

    def _is_too_old(self, sent: str | None) -> bool:
        if self._oldest is None or sent is None:
            return False
        version = parse_version(sent)
        return version is None or version < self._oldest
