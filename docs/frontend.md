# Frontend

The frontend is a React 19 single-page application built with Vite and TypeScript. It talks to the FastAPI backend exclusively over the JSON API; all writes go through the API and all state is managed with TanStack Query (server cache) and local React state (UI).

## Tech stack

| Layer | Technology |
|---|---|
| Framework | React 19 (with hooks) |
| Language | TypeScript |
| Bundler | Vite |
| Data fetching | TanStack Query v5 |
| Charts | Recharts |
| Routing | React Router v7 |

## Source layout

Under `frontend/src/`, `screens/` holds one top-level component per route, plus helpers only that screen uses. Everything shared sits below the screens: `components/` (with each component's own `*.module.css`), `hooks/` (data fetching and UI state), `lib/` (pure helpers such as formatting, dates and the projection model), `api/` (the one HTTP client), and `privacy/` and `theme/` (context providers). Shared code never imports from `screens/`; an ESLint `no-restricted-imports` rule enforces it, so anything two screens or a component need moves to `lib/` or beside the component.

`lib/whatif/` is the engine behind the What if screen (`screens/WhatIf.tsx`, cards in `components/whatif/`), ported from caniaffordthat: `finance.ts` (saving and loan formulas, month helpers), `tax/` (UK take-home pay with student loan and pension deductions, and the salary needed for a given take-home; see [what-if-salary-engine.md](what-if-salary-engine.md)) and `scenario.ts`, one pure function from the user's inputs plus their Budget, accounts and cash-flow baseline to every figure the screen shows, in integer pence. The Budget screen and What if share `lib/budgetTotals.ts` (allocation-bar segments and the Safe to spend sum). `accountImpact.ts` applies a pay-now purchase to `GET /api/accounts/{aid}/projection` (a one-off payment today; a credit or loan account's owed balance rises by it). `salaryNeeded.ts` runs the panel through the ported `tax/reverse.ts`, and `tax/sources.ts` lists the GOV.UK and HMRC pages behind it. `apply.ts` works out what each action would do: the Apply to Budget request and the confirmation's before → after lines, and the values `AddGoalModal` and `AddSubscriptionModal` open with (both take a `prefill` prop for a new record). `summary.ts` writes the result as one sentence for a visually hidden line at the top of the result card. `form.ts` holds the inputs as typed and converts them for `computeScenario`; the screen keeps them in component state only (nothing saved, no amounts in the URL) and recomputes on every change. `copyGuard.test.ts` fails the build if verdict wording such as "affordable" appears in the What if code or copy.

## Login page (`login.html`)

A self-contained page with no external JavaScript dependencies. It contains:

- A segmented tab control to switch between **Sign in** and **Register** forms.
- Inline validation (password confirmation match, minimum length).
- Inline error display using `role="alert"` on error elements.
- After a successful registration the page automatically posts a login request and redirects to `/`, so the user never has to sign in manually after creating their account.

## Guide page (`guide.html`)

A standalone, publicly accessible documentation page served at `/guide` (outside the SPA and the session gate). It renders Markdown to HTML in the browser using the vendored `marked.js` (`static/vendor/marked.min.js`) and shares the app's theme via `theme-bootstrap.js`.

## SPA screens

The SPA is mounted from `static/dist/index.html` (the Vite production build). React Router handles client-side navigation between eight screens and the per-account page:

