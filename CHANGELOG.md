# Changelog

All notable changes to PiLedger are documented here.  
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
Entries are concise and user-facing; commit history and the originating PR hold the file-level detail.
Releases before the current cycle live in [CHANGELOG-ARCHIVE.md](CHANGELOG-ARCHIVE.md).

---

## [Unreleased]

### Added

- Groundwork for the upcoming What if screen: the purchase calculator and UK take-home pay engine from caniaffordthat now live in PiLedger (not visible in the app yet).
- New `GET /api/cashflow/baseline` endpoint: your average monthly income, spending and surplus over the last few full months, leaving out transfers between your own accounts and balance adjustments. It will feed the upcoming What if screen.
- A What if screen in the navigation, after Budget. For now it shows your average monthly surplus over your last full months; describing a purchase comes in the next updates.
- On What if, describe a purchase: its price, how you'd pay (now, by saving up, or monthly on finance) and, for a monthly cost, which Budget envelopes, Left to budget or savings account it would come from. The results arrive in the next update.
- What if now shows the result: the monthly cost (per week, month or year), how long a save-up plan takes and what a finance plan repays in total, plus your average income, spending and surplus over 3 or 6 months and that surplus after the purchase.
- What if shows your Budget before and after: Left to budget and each envelope you take the monthly cost from.
- What if's result now leads with each source before and after ("Groceries would go from £150 to £120 a month", how long a savings account would last) or, for pay now, what it would leave in the account, with the sum shown. The Budget card adds the allocation bar with the purchase hatched in, Left to budget and Safe to spend before and after, and a link to Budget; the baseline card lists each month's income and spending.
- For pay now, What if shows the paying account's projection with the purchase taken today: balances at 1, 3, 6 and 12 months before and after, the lowest point (lowest in the next 30 days in the result too), and the day it would go below your own Warn me below level. Paying by credit card now shows what you'd owe going up.
- What if has a salary panel: how much more take-home, and roughly how much more gross salary, would cover a monthly cost without changing your Budget, allowing for a student loan and pension, with its assumptions and GOV.UK sources alongside.
- What if can now be used: Apply to Budget adds the purchase as an envelope and reduces the envelopes you chose, all at once after showing exactly what will change; Save as goal and Add as scheduled payment open those forms filled in. Nothing is saved unless you click one.

### Changed

- Segmented controls (such as the period and payment-mode toggles) now move and select with the arrow keys, Home and End, and take a single Tab stop.
- The app loads faster: each screen's code now downloads when it's first needed (the rest are fetched in the background), and the charting library only loads on screens that draw charts.
- `start.sh` now runs from the `.venv/` that `uv sync` creates, falling back to a pip-made `venv/`, so a second virtualenv is no longer needed.

### Fixed

- Dependencies updated to versions that fix published security advisories, including React Router in the web app; FastAPI, Uvicorn and Starlette move to their current releases.
- The Overview distribution and Budget allocation donuts now draw a full ring with each slice sized to its share; previously the top-right quarter was missing and the first slice shrank.
- Deleting the Balance adjustment from a backdated balance update no longer changes the account's current balance; it removes that day's entry instead.
- The net-worth trend starts from each account's latest balance before the range; entering an older balance afterwards used to make the line start from that older figure.
- A closed account no longer accepts balance updates, which used to add a Balance adjustment to it; closing an account and entering its final balance in one save still works.
- A new scheduled item now starts on today's date in your timezone; just after midnight in a timezone ahead of UTC (such as UK summer time) it used to default to yesterday.
- Editing a transaction without changing its amount or account no longer adds two redundant entries to the account's balance history.
- Savings projections cards no longer overflow with large balances: the 1, 2 and 5-year figures always fit in full, side by side on wider cards and stacked on narrow ones.

## [3.4.0] — 2026-10-28

### Fixed

- CSV import no longer drops genuinely repeated same-day transactions (e.g. two identical fares) as duplicates; re-importing an export still skips rows already imported.
- Updated `anyio`, `certifi` and `urllib3` to clear newly-disclosed security advisories flagged by the dependency and image scans.
- Updated `filelock` (used only by the development dependency audit) to clear newly-disclosed security advisories.
- Updated `msgpack` (also used only by the development dependency audit) to clear a newly-disclosed security advisory.
- Each screen now loads once when you navigate to it; previously it loaded twice, and a dialog opened in its first moment (such as an Upcoming item's actions) could close by itself.
- On touch screens, the selected option in a switch (such as List / Calendar) no longer turns hard to read after you tap it.

### Added

- The Subscriptions screen is now called Scheduled and can track regular income and transfers between accounts, not just payments.
- Each account has its own page with its balance, details and recent transactions.
- Per-account balance projection from scheduled transactions and interest (API).
- Scheduled payments, income and transfers can post themselves on their due date, keeping account balances up to date.
- Scheduled items can be set to post automatically, with an Auto badge and a repeat icon on the transactions they create.
- Account pages show projected balances over 1, 3, 6 and 12 months and the scheduled transactions coming up, with Post now, Skip and Undo.
- Accounts can have a low-balance warning amount; Accounts and Overview flag any account projected to fall below it in the next 30 days.
- Updating an account's balance by hand records the difference as a Balance adjustment in its transactions, so manual changes stay visible in the history.
- The Scheduled screen can be filtered to one account and to payments, income or transfers; an account page's Manage link opens it filtered to that account.
- An account's nickname, type, subtype, interest rate and currency can be changed from Edit on its page.

### Changed

- CSV import recognises transactions already posted from a schedule and no longer duplicates them; each match can be switched off in the preview.
- The savings Projections window now uses the same projection as account pages, including scheduled transfers and AER interest.
- The guide and docs now cover scheduled transactions, automatic posting and the account page; the guide's Subscriptions page is now Scheduled (old links still open it).
