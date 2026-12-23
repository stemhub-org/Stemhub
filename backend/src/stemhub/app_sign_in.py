"""Signs the desktop app in from the browser (RFC 8252 and PKCE).

The app keeps a random verifier and opens the website with its SHA-256, the
challenge. Once the user is signed in there, the website gets a code made for
that challenge and gives it to the app through a stemhub:// link. Another app
that catches the link, or a link sent by someone else, gets nowhere: the code
is worth nothing without the verifier, which never leaves the app.

The code is signed rather than stored. It lives two minutes, and the app
forgets the verifier once it is signed in. It ends with the browser's session:
signing out or changing the password there ends it too.
"""
import base64
import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from .auth import get_current_user, start_session
from .database import get_db
from .models import User, UserSession
from .rate_limit import enforce_rate_limit
from .schemas import AppCodeRequest, AppCodeResponse, AppTokenRequest, Token
from .security import ALGORITHM, SECRET_KEY

router = APIRouter(prefix="/auth/app", tags=["auth"])

# What the code is for: an access token has no audience, so neither can pass for the other.
AUDIENCE = "app-sign-in"
CODE_LIFETIME = timedelta(minutes=2)
EXCHANGE_LIMIT = 60
EXCHANGE_WINDOW = timedelta(hours=1)


@router.post("/code", response_model=AppCodeResponse)
async def create_code(app: AppCodeRequest, request: Request, current_user: User = Depends(get_current_user)):
    """A code for the app that made this challenge, to sign it in as the current user."""
    claims = {
        "aud": AUDIENCE,
        "sub": str(current_user.id),
        "sid": str(request.state.session_id),
        "challenge": app.challenge,
        "exp": datetime.now(timezone.utc) + CODE_LIFETIME,
    }
    return AppCodeResponse(code=jwt.encode(claims, SECRET_KEY, algorithm=ALGORITHM))


@router.post("/token", response_model=Token)
async def exchange_code(exchange: AppTokenRequest, request: Request, db: AsyncSession = Depends(get_db)):
    """The app's own session, of 30 days: saves are sent by themselves for as long as it lasts."""
    if request.client:
        await enforce_rate_limit(
            db,
            action="app_sign_in",
            key=request.client.host,
            limit=EXCHANGE_LIMIT,
            window=EXCHANGE_WINDOW,
            message="Too many sign-ins from your network.",
        )
    claims = _claims(exchange)
    user = await _signed_in_user(db, claims) if claims else None
    if user is None:
        raise HTTPException(status_code=400, detail="This sign-in has expired. Try again from the app.")
    return Token(access_token=await start_session(db, user, remember=True), token_type="bearer")


async def _signed_in_user(db: AsyncSession, claims: dict) -> User | None:
    """Whom the code signs in, if the browser that got it is still signed in."""
    found = await db.execute(
        select(User)
        .join(UserSession, UserSession.user_id == User.id)
        .where(
            User.id == uuid.UUID(claims["sub"]),
            User.is_active == True,
            User.is_deleted == False,
            UserSession.id == uuid.UUID(claims["sid"]),
            UserSession.revoked_at.is_(None),
            UserSession.expires_at > datetime.now(timezone.utc),
        )
    )
    return found.scalars().first()


def _claims(exchange: AppTokenRequest) -> dict | None:
    """What the code says, if it was made for this verifier."""
    try:
        claims = jwt.decode(exchange.code, SECRET_KEY, algorithms=[ALGORITHM], audience=AUDIENCE)
    except jwt.PyJWTError:
        return None
    digest = hashlib.sha256(exchange.verifier.encode()).digest()
    challenge = base64.urlsafe_b64encode(digest).decode().rstrip("=")
    return claims if secrets.compare_digest(challenge, claims["challenge"]) else None
