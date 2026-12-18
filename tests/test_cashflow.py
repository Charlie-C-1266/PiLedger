"""Tests for the What if cash-flow baseline.

`services/cashflow.compute_baseline` is driven with a fixed ``today`` and
transactions inserted straight into the database, so month boundaries are
exact. `GET /api/cashflow/baseline` is then checked end to end through the
real transactions and transfers API.
"""

from datetime import date, datetime, timezone

from db import db
from services.cashflow import compute_baseline, full_months_before

TODAY = date(2026, 12, 18)  # window for 3 months: 2026-09, 2026-10, 2026-11


def _uid(client) -> int:
    return client.get("/api/auth/me").json()["id"]


def _account(
    client, type_: str = "current", currency: str = "GBP", name: str = "Main"
) -> int:
    return client.post(
        "/api/accounts", json={"name": name, "type": type_, "currency": currency}
    ).json()["id"]


def _txn(
    uid: int,
    aid: int,
    cents: int,
    when: str,
    *,
    transfer_id: str | None = None,
    adjustment: int = 0,
) -> None:
    with db() as conn:
        conn.execute(
            "INSERT INTO transactions(user_id, account_id, amount_cents, occurred_at,"
            " merchant, transfer_id, adjustment) VALUES(?,?,?,?,?,?,?)",
            (uid, aid, cents, when, "Test", transfer_id, adjustment),
        )
        conn.commit()


def _baseline(uid: int, months: int = 3, today: date = TODAY):
    with db() as conn:
        return compute_baseline(conn, uid, today, months)


def _start_history(uid: int, aid: int) -> None:
    """A transaction in August 2026, so September onwards are full months."""
    _txn(uid, aid, -1, "2026-08-10T12:00:00Z")


# ── Month window ──────────────────────────────────────────────────────────────


def test_full_months_before_crosses_the_year():
    assert full_months_before(date(2027, 2, 1), 3) == ["2026-11", "2026-12", "2027-01"]
    assert full_months_before(date(2026, 1, 31), 1) == ["2025-12"]
    assert full_months_before(date(2026, 12, 18), 12)[0] == "2025-12"


# ── Service ───────────────────────────────────────────────────────────────────


def test_empty_user_has_no_months(alice):
    b = _baseline(_uid(alice))
    assert (
        b.months_used,
        b.avg_income_cents,
        b.avg_spend_cents,
        b.avg_surplus_cents,
    ) == (
        0,
        0,
        0,
        0,
    )
    assert b.months == []
    assert b.base_currency == "GBP"


def test_averages_income_spend_and_surplus(alice):
    uid, aid = _uid(alice), _account(alice)
    _start_history(uid, aid)
    for month, pay, spend in (
        ("09", 250000, 180000),
        ("10", 250000, 210000),
        ("11", 260000, 150000),
    ):
        _txn(uid, aid, pay, f"2026-{month}-25T09:00:00Z")
        _txn(uid, aid, -spend, f"2026-{month}-12T09:00:00Z")

    b = _baseline(uid)
    assert b.months_used == 3
    assert [(m.month, m.income_cents, m.spend_cents) for m in b.months] == [
        ("2026-09", 250000, 180000),
        ("2026-10", 250000, 210000),
        ("2026-11", 260000, 150000),
    ]
    assert b.avg_income_cents == 253333
    assert b.avg_spend_cents == 180000
    assert b.avg_surplus_cents == 73333


def test_surplus_can_be_negative(alice):
    uid, aid = _uid(alice), _account(alice)
    _start_history(uid, aid)
    _txn(uid, aid, 100000, "2026-11-01T00:00:00Z")
    _txn(uid, aid, -160000, "2026-11-30T23:59:59Z")
    b = _baseline(uid, months=1)
    assert b.avg_surplus_cents == -60000


