"""
End-to-end coverage for the What if screen.

Seeds three months of transactions and a complete Budget through the API,
then drives the real UI through each way of paying: pay now (what it would
leave in the account), save up (Save as goal opens the goal form filled in)
and pay monthly (the headline, the Budget before and after, then Apply to
Budget changing the real Budget in one call). Every step also checks that no
verdict wording appears: the screen shows numbers, never a judgement.
"""

from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone

from playwright.sync_api import Page, expect

# The phrases the screen must never use (the same list as copyGuard.test.ts).
VERDICTS = re.compile(
    r"can afford|can't afford|cannot afford|affordable|comfortable|tight|you should",
    re.IGNORECASE,
)


def _post(page: Page, url: str, data: dict) -> dict:
    res = page.request.post(url, data=data)
    assert res.ok, res.text()
    return res.json()


def _month_start(months_back: int) -> datetime:
    """Midday on the 10th, `months_back` calendar months before this one."""
    now = datetime.now(timezone.utc)
    year, month = now.year, now.month - months_back
    while month < 1:
        month += 12
        year -= 1
    return datetime(year, month, 10, 12, tzinfo=timezone.utc)


def _seed(page: Page) -> None:
    """A current account with £2,000, three full months of history (£2,500 in,
    £2,000 out each month), and a complete Budget: income £2,500, Groceries
    £150 (flexible) and Rent £2,350."""
    account = _post(
        page,
        "/api/accounts",
        {"name": "Checking", "type": "current", "currency": "GBP"},
    )["id"]
    # One more month back than the baseline reads, so the first recorded
    # month (which the baseline skips as part-recorded) is outside the window.
    for back in (4, 3, 2, 1):
        when = _month_start(back)
        for amount, merchant, category in (
            (2500, "Employer", "Salary"),
            (-2000, "Landlord", "Bills"),
        ):
            _post(
                page,
                "/api/transactions",
                {
                    "account_id": account,
                    "amount": amount,
                    "merchant": merchant,
                    "category": category,
                    "occurred_at": (
                        when + timedelta(hours=1 if amount < 0 else 0)
                    ).strftime("%Y-%m-%dT%H:%M:%SZ"),
                },
            )
    # Bring the balance to £2,000 for the pay-now figures.
    balance = page.request.get("/api/accounts").json()[0]["current_balance"]
    _post(
        page,
        "/api/transactions",
        {
            "account_id": account,
            "amount": round(2000 - balance, 2),
            "merchant": "Opening",
            "category": "Other",
        },
    )

    _post(page, "/api/budget/income", {"label": "Salary", "amount": 2500})
    everyday = _post(
        page, "/api/budget/groups", {"name": "Everyday", "flexible": True}
    )["id"]
    home = _post(page, "/api/budget/groups", {"name": "Home"})["id"]
    _post(
        page,
        "/api/budget/envelopes",
        {
            "group_id": everyday,
            "label": "Groceries",
            "category": "Groceries",
            "budgeted": 150,
        },
    )
    _post(
        page,
        "/api/budget/envelopes",
        {"group_id": home, "label": "Rent", "category": "Bills", "budgeted": 2350},
    )


def _no_verdicts(page: Page) -> None:
    text = page.locator("main").inner_text()
    assert not VERDICTS.search(text), VERDICTS.search(text)


def test_what_if_each_way_of_paying(signed_in_page):
    page = signed_in_page
    _seed(page)
    page.goto("/what-if")

    expect(page.get_by_role("heading", name="Your last 3 months")).to_be_visible()
    page.get_by_label("What is it?").fill("Bike")
    page.get_by_label("Price").fill("1200")

    # Pay now: what it would leave in the account.
    page.get_by_label("From").select_option(label="Checking")
    expect(page.get_by_text("This would leave £800.00 in Checking.")).to_be_visible()
    _no_verdicts(page)

    # Save up over 12 months: £100 a month, and Save as goal opens the goal
    # form with the price and the monthly amount filled in.
    page.get_by_role("radio", name="Save up").click()
    page.get_by_role("button", name="Save as goal").click()
    dialog = page.get_by_role("dialog")
    expect(dialog.get_by_placeholder("Goal name")).to_have_value("Bike")
    expect(dialog.get_by_placeholder("Target amount (e.g. 5000)")).to_have_value("1200")
    expect(dialog.get_by_placeholder("Monthly contribution (optional)")).to_have_value(
        "100"
    )
    dialog.get_by_role("button", name="Cancel").click()
    _no_verdicts(page)

    # Pay monthly over 12 months at 0%, £30 a month from Groceries and the
    # rest from Left to budget.
    page.get_by_role("radio", name="Pay monthly").click()
    page.get_by_label("Term (months)").fill("12")
    page.get_by_role("button", name="+ Add a source").click()
    page.get_by_label("Source 1", exact=True).select_option(label="Groceries")
    page.get_by_label("Amount a month from source 1").fill("30")
    page.get_by_role("button", name="+ Add a source").click()
    page.get_by_label("Source 2", exact=True).select_option(label="Left to budget")
    page.get_by_label("Amount a month from source 2").fill("70")

    result = page.locator("section[aria-labelledby=whatif-result]")
    expect(result).to_contain_text("Groceries would go from £150.00 to £120.00 a month")
    expect(result).to_contain_text(
        "Left to budget would go from £0.00 to −£70.00 a month"
    )
    budget = page.locator("section[aria-labelledby=whatif-budget]")
    expect(budget.get_by_text("Left to budget", exact=True)).to_be_visible()
    expect(budget).to_contain_text("£0.00")
    expect(budget).to_contain_text("−£70.00")
    _no_verdicts(page)

    # Apply to Budget: confirm, pick a category, and the real Budget changes.
    page.get_by_role("button", name="Apply to Budget").click()
    dialog = page.get_by_role("dialog", name="Apply to Budget")
    expect(dialog).to_contain_text("Change Groceries from £150.00 to £120.00 a month")
    dialog.get_by_label("Category it tracks").select_option("Transport")
    dialog.get_by_role("button", name="Apply to Budget").click()
    expect(
        page.get_by_role("status").filter(has_text="Added Bike to your Budget.")
    ).to_be_visible()

    envelopes = {
        e["label"]: e["budgeted"]
        for g in page.request.get("/api/budget").json()["groups"]
        for e in g["envelopes"]
    }
    assert envelopes == {"Groceries": 120.0, "Rent": 2350.0, "Bike": 100.0}
    _no_verdicts(page)
