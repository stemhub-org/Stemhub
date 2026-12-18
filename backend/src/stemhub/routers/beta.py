"""The beta pre-registration list: producers ask to test StemHub before it
opens, and the team picks its beta testers among them."""
from datetime import timedelta

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from ..database import get_db
from ..models import BetaSignup
from ..rate_limit import enforce_rate_limit
from ..schemas import BetaSignupCreate, BetaSignupResponse

router = APIRouter(prefix="/beta-signups", tags=["beta"])

BETA_SIGNUP_LIMIT = 5
BETA_SIGNUP_WINDOW = timedelta(hours=1)


@router.post("", response_model=BetaSignupResponse, status_code=status.HTTP_201_CREATED)
async def join_beta(signup: BetaSignupCreate, request: Request, db: AsyncSession = Depends(get_db)):
    # Every attempt counts, so a script can neither fill the list nor probe
    # which emails are on it.
    if request.client:
        await enforce_rate_limit(
            db,
            action="beta_signup",
            key=request.client.host,
            limit=BETA_SIGNUP_LIMIT,
            window=BETA_SIGNUP_WINDOW,
            message="Too many pre-registrations from your network.",
        )
    # Signing up twice keeps the first answers and gets the same reply, so
    # the response never tells whether an email was already on the list.
    await db.execute(
        insert(BetaSignup)
        .values(email=signup.email, daw=signup.daw, level=signup.level, message=signup.message)
        .on_conflict_do_nothing()
    )
    await db.commit()
    return BetaSignupResponse()