def test_current_month_and_older_months_are_left_out(alice):
    uid, aid = _uid(alice), _account(alice)
    _txn(uid, aid, -5000, "2025-01-15T00:00:00Z")  # history starts long ago
    _txn(uid, aid, 99999, "2026-08-31T23:59:59Z")  # just before the window
    _txn(uid, aid, 1000, "2026-09-01T00:00:00Z")  # first instant of the window
    _txn(uid, aid, 2000, "2026-11-30T23:59:59Z")  # last instant of the window
    _txn(uid, aid, 88888, "2026-12-01T00:00:00Z")  # current month
    b = _baseline(uid)
    assert [m.income_cents for m in b.months] == [1000, 0, 2000]


def test_a_month_with_no_transactions_counts_as_zero(alice):
    uid, aid = _uid(alice), _account(alice)
    _start_history(uid, aid)
    _txn(uid, aid, 30000, "2026-09-05T00:00:00Z")
    b = _baseline(uid)
    assert b.months_used == 3
    assert b.avg_income_cents == 10000


def test_shorter_history_uses_fewer_months(alice):
    uid, aid = _uid(alice), _account(alice)
    # First transaction in October: October is part-recorded, so only November counts.
    _txn(uid, aid, 40000, "2026-10-20T00:00:00Z")
    _txn(uid, aid, 50000, "2026-11-20T00:00:00Z")
    b = _baseline(uid, months=6)
    assert b.months_used == 1
    assert [m.month for m in b.months] == ["2026-11"]
    assert b.avg_income_cents == 50000


def test_history_starting_this_month_has_no_full_month(alice):
    uid, aid = _uid(alice), _account(alice)
    _txn(uid, aid, 40000, "2026-12-02T00:00:00Z")
    assert _baseline(uid).months_used == 0


def test_both_legs_of_a_transfer_are_left_out(alice):
    uid = _uid(alice)
    current, savings = _account(alice), _account(alice, "savings", name="Saver")
    _start_history(uid, current)
    _txn(uid, current, -50000, "2026-11-01T00:00:00Z", transfer_id="t1")
    _txn(uid, savings, 50000, "2026-11-01T00:00:00Z", transfer_id="t1")
    _txn(uid, current, -2000, "2026-11-02T00:00:00Z")
    b = _baseline(uid, months=1)
    assert (b.months[0].income_cents, b.months[0].spend_cents) == (0, 2000)


def test_balance_adjustments_are_left_out(alice):
    uid, aid = _uid(alice), _account(alice)
    _start_history(uid, aid)
    _txn(uid, aid, 75000, "2026-11-03T00:00:00Z", adjustment=1)
    _txn(uid, aid, -12500, "2026-11-04T00:00:00Z", adjustment=1)
    b = _baseline(uid, months=1)
    assert (b.months[0].income_cents, b.months[0].spend_cents) == (0, 0)


def test_only_open_current_savings_and_credit_accounts_count(alice):
    uid = _uid(alice)
    counted = {t: _account(alice, t, name=t) for t in ("current", "savings", "credit")}
    loan, invest = (
        _account(alice, "loan", name="Loan"),
        _account(alice, "invest", name="ISA"),
    )
    closed = _account(alice, name="Old")
    with db() as conn:
        conn.execute("UPDATE accounts SET closed=1 WHERE id=?", (closed,))
        conn.commit()
    for aid in (*counted.values(), loan, invest, closed):
        _txn(uid, aid, -1, "2026-08-01T00:00:00Z")
        _txn(uid, aid, 1000, "2026-11-10T00:00:00Z")
    _txn(uid, counted["credit"], -4500, "2026-11-11T00:00:00Z")  # card spending
    b = _baseline(uid, months=1)
    assert (b.months[0].income_cents, b.months[0].spend_cents) == (3000, 4500)


def test_history_start_ignores_accounts_that_dont_count(alice):
    uid = _uid(alice)
    current, loan = _account(alice), _account(alice, "loan", name="Loan")
    _txn(uid, loan, -1, "2025-01-01T00:00:00Z")
    _txn(uid, current, 1000, "2026-11-10T00:00:00Z")
    # The loan's old row doesn't make November a full month of history.
    assert _baseline(uid).months_used == 0