| Route | Component | Purpose |
|---|---|---|
| `/overview` | `Overview` | Net-worth chart (with a "Savings projections" modal), account card stack, recent transactions, goals progress rings, asset distribution donut |
| `/accounts` | `Accounts` | Full account list with card stack (fan / cascade / wave / grid variants), a per-account balance-history chart with a 7D/30D/90D/1Y range picker, assets-vs-debts sections, account type filter, and a list / by-institution view toggle. Each tile links to its account's page. |
| `/accounts/:id` | `AccountPage` | One account: header (provider mark, name, net-worth chip, Edit / Transfer / Add transaction), current balance with its 30-day change and share of net worth, the projected balance (horizon tiles + projection chart), the Upcoming card, account details, and the latest transactions. Also reached from a transaction's account name and from search. Unknown ids show "Account not found". See [Account page](#account-page). |
| `/transactions` | `Transactions` | Paginated transaction browser with full-text search, account filter, category chips, date/amount sort. `?q=` seeds the search and `?account=<id>` the account filter. |
| `/budget` | `Budget` | Zero-based envelope budget: income lines, envelope groups with live spent-vs-budgeted sliders, "left to budget" hero, period toggle (monthly/weekly/yearly), safe-to-spend, allocation donut, and a budget-vs-actual trend |
| `/what-if` | `WhatIf` | What a purchase would do to your own numbers. Left column: the inputs card (label, price, Pay now / Save up / Pay monthly with each mode's fields, and "Paid from" rows naming Left to budget, an envelope or a savings account); the result card (one before → after line per source with its sum, or for pay now what it would leave in the account; the plan's facts; a Monthly / Weekly / Yearly toggle; a neutral closing line); and the Budget card (the allocation bar with the purchase as a hatched What if envelope, Left to budget and Safe to spend before → after, each picked envelope); and, for pay now, the account card (the account's 12-month projection with the purchase taken today: chart, 1/3/6/12-month balances before → after, the low point or most owed, and the day it would go below the user's own Warn me below level). Right rail: the baseline card (average income, spending and surplus over 3 or 6 full months, each month listed, and the surplus after the monthly cost); then, for a monthly cost, the salary panel (collapsed: the take-home and gross salary that would cover it, from the Budget's income or a typed take-home or salary, with an optional student loan and pension, the assumptions listed and the GOV.UK/HMRC sources); and the actions, which save only when clicked: Apply to Budget (a confirmation naming the new envelope, its group and category, and every before → after change, then one atomic `POST /api/budget/apply-what-if`), Save as goal (save up) and Add as scheduled payment (pay monthly), each opening the existing form filled in. Prompts to set up a Budget or add transactions when either is missing |
| `/goals` | `Goals` | Savings goals grid with target progress, monthly contribution, and ETA |
| `/scheduled` | `Subscriptions` | Scheduled payments, income and transfers: a List / Calendar toggle, account and type filters (kept in `?account=` / `?type=`) that apply to both views, each item's Auto badge and next due date, and the calendar's posted (tick) and skipped (hollow ring) markers. The component keeps its old name; `/subscriptions` redirects here. |
| `/settings` | `Settings` | Theme, dark mode, custom transaction categories, exchange-rate editor, documentation link, password change, account deletion |

All routes require a valid session. The server returns `302 → /login` for unauthenticated requests; the client also redirects on receiving `401` from any API call.

## Shell and navigation

`Shell.tsx` wraps every screen and renders:

- **Sidebar** — navigation rail with links to the eight screens, the signed-in username at the bottom, and a Sign Out button. Uses `useMe()` to resolve the username from `GET /api/auth/me` on load.
- **Header** — top bar with the current date, a greeting, a global search input, a dark-mode toggle, and an **+ Add** dropdown menu.

The sidebar collapses to a bottom tab strip (`TabStrip.tsx`) on narrow viewports.

## Data fetching

All API calls go through typed wrappers in `src/api/client.ts`. TanStack Query hooks in `src/hooks/` cache the responses and handle background refetching:

| Hook | Endpoint | Stale time |
|---|---|---|
| `useAccounts()` | `GET /api/accounts` | 30 s |
| `useTransactions(filters)` | `GET /api/transactions` | 30 s |
| `useGoals()` | `GET /api/goals` | 30 s |
| `useBudget()` | `GET /api/budget` | default |
| `useCashflowBaseline(months)` | `GET /api/cashflow/baseline` (`months` 3 or 6, default 3); keeps the previous window's figures while a new one loads | default |
| `useRates()` | `GET /api/rates` | default |
| `useSummary()` | `GET /api/summary` | 30 s |
| `useProjections(months)` | `GET /api/projections` | default |
| `useNetWorthSeries(range)` | `GET /api/history/networth` | 30 s |
| `useAllHistory(range)` | `GET /api/history/all` | default |
| `useAccountActivity(id, days)` | `GET /api/accounts/{aid}/activity` | default |
| `useAccountHistory(id, range, {opening})` | `GET /api/accounts/{aid}/history` | default |
| `useAccountProjection(id)` | `GET /api/accounts/{aid}/projection` | default |
| `useSubscriptions()` | `GET /api/subscriptions` | default |
| `useOccurrences(from, to)` | `GET /api/subscriptions/occurrences` | default |
| `useMe()` | `GET /api/auth/me` | Infinity |

Any hook receiving a `401` response redirects to `/login` immediately.

The Budget screen's sliders and steppers edit through `useBudgetEdit`: it patches the cached `["budget"]` payload synchronously so every derived figure (group totals, the hero, the donut, safe-to-spend) re-renders instantly, then debounces the matching `PUT` (~400 ms, like the Goals contribution slider) and reconciles with the server on success.

## Account page

`AccountPage` (`/accounts/:id`) finds the account in `useAccounts()` and lays it out in two columns that stack on narrower screens: the balance card and recent transactions on the left, and a side column with the account's tile, its details and the Upcoming card. The pure rules behind it are unit-tested without rendering: `screens/account/accountModel.ts` (rate and date wording, the share-of-net-worth line, FX to base), used only by this screen, and `lib/projection.ts` (chart rows and axes, horizon wording, the low-point note, the Upcoming window), which the Accounts screen and shared components use too. The server does all the date and interest maths; the client only slices and formats its answer.

- **Balance card** — the current balance, a `DeltaPill` with the change from `GET /api/accounts/{aid}/activity`, the share-of-net-worth line, the "Update balance" pill (`UpdateBalanceModal`), and `ProjectionPanel`.
- **`ProjectionPanel`** — one 12-month projection and one 90-day history (with `opening=true`) serve every horizon. `HorizonTiles` shows the 1/3/6/12-month balances and doubles as the chart's range picker: a radio group with a roving tabindex, so the arrow keys move the selection. `ProjectionChart` draws the actual balance up to today and the projection after it, with a "Today" marker, the low point (asset accounts only), a crosshair driven by pointer or arrow keys, and a visually hidden table of month-end balances. Under it, the note reads "Goes overdrawn on …" or gives the lowest point. Closed accounts request neither query.
- **`UpcomingCard`** — the projection's events from today to 30 days ahead (first seven shown), each as an `UpcomingRow` with the balance after it. A scheduled row opens `UpcomingActions`; `useOccurrenceActions` runs Post now / Skip, refreshes the affected caches, and confirms with an Undo toast. Projected interest rows aren't actionable. Hidden for closed accounts.
- **Recent transactions** — the latest seven (`TxnRow`), with "View all" linking to `/transactions?account=<id>`.
- **Account details** — a `DetailList` of label–value pairs.

Shared components that came with it:

| Component | Purpose |
|---|---|
| `NetWorthChip` | "Counts toward net worth" / "Set aside" / "Closed" chip beside the account name. Reports the setting; changing it lives in Edit account. |
| `DetailList` | Read-only label–value pairs (`<dl>`), with an optional mark before a value and a note under it. |
| `DeltaPill` | A signed change in a coloured pill, e.g. "+£120.00" followed by "vs 30 days ago". Also used by the Overview net-worth hero. |
| `TextLink` | A quiet text link with a chevron, for "View all" and "Manage" in card headers. |
| `HorizonTiles`, `ProjectionChart`, `UpcomingRow`, `UpcomingActions` | The projection and Upcoming pieces above (`components/accounts/`, `components/charts/`). |

`TxnRow` marks a transaction posted from a schedule (`subscription_id` set) with a repeat icon, and its account name is a link to that account's page.

## Toasts

`ToastProvider` shows short confirmations in the corner: `toast.success(message)` in green and `toast.error(message)` in red (the error stays a little longer). Either can carry an action button, `{ action: { label, onClick } }`; clicking it dismisses the toast, and a toast with an action stays up longer so there's time to use it. The account page uses this for Undo after Post now and Skip.

## Cache invalidation

`useInvalidate()` is the single list of which query caches each kind of change touches. A balance or transaction change refreshes the account's activity, history and projection along with the net-worth views; a scheduled-item change refreshes the Scheduled list and calendar *and* carries the whole transaction ripple, because items now create transactions.

## Charts

Line/area charts use **Recharts**; the donut and the horizontal/trend bars are hand-rolled SVG and CSS components in `src/components/charts/` (`Donut`, `HBar`) and the Budget screen.

| Chart | Screen | Type | Data source |
|---|---|---|---|
| Net worth | Overview | Area line | `GET /api/history/networth?range=7D\|30D\|90D\|1Y` |
| Account balances | Accounts | Multi-line step (`AccountHistoryChart`) | `GET /api/history/all?days=` — one line per account, not currency-converted |
| Distribution | Overview | Donut (SVG) | Account list (in memory). Loans and credit excluded — shows asset distribution only. |
| Allocation donut | Budget | Donut (SVG) | Group totals from `GET /api/budget` |
| Spent vs budgeted | Budget | Horizontal bar (`HBar`) | Per-envelope spent/budgeted from `GET /api/budget` |
| Budget vs actual | Budget | CSS-grid bars | 6-month `history` from `GET /api/budget` |
| Savings projections | Overview (modal) | Multi-line (`AccountProjectionsModal`) | `GET /api/projections?months=` — each savings account's projected balance by month |
| Projected balance | Account page | Area line, actual then projected (`ProjectionChart`) | `GET /api/accounts/{aid}/history?days=90&opening=true` for the actual part, `GET /api/accounts/{aid}/projection` for the rest |

The `RangePills` component renders the 7D / 30D / 90D / 1Y segmented control used by the net-worth chart and the Accounts balance-history chart; the Budget screen has its own monthly/weekly/yearly `PeriodToggle`.

## Modals

Write operations open modal dialogs. All modals close on overlay click or `Escape`.

| Modal | Trigger | Operation |
|---|---|---|
| Add Account | "+ Add" menu | Creates an account (name, institution, type, currency, colour); optionally records an opening balance. Currency defaults to the user's base currency. |
| Edit Account | Account page's Edit button | Updates the account's details (nickname, provider, type and subtype on the same side, interest rate, currency, colour, warning amount, set-aside/closed flags) in one `PUT` of only the changed fields, then records a new `balance_history` row if a balance was entered (and, when it changes the balance, a Balance adjustment transaction). A closed account takes no new balance, so the field is hidden while it stays closed, and a save that closes it records the balance before sending `closed`. The type picker only offers same-side types (`switchableTypes`); a refused change shows the API's reason. |
| Update Balance | Account page's "Update balance" pill | Records a `balance_history` row with an optional earlier date and note; a changed balance also records a Balance adjustment transaction (refreshed via `useInvalidate().balanceRecorded`). |
| Transfer | "+ Add" menu or account page | Moves money between two same-currency accounts; from an account page it starts with that account as the source. |
| Add / Edit Transaction | "+ Add" menu or row edit button | Creates or updates a transaction record; balance is adjusted automatically. A Balance adjustment opens a read-only view instead: its note can be changed and it can be deleted, but not its amount or account. |
| Add / Edit Goal | "+ Add" menu or goal card edit | Creates or updates a savings goal. |
| Add / Edit Scheduled item | Scheduled screen, or "Edit schedule" on the account page | Creates or updates a scheduled payment, income or transfer (`AddSubscriptionModal`). The "Post automatically" switch starts on for a new item and is disabled, with the reason as its hint, until every account it posts to is chosen and open; the request always sends `auto_post` explicitly. |
| Upcoming actions | A scheduled row in the account page's Upcoming card | Post now, Skip this one, or Edit schedule for that occurrence (`UpcomingActions`). |
| Add / Edit Group | Budget screen | Creates, edits, or deletes an envelope group (name, colour, fixed/flexible). |
| Add / Edit Envelope | Budget screen | Creates, edits, or deletes an envelope (label, tracked category, group, monthly budget). |
| Confirm Delete | Within any edit modal | Two-step confirmation before any destructive action. |

## Theme system

`ThemeProvider.tsx` wraps the app and exposes a React context consumed by `useTheme()`. Preferences are stored client-side in `localStorage` (`pl-theme-mode`, `pl-theme-accent`) — per browser, not synced to the server — and applied by writing the `--pl-*` CSS custom properties (from `tokens.ts`) onto `:root`.

- **Accent colour** — five preset accents (`ACCENT_OPTIONS` in `tokens.ts`), chosen as colour swatches in Settings → Appearance.
- **Light / dark mode** — toggled from the header; the choice persists in `localStorage`.

## Privacy mode

The header's eye button (also mirrored in Settings → Appearance) masks every currency amount on screen, replacing the digits with `£****`. `PrivacyProvider.tsx` holds the flag, persisted per browser in `localStorage` (`pl-privacy`) like the theme.

Components never import `fmt` / `fmtShort` from `lib/currency` directly — they format through `useMoney()`, which returns either the real formatters or mask-producing ones, so flipping the switch re-renders every amount at once. `usePrivacy()` deliberately falls back to "showing" outside a provider, which keeps a component (or a unit test) rendered on its own working.

The mask is a fixed width and carries no sign: tracking the digit count or the `−` would leak the very thing it hides. Chart Y-axis ticks blank out entirely rather than repeating the mask at every gridline. Percentages, counts, and chart line shapes are left alone — they're relative, so they give no figure away.

## Build

```bash
cd frontend
npm ci
npm run build   # outputs to src/static/dist/
```

The FastAPI app serves `src/static/dist/index.html` for all SPA routes, and serves the rest of `src/static/` under the `/static/` path prefix.

## Institution marks

`accounts.institution` stores a catalogue slug; the display name, brand colour
and monogram live in `lib/institutions.ts`. The marks are monograms rather than
real logos — logos are trademarked artwork, and a self-hosted app has no business
redistributing them or reaching out to a CDN to fetch them at render time.

Two components draw them, sharing `markFontSize` / `markForeground` so the
monogram is sized and inked the same way at both scales:

- `InstitutionMark` — a small rounded badge, used in the Accounts screen's
  by-institution group headings.
- `InstitutionEmblem` — the account card's own artwork: brand-coloured rings
  bleeding off the top-right corner around a solid brand disc, standing in for
  the plain white circles a card shows when no provider is recorded. Each ring
  carries a faint white understroke, because card colours are user-chosen and
  often *are* the brand colour — a Chase-blue ring on a Chase-blue card would
  otherwise vanish. The card's "Closed" / "Set aside" badge sits at the bottom
  right so it never collides with the emblem.

`resolveInstitution(account)` is the single entry point: it returns the
catalogue entry for a known slug, derives one (initials, hash-picked colour) from
the free-text name for the `other` slug, and returns `null` when no provider is
recorded. Its `key` field is what the Accounts screen groups by, so two
spellings of one custom name collapse into a single group.

Adding an institution means adding the slug to the `InstitutionSlug` literal in
`constants.py` *and* an entry to `INSTITUTIONS` here —
`tests/test_institution_frontend_parity.py` fails if only one side moves.
