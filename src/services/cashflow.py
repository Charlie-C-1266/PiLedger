"""Cash-flow baseline: the user's average monthly income, spending and surplus
over the last few full calendar months, for the What if screen.

What counts:

- **Accounts:** open current, savings and credit accounts. Loan and investment
  accounts, and closed accounts, are left out.
- **Transactions:** everything on those accounts except transfers between the
  user's own accounts (both legs, linked by ``transfer_id``) and Balance
  adjustments, which correct a balance rather than earn or spend money.
  Positive amounts are income, negative ones spending.
- **Months:** full calendar months (UTC, like the Budget screen) before the
  current one. The month of the user's first transaction on those accounts is
  usually only partly recorded, so it is left out too, and a month only counts
  once the history covers all of it. ``months_used`` says how many did.

Amounts are converted to the user's base currency at today's rates via
``services.currency``; a currency with no rate counts 1:1 and is listed in
``missing_rates``, as on the Budget and Overview screens.

Bank-CSV imports of a transfer between two of the user's own accounts usually
carry no ``transfer_id``, so they count as income on one account and spending
on the other. The surplus still nets out; average income and spending read
high. The screen explains this rather than guessing which rows are transfers.
"""

from dataclasses import dataclass
from datetime import date
import sqlite3

from constants import DEFAULT_CURRENCY
from services.currency import convert_to_base, load_rates, user_base_currency

#: Account types whose transactions count towards the baseline.
BASELINE_ACCOUNT_TYPES = ("current", "savings", "credit")

#: The most full months a baseline can average over.
MAX_MONTHS = 12


@dataclass(frozen=True)
class MonthFlow:
    """One full month's income and spending, in base-currency cents (spending positive)."""

    month: str  # "YYYY-MM"
    income_cents: int
    spend_cents: int


@dataclass(frozen=True)
class Baseline:
    """Averages over ``months_used`` full months, in base-currency cents. All 0
    when no full month of history exists yet."""

    months_used: int
    avg_income_cents: int
    avg_spend_cents: int
    avg_surplus_cents: int
    months: list[MonthFlow]
    base_currency: str
    missing_rates: list[str]


def _shift_month(year: int, month: int, delta: int) -> tuple[int, int]:
    """The (year, month) ``delta`` months after (year, month); negative goes back."""
    index = year * 12 + (month - 1) + delta
    return index // 12, index % 12 + 1


def full_months_before(today: date, count: int) -> list[str]:
    """The ``count`` full calendar months before ``today``'s month, oldest first, as "YYYY-MM"."""
    keys = []
    for back in range(count, 0, -1):
        year, month = _shift_month(today.year, today.month, -back)
        keys.append(f"{year:04d}-{month:02d}")
    return keys


def compute_baseline(
    conn: sqlite3.Connection, uid: int, today: date, months: int
) -> Baseline:
    """Average monthly income, spending and surplus over the ``months`` full
    months before ``today`` (fewer when the history is shorter)."""
    base = user_base_currency(conn, uid)
    rates = load_rates(conn, uid)
    window = full_months_before(today, months)
    window_start = f"{window[0]}-01T00:00:00Z"
    window_end = f"{today.year:04d}-{today.month:02d}-01T00:00:00Z"
    type_marks = ",".join("?" for _ in BASELINE_ACCOUNT_TYPES)

    first = conn.execute(
        "SELECT MIN(t.occurred_at) FROM transactions t JOIN accounts a ON a.id = t.account_id"
        f" WHERE t.user_id=? AND a.closed = 0 AND a.type IN ({type_marks})",
        (uid, *BASELINE_ACCOUNT_TYPES),
    ).fetchone()[0]
    # The first month with transactions is usually part-recorded: count only
    # the months after it.
    counted = [key for key in window if first is not None and key > first[:7]]

    rows = conn.execute(
        "SELECT t.occurred_at, t.amount_cents, a.currency"
        " FROM transactions t JOIN accounts a ON a.id = t.account_id"
        f" WHERE t.user_id=? AND a.closed = 0 AND a.type IN ({type_marks})"
        " AND t.transfer_id IS NULL AND t.adjustment = 0"
        " AND t.occurred_at >= ? AND t.occurred_at < ?",
        (uid, *BASELINE_ACCOUNT_TYPES, window_start, window_end),
    ).fetchall()

    missing: set[str] = set()
    income: dict[str, float] = {key: 0.0 for key in counted}
    spend: dict[str, float] = {key: 0.0 for key in counted}
    for row in rows:
        key = row["occurred_at"][:7]
        if key not in income:
            continue
        currency = row["currency"] or DEFAULT_CURRENCY
        if currency != base and currency not in rates:
            missing.add(currency)
        amount = convert_to_base(row["amount_cents"], currency, base, rates)
        if amount > 0:
            income[key] += amount
        else:
            spend[key] -= amount

    flows = [
        MonthFlow(
            month=key, income_cents=round(income[key]), spend_cents=round(spend[key])
        )
        for key in counted
    ]
    used = len(flows)
    if used == 0:
        return Baseline(0, 0, 0, 0, [], base, sorted(missing))
    total_income = sum(f.income_cents for f in flows)
    total_spend = sum(f.spend_cents for f in flows)
    return Baseline(
        months_used=used,
        avg_income_cents=round(total_income / used),
        avg_spend_cents=round(total_spend / used),
        avg_surplus_cents=round((total_income - total_spend) / used),
        months=flows,
        base_currency=base,
        missing_rates=sorted(missing),
    )