def test_other_currencies_convert_to_base(alice):
    uid = _uid(alice)
    alice.put("/api/rates", json={"rates": [{"currency": "USD", "rate": 0.5}]})
    gbp, usd = _account(alice), _account(alice, currency="USD", name="Dollars")
    _start_history(uid, gbp)
    _txn(uid, usd, 10000, "2026-11-10T00:00:00Z")
    _txn(uid, gbp, 1000, "2026-11-10T00:00:00Z")
    b = _baseline(uid, months=1)
    assert b.months[0].income_cents == 6000
    assert b.missing_rates == []


def test_a_missing_rate_counts_one_to_one_and_is_listed(alice):
    uid = _uid(alice)
    eur = _account(alice, currency="EUR", name="Euros")
    _start_history(uid, eur)
    _txn(uid, eur, 10000, "2026-11-10T00:00:00Z")
    b = _baseline(uid, months=1)
    assert b.months[0].income_cents == 10000
    assert b.missing_rates == ["EUR"]


def test_other_users_data_is_ignored(alice, bob):
    a_uid, b_uid = _uid(alice), _uid(bob)
    b_acc = _account(bob)
    _start_history(b_uid, b_acc)
    _txn(b_uid, b_acc, 99900, "2026-11-10T00:00:00Z")
    assert _baseline(a_uid).months_used == 0


# ── API ───────────────────────────────────────────────────────────────────────


def _months_ago(n: int, day: int = 10) -> str:
    """An occurred_at on ``day`` of the month ``n`` months before the current one."""
    today = datetime.now(timezone.utc).date()
    index = today.year * 12 + today.month - 1 - n
    return f"{index // 12:04d}-{index % 12 + 1:02d}-{day:02d}T12:00:00Z"


def test_baseline_requires_auth(client):
    assert client.get("/api/cashflow/baseline").status_code == 401


def test_months_must_be_between_1_and_12(alice):
    assert alice.get("/api/cashflow/baseline?months=0").status_code == 400
    assert alice.get("/api/cashflow/baseline?months=13").status_code == 400
    assert alice.get("/api/cashflow/baseline?months=12").status_code == 200


def test_empty_baseline_over_http(alice):
    body = alice.get("/api/cashflow/baseline").json()
    assert body == {
        "months_used": 0,
        "avg_income": 0.0,
        "avg_spend": 0.0,
        "avg_surplus": 0.0,
        "months": [],
        "base_currency": "GBP",
        "missing_rates": [],
    }


def test_baseline_over_http_in_pounds_without_transfers(alice):
    current, savings = _account(alice), _account(alice, "savings", name="Saver")

    def add(amount: float, months_ago: int) -> None:
        alice.post(
            "/api/transactions",
            json={
                "account_id": current,
                "amount": amount,
                "merchant": "Test",
                "occurred_at": _months_ago(months_ago),
            },
        )

    add(-1, 4)  # history starts four months ago
    for months_ago in (1, 2, 3):
        add(2500, months_ago)
        add(-1800.5, months_ago)
    alice.post(
        "/api/transfers",
        json={
            "from_account_id": current,
            "to_account_id": savings,
            "amount": 500,
            "occurred_at": _months_ago(1),
        },
    )

    body = alice.get("/api/cashflow/baseline").json()
    assert body["months_used"] == 3
    assert body["avg_income"] == 2500.0
    assert body["avg_spend"] == 1800.5
    assert body["avg_surplus"] == 699.5
    assert [m["month"] for m in body["months"]] == [
        _months_ago(n)[:7] for n in (3, 2, 1)
    ]
    assert body["months"][-1] == {
        "month": _months_ago(1)[:7],
        "income": 2500.0,
        "spend": 1800.5,
    }


# ── Page path ─────────────────────────────────────────────────────────────────


def test_what_if_page_path_serves_the_app(alice, client):
    """A refresh or deep link to /what-if loads the app; anonymous visitors go to /login."""
    # 200 when the React build exists, 503 when dist/ is missing (CI).
    assert alice.get("/what-if", follow_redirects=False).status_code in (200, 503)
    anon = client.get("/what-if", follow_redirects=False)
    assert anon.status_code == 302
    assert "/login" in anon.headers["location"]
