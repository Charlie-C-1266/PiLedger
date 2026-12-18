"""Cash-flow baseline for the What if screen.

`GET /api/cashflow/baseline` returns the user's average monthly income,
spending and surplus over the last few full calendar months. The rules for
what counts live in ``services/cashflow``.
"""

from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, Query

from auth import require_auth
from db import db, from_cents
from schemas import CashflowBaselineOut, CashflowMonthOut
from services.cashflow import MAX_MONTHS, compute_baseline

router = APIRouter(tags=["cashflow"])


def _pounds(cents: int) -> float:
    return from_cents(cents) or 0.0


@router.get("/api/cashflow/baseline", response_model=CashflowBaselineOut)
def get_cashflow_baseline(
    months: Annotated[int, Query(ge=1, le=MAX_MONTHS)] = 3,
    uid: int = Depends(require_auth),
) -> CashflowBaselineOut:
    """Average monthly income, spending and surplus over the ``months`` full
    calendar months before the current one (default 3, at most 12), in the
    user's base currency. ``months_used`` is how many full months the history
    actually covers; it is 0 for a user with no full month of history yet."""
    today = datetime.now(timezone.utc).date()
    with db() as conn:
        baseline = compute_baseline(conn, uid, today, months)
    return CashflowBaselineOut(
        months_used=baseline.months_used,
        avg_income=_pounds(baseline.avg_income_cents),
        avg_spend=_pounds(baseline.avg_spend_cents),
        avg_surplus=_pounds(baseline.avg_surplus_cents),
        months=[
            CashflowMonthOut(
                month=m.month,
                income=_pounds(m.income_cents),
                spend=_pounds(m.spend_cents),
            )
            for m in baseline.months
        ],
        base_currency=baseline.base_currency,
        missing_rates=baseline.missing_rates,
    )
