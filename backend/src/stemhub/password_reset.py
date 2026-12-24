"""Forgotten passwords: a link by email to choose a new one.

The link's token is signed rather than stored. It carries a fingerprint of the
account's current password and email, so it stops working as soon as either
changes: it works once, and using one link ends the others.
"""
import hashlib
import hmac
import logging
import uuid
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, status
from sqlalchemy import func, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from starlette.concurrency import run_in_threadpool

from .account_deletion import restorable
from .auth import FRONTEND_URL
from .database import get_db
from .login_throttle import record_login_attempt
from .mailer import can_send_email, send_email
from .models import User, UserSession
from .pwned_passwords import BREACHED_PASSWORD_MESSAGE, is_password_pwned
from .rate_limit import enforce_rate_limit
from .schemas import ForgotPasswordRequest, ResetPasswordRequest
from .security import ALGORITHM, SECRET_KEY, UNUSABLE_PASSWORD_HASH, get_password_hash

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/auth/password", tags=["auth"])

# An access token has no audience, so neither can pass for the other.
AUDIENCE = "password-reset"
LINK_LIFETIME = timedelta(minutes=30)
WINDOW = timedelta(hours=1)
LIMIT_PER_ADDRESS = 20
LIMIT_PER_EMAIL = 3
TOO_MANY_REQUESTS = "Too many password reset requests."

RESET_SUBJECT = "Your StemHub password / Votre mot de passe StemHub"
RESET_TEXT = """Hello,

Someone asked for a new password for your StemHub account. To choose it, open this link. It works once, for 30 minutes:
{link}

If it wasn't you, ignore this email: your password doesn't change.

---

Bonjour,

Quelqu'un a demandé un nouveau mot de passe pour votre compte StemHub. Pour le choisir, ouvrez ce lien. Il fonctionne une seule fois, pendant 30 minutes :
{link}

Si ce n'était pas vous, ignorez cet email : votre mot de passe ne change pas.
"""
GOOGLE_SUBJECT = "Signing in to StemHub / Se connecter à StemHub"
GOOGLE_TEXT = """Hello,

Someone asked for a new password for your StemHub account. It has none: you sign in with Google. On the sign-in page, choose "Continue with Google":
{link}

---

Bonjour,

Quelqu'un a demandé un nouveau mot de passe pour votre compte StemHub. Il n'en a pas : vous vous connectez avec Google. Sur la page de connexion, choisissez « Continue with Google » :
{link}
"""


@router.post("/forgot")
async def forgot_password(
    forgotten: ForgotPasswordRequest, request: Request, background: BackgroundTasks, db: AsyncSession = Depends(get_db)
):
    """Always the same answer, as soon as possible: it never says whether the email has an account."""
    if not can_send_email():
        logger.error("A password reset was asked for, but emails are not set up (EMAIL_FROM, and RESEND_API_KEY or SMTP_HOST)")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Passwords can't be reset by email yet."
        )
    await _limit(db, request)
    await enforce_rate_limit(
        db,
        action="forgot_password_email",
        key=forgotten.email,
        limit=LIMIT_PER_EMAIL,
        window=WINDOW,
        message=TOO_MANY_REQUESTS,
    )
    found = await db.execute(select(User).where(User.email == forgotten.email, restorable()))
    user = found.scalars().first()
    if user is not None and user.is_active:
        background.add_task(_send, user.id, user.email, *_email_for(user))
    return {"message": "If this email has an account, a link is on its way."}


@router.post("/reset")
async def reset_password(reset: ResetPasswordRequest, request: Request, db: AsyncSession = Depends(get_db)):
    await _limit(db, request)
    claims = _claims(reset.token)
    if claims is None:
        raise _link_ended()
    # Before the account is locked: it asks another service.
    if await is_password_pwned(reset.new_password):
        raise HTTPException(status_code=400, detail=BREACHED_PASSWORD_MESSAGE)
    password_hash = await run_in_threadpool(get_password_hash, reset.new_password)

    # Locked, so that a link used twice at once only works once.
    found = await db.execute(select(User).where(User.id == uuid.UUID(claims["sub"]), restorable()).with_for_update())
    user = found.scalars().first()
    if user is None or not user.is_active or not hmac.compare_digest(_fingerprint(user), claims["account"]):
        raise _link_ended()
    user.password_hash = password_hash
    # Whoever knew the old password loses access.
    await db.execute(
        update(UserSession)
        .where(UserSession.user_id == user.id, UserSession.revoked_at.is_(None))
        .values(revoked_at=func.now())
    )
    # The failed tries that led here no longer lock the account out (login_throttle.py).
    record_login_attempt(db, user.email, request.client.host if request.client else None, succeeded=True)
    await db.commit()
    return {"message": "Your password has been changed."}


async def _limit(db: AsyncSession, request: Request) -> None:
    if request.client:
        await enforce_rate_limit(
            db,
            action="password_reset",
            key=request.client.host,
            limit=LIMIT_PER_ADDRESS,
            window=WINDOW,
            message=TOO_MANY_REQUESTS,
        )


def _email_for(user: User) -> tuple[str, str]:
    if user.password_hash == UNUSABLE_PASSWORD_HASH:
        return GOOGLE_SUBJECT, GOOGLE_TEXT.format(link=f"{FRONTEND_URL}/login")
    claims = {
        "aud": AUDIENCE,
        "sub": str(user.id),
        "account": _fingerprint(user),
        "exp": datetime.now(timezone.utc) + LINK_LIFETIME,
    }
    token = jwt.encode(claims, SECRET_KEY, algorithm=ALGORITHM)
    # After the #, which browsers send to no server.
    return RESET_SUBJECT, RESET_TEXT.format(link=f"{FRONTEND_URL}/reset-password#token={token}")


def _send(user_id: uuid.UUID, to: str, subject: str, text: str) -> None:
    try:
        send_email(to, subject, text)
    except Exception:
        # The answer already went out, and must not depend on it.
        logger.exception("Could not send the password email of account %s", user_id)


def _claims(token: str) -> dict | None:
    try:
        return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM], audience=AUDIENCE)
    except jwt.PyJWTError:
        return None


def _fingerprint(user: User) -> str:
    return hmac.new(SECRET_KEY.encode(), f"{user.password_hash}\n{user.email}".encode(), hashlib.sha256).hexdigest()


def _link_ended() -> HTTPException:
    return HTTPException(status_code=400, detail="This link no longer works. Ask for a new one.")
