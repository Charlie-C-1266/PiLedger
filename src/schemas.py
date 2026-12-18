"""Pydantic request and response models for the PiLedger API."""

from datetime import datetime, timezone
from typing import Annotated, Literal, Optional

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

from constants import (
    AccountSubtype,
    AccountType,
    Currency,
    DEBT_TYPES,
    DEFAULT_CURRENCY,
    Frequency,
    HEX_COLOR_PATTERN,
    ImportDateFormat,
    INSTITUTION_OTHER,
    INSTITUTION_SLUGS,
    InstitutionSlug,
    ISO_FMT,
    MAX_IMPORT_CSV_CHARS,
    MAX_IMPORT_ROWS,
    MAX_INSTITUTION_NAME,
    MAX_MONEY,
    MAX_RATE,
    MAX_RATE_FX,
    MIN_RATE_FX,
    PostingStatus,
    SubscriptionKind,
    SUBTYPES_BY_TYPE,
)


# ─── Inbound schemas ──────────────────────────────────────────────────────────


class _In(BaseModel):
    """Inbound payload base — rejects unknown fields rather than silently dropping them."""

    model_config = ConfigDict(extra="forbid")


def _to_canonical_utc(v: str) -> str:
    """Normalise an ISO-8601 datetime string to the canonical UTC ``ISO_FMT``.

    The canonical form is tried first as a cheap fast path (it matches our own
    emitted timestamps); other ISO-8601 inputs (a trailing ``Z``, a naive
    timestamp assumed UTC, or any offset) are parsed and re-emitted in canonical
    UTC, and anything unparseable raises.
    """
    try:
        datetime.strptime(v, ISO_FMT)
        return v
    except ValueError:
        pass
    try:
        dt = datetime.fromisoformat(v.replace("Z", "+00:00"))
    except ValueError as e:
        raise ValueError("must be an ISO-8601 datetime") from e
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).strftime(ISO_FMT)


# A string field that is normalised to canonical UTC ``ISO_FMT`` on input. Wrap
# in ``Optional[...]`` for a field that may be omitted (the validator only runs
# on a present string, so None passes through untouched). Shared by every
# inbound timestamp so the four used to each carry a copy of this logic.
IsoDateTimeStr = Annotated[str, AfterValidator(_to_canonical_utc)]


def _to_iso_date(v: str) -> str:
    """Validate/normalise a date-only ``YYYY-MM-DD`` string. The date-only
    sibling of ``_to_canonical_utc`` — subscriptions track calendar days with no
    time-of-day, so they need this rather than the timestamp normaliser."""
    try:
        return datetime.strptime(v, "%Y-%m-%d").strftime("%Y-%m-%d")
    except ValueError as e:
        raise ValueError("must be an ISO-8601 date (YYYY-MM-DD)") from e


# A string field validated/normalised to a calendar date ``YYYY-MM-DD`` on input.
# Wrap in ``Optional[...]`` for a field that may be omitted or explicitly nulled.
IsoDateStr = Annotated[str, AfterValidator(_to_iso_date)]


class LoginIn(_In):
    username: Annotated[str, Field(min_length=1, max_length=64)]
    password: Annotated[str, Field(min_length=1, max_length=256)]


class RegisterIn(_In):
    username: Annotated[str, Field(min_length=2, max_length=64)]
    password: Annotated[str, Field(min_length=8, max_length=256)]

    @field_validator("username")
    @classmethod
    def _strip_and_check_username(cls, v: str) -> str:
        """Trim surrounding whitespace and reject names under 2 characters once
        trimmed (so a name of only spaces can't satisfy the length bound)."""
        v = v.strip()
        if len(v) < 2:
            raise ValueError("Username must be at least 2 characters after trimming")
        return v


class DeleteMeIn(_In):
    """Body for `DELETE /api/auth/me` — re-confirm the password before the
    cascade. Bounds match `LoginIn` so a stored-credential helper that
    works for login also works here."""

    password: Annotated[str, Field(min_length=1, max_length=256)]


class PasswordChangeIn(_In):
    """Body for `PUT /api/auth/password`. `current_password` accepts any
    non-empty string (it's compared against the stored hash; existing-password
    strength is not the new request's problem). `new_password` enforces the
    same lower bound `RegisterIn` uses so a change can never weaken a
    password below the registration policy."""

    current_password: Annotated[str, Field(min_length=1, max_length=256)]
    new_password: Annotated[str, Field(min_length=8, max_length=256)]


def validated_institution(
    slug: Optional[str], name: Optional[str]
) -> tuple[Optional[str], Optional[str]]:
    """Normalise and cross-check an ``(institution, institution_name)`` pair.

    Exactly one of the two carries the label: a catalogue slug takes its display
    name from the frontend, while ``'other'`` is the only slug the User names
    themselves. Rejecting the incoherent combinations (rather than quietly
    dropping half the pair) keeps a mistyped payload from storing an account
    whose provider silently reads as blank.

    Returns the cleaned pair; raises ``ValueError`` if they disagree. Shared by
    ``AccountIn`` and the ``PUT /api/accounts/{id}`` handler, which has to apply
    the same rules against the row's existing values because a partial patch may
    supply only one half.
    """
    cleaned = name.strip() if name else ""
    if slug is None:
        if cleaned:
            raise ValueError("institution_name requires an institution")
        return None, None
    if slug not in INSTITUTION_SLUGS:
        raise ValueError(f"unknown institution '{slug}'")
    if slug == INSTITUTION_OTHER:
        if not cleaned:
            raise ValueError(
                f"institution_name is required when institution is '{INSTITUTION_OTHER}'"
            )
        return slug, cleaned
    if cleaned:
        raise ValueError(
            f"institution_name is only valid when institution is '{INSTITUTION_OTHER}'"
        )
    return slug, None


def check_low_balance_threshold(account_type: str, threshold: Optional[float]) -> None:
    """Raise ``ValueError`` if a threshold is set on a credit or loan account.

    The warning reads "this account is projected to run low", which only means
    something for money held; a debt account's balance is what's owed. Shared
    by ``AccountIn`` and the ``PUT /api/accounts/{id}`` handler, which checks a
    patch against the stored type.
    """
    if threshold is not None and account_type in DEBT_TYPES:
        raise ValueError(
            "low_balance_threshold is only valid on current, savings and"
            " investment accounts"
        )


class AccountIn(_In):
    name: Annotated[str, Field(min_length=1, max_length=120)]
    type: AccountType
    subtype: AccountSubtype = "general"
    # Who the account is held with. Both stay None for a User who doesn't
    # record it; `institution_name` is set only alongside institution='other'.
    institution: Optional[InstitutionSlug] = None
    institution_name: Optional[str] = Field(
        default=None, max_length=MAX_INSTITUTION_NAME
    )
    currency: Currency = DEFAULT_CURRENCY
    interest_rate: Annotated[float, Field(ge=0, le=MAX_RATE, allow_inf_nan=False)] = 0.0
    color: Annotated[str, Field(pattern=HEX_COLOR_PATTERN)] = "#6366f1"
    counts_to_net_worth: bool = True
    closed: bool = False
    # "Warn me below": flag the account when its projection dips under this.
    # None warns only below zero. Asset accounts only (see check_low_balance_threshold).
    low_balance_threshold: Optional[float] = Field(
        default=None, ge=0, le=MAX_MONEY, allow_inf_nan=False
    )

    @model_validator(mode="after")
    def _threshold_only_on_assets(self) -> "AccountIn":
        """Reject a low-balance threshold on a credit card or loan."""
        check_low_balance_threshold(self.type, self.low_balance_threshold)
        return self

    @model_validator(mode="after")
    def _subtype_matches_type(self) -> "AccountIn":
        """Reject a subtype that isn't valid for the chosen account type, per
        ``SUBTYPES_BY_TYPE`` (e.g. a 'mortgage' subtype on a 'cash' account)."""
        if self.subtype not in SUBTYPES_BY_TYPE[self.type]:
            raise ValueError(
                f"subtype '{self.subtype}' is not valid for type '{self.type}'"
            )
        return self

    @model_validator(mode="after")
    def _institution_pair_is_coherent(self) -> "AccountIn":
        """Cross-check institution against institution_name (see
        ``validated_institution``) and keep the trimmed name.

        Only the name is reassigned: the helper returns the slug untouched
        whenever the pair validates, so there is nothing to write back.
        """
        _, self.institution_name = validated_institution(
            self.institution, self.institution_name
        )
        return self


class AccountPatch(_In):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    # Only within a side: held (current/savings/invest) or owed (credit/loan).
    # The handler checks that, and the subtype, against the stored row.
    type: Optional[AccountType] = None
    subtype: Optional[AccountSubtype] = None
    # Both use exclude_unset in the handler, so an explicit `institution: null`
    # clears the provider while an omitted field is left alone. The pair is
    # cross-checked there rather than here: a partial patch may carry only one
    # half, and the other has to come from the stored row.
    institution: Optional[InstitutionSlug] = None
    institution_name: Optional[str] = Field(
        default=None, max_length=MAX_INSTITUTION_NAME
    )
    currency: Optional[Currency] = None
    interest_rate: Optional[float] = Field(
        default=None, ge=0, le=MAX_RATE, allow_inf_nan=False
    )
    color: Optional[str] = Field(default=None, pattern=HEX_COLOR_PATTERN)
    counts_to_net_worth: Optional[bool] = None
    closed: Optional[bool] = None
    # Like the institution pair, an explicit null is applied (it clears the
    # threshold back to "warn below zero"); the handler checks the stored type.
    low_balance_threshold: Optional[float] = Field(
        default=None, ge=0, le=MAX_MONEY, allow_inf_nan=False
    )


class BalanceIn(_In):
    balance: Annotated[float, Field(ge=-MAX_MONEY, le=MAX_MONEY, allow_inf_nan=False)]
    notes: Optional[str] = Field(default=None, max_length=500)
    recorded_at: Optional[IsoDateTimeStr] = None


class TransactionIn(_In):
    account_id: Annotated[int, Field(ge=1)]
    amount: Annotated[float, Field(ge=-MAX_MONEY, le=MAX_MONEY, allow_inf_nan=False)]
    occurred_at: Optional[IsoDateTimeStr] = None
    merchant: Annotated[str, Field(min_length=1, max_length=200)]
    category: Annotated[str, Field(max_length=100)] = ""
    note: Annotated[str, Field(max_length=500)] = ""


class TransactionPatch(_In):
    account_id: Optional[int] = Field(default=None, ge=1)
    amount: Optional[float] = Field(
        default=None, ge=-MAX_MONEY, le=MAX_MONEY, allow_inf_nan=False
    )
    occurred_at: Optional[IsoDateTimeStr] = None
    merchant: Optional[str] = Field(default=None, min_length=1, max_length=200)
    category: Optional[str] = Field(default=None, max_length=100)
    note: Optional[str] = Field(default=None, max_length=500)


class TransferIn(_In):
    """Move `amount` (a positive value) from one account to another. Becomes
    two linked transactions: -amount on the source, +amount on the destination."""

    from_account_id: Annotated[int, Field(ge=1)]
    to_account_id: Annotated[int, Field(ge=1)]
    amount: Annotated[float, Field(gt=0, le=MAX_MONEY, allow_inf_nan=False)]
    occurred_at: Optional[IsoDateTimeStr] = None
    note: Annotated[str, Field(max_length=500)] = ""


class ImportMappingIn(_In):
    """Maps required transaction fields to CSV column headers. Provide either
    `amount` (a single signed column) or both `debit` and `credit` (split
    columns), not neither or both."""

    date: Annotated[str, Field(min_length=1, max_length=200)]
    amount: Optional[str] = None
    debit: Optional[str] = None
    credit: Optional[str] = None
    merchant: Annotated[str, Field(min_length=1, max_length=200)]
    category: Optional[str] = None
    note: Optional[str] = None

    @model_validator(mode="after")
    def _check_amount_columns(self) -> "ImportMappingIn":
        """Reject a mapping that specifies both an amount scheme and a
        debit/credit scheme, or neither."""
        has_amount = self.amount is not None
        has_split = self.debit is not None and self.credit is not None
        if has_amount == has_split:
            raise ValueError(
                "provide either 'amount' or both 'debit' and 'credit', not neither or both"
            )
        return self


class ImportPreviewIn(_In):
    csv_text: Annotated[str, Field(min_length=1, max_length=MAX_IMPORT_CSV_CHARS)]
    # With a target account and a confirmed mapping, the preview also lists
    # the rows that match a transaction a schedule already posted.
    account_id: Optional[int] = Field(default=None, ge=1)
    mapping: Optional[ImportMappingIn] = None
    date_format: ImportDateFormat = "iso"

    @model_validator(mode="after")
    def _check_match_inputs(self) -> "ImportPreviewIn":
        """Matching needs both the account and the mapping."""
        if (self.account_id is None) != (self.mapping is None):
            raise ValueError("provide 'account_id' and 'mapping' together, or neither")
        return self


class ImportMatchChoice(_In):
    """The user's choice for one matched row: claim the scheduled transaction
    it matches, or import the row as a new transaction."""

    row: Annotated[int, Field(ge=1)]
    claim: bool


class ImportCommitIn(_In):
    csv_text: Annotated[str, Field(min_length=1, max_length=MAX_IMPORT_CSV_CHARS)]
    account_id: Annotated[int, Field(ge=1)]
    mapping: ImportMappingIn
    date_format: ImportDateFormat = "iso"
    # One entry per matched row the user decided on. A matched row with no
    # entry claims its match, so a client that never asks still avoids
    # importing a scheduled payment twice.
    match_choices: list[ImportMatchChoice] = Field(
        default_factory=list, max_length=MAX_IMPORT_ROWS
    )


class GoalIn(_In):
    name: Annotated[str, Field(min_length=1, max_length=120)]
    target: Annotated[float, Field(gt=0, le=MAX_MONEY, allow_inf_nan=False)]
    saved: Annotated[float, Field(ge=0, le=MAX_MONEY, allow_inf_nan=False)] = 0.0
    monthly: Annotated[float, Field(ge=0, le=MAX_MONEY, allow_inf_nan=False)] = 0.0
    color: Annotated[str, Field(pattern=HEX_COLOR_PATTERN)] = "#0F766E"
    # Optional account to track: a linked goal's progress mirrors the account's
    # current balance instead of the manual `saved` value.
    account_id: Optional[int] = Field(default=None, ge=1)


class GoalPatch(_In):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    target: Optional[float] = Field(
        default=None, gt=0, le=MAX_MONEY, allow_inf_nan=False
    )
    saved: Optional[float] = Field(
        default=None, ge=0, le=MAX_MONEY, allow_inf_nan=False
    )
    monthly: Optional[float] = Field(
        default=None, ge=0, le=MAX_MONEY, allow_inf_nan=False
    )
    color: Optional[str] = Field(default=None, pattern=HEX_COLOR_PATTERN)
    # Set to an account id to link/track, or null to unlink. Uses exclude_unset
    # on update so an explicit null is honoured (unlink) while an absent field
    # is left unchanged.
    account_id: Optional[int] = Field(default=None, ge=1)


class SubscriptionIn(_In):
    name: Annotated[str, Field(min_length=1, max_length=120)]
    # Always positive — `kind` says whether it's money out, in, or moved.
    amount: Annotated[float, Field(gt=0, le=MAX_MONEY, allow_inf_nan=False)]
    category: Annotated[str, Field(max_length=100)] = ""
    kind: SubscriptionKind = "expense"
    # The account money leaves (expense, and a transfer's source) or arrives in
    # (income). Optional for expense/income; a transfer needs it.
    account_id: Optional[int] = Field(default=None, ge=1)
    # A transfer's destination. Required for a transfer and must be null for
    # anything else; the pair is checked in the router (ownership + currency).
    to_account_id: Optional[int] = Field(default=None, ge=1)
    frequency: Frequency
    start_date: IsoDateStr  # the anchor occurrence
    end_date: Optional[IsoDateStr] = None  # null = ongoing
    # One of the frontend ACCENT_OPTIONS, or "" for the default accent. Plain
    # bounded string (the picker constrains the real choices, like Goals).
    color: Annotated[str, Field(max_length=32)] = ""
    notes: Annotated[str, Field(max_length=500)] = ""
    active: bool = True
    # Post each occurrence as a real transaction. Omitted means off, so an API
    # client never starts moving money unasked; needs an open account (both, for
    # a transfer). `auto_post_from` is the first day it may post — the server
    # sets it to today when omitted, so nothing before that is back-filled.
    auto_post: bool = False
    auto_post_from: Optional[IsoDateStr] = None


class SubscriptionPatch(_In):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    amount: Optional[float] = Field(
        default=None, gt=0, le=MAX_MONEY, allow_inf_nan=False
    )
    category: Optional[str] = Field(default=None, max_length=100)
    kind: Optional[SubscriptionKind] = None
    # Set to an account id to link, or null to unlink. exclude_unset on update
    # honours an explicit null (unlink) while an omitted field is left unchanged.
    # Any change to kind/account_id/to_account_id is re-checked against the
    # stored row in the handler, since a partial patch carries only some of them.
    account_id: Optional[int] = Field(default=None, ge=1)
    to_account_id: Optional[int] = Field(default=None, ge=1)
    frequency: Optional[Frequency] = None
    start_date: Optional[IsoDateStr] = None
    # null clears the end date (back to ongoing); omitted leaves it unchanged.
    end_date: Optional[IsoDateStr] = None
    color: Optional[str] = Field(default=None, max_length=32)
    notes: Optional[str] = Field(default=None, max_length=500)
    active: Optional[bool] = None
    # Switching auto-post on (or resuming / rescheduling an auto-posting item)
    # moves `auto_post_from` to today unless the patch names it; null for
    # either field means "leave it as it is".
    auto_post: Optional[bool] = None
    auto_post_from: Optional[IsoDateStr] = None


class SubscriptionOccurrenceIn(_In):
    """Names one occurrence of a scheduled item, for Post now / Skip."""

    date: IsoDateStr


class BudgetIncomeIn(_In):
    label: Annotated[str, Field(min_length=1, max_length=120)]
    amount: Annotated[float, Field(ge=0, le=MAX_MONEY, allow_inf_nan=False)] = 0.0


class BudgetIncomePatch(_In):
    label: Optional[str] = Field(default=None, min_length=1, max_length=120)
    amount: Optional[float] = Field(
        default=None, ge=0, le=MAX_MONEY, allow_inf_nan=False
    )
    sort_order: Optional[int] = Field(default=None, ge=0)


class BudgetGroupIn(_In):
    name: Annotated[str, Field(min_length=1, max_length=120)]
    color: Annotated[str, Field(pattern=HEX_COLOR_PATTERN)] = "#0F766E"
    flexible: bool = False


class BudgetGroupPatch(_In):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    color: Optional[str] = Field(default=None, pattern=HEX_COLOR_PATTERN)
    flexible: Optional[bool] = None
    sort_order: Optional[int] = Field(default=None, ge=0)


class BudgetEnvelopeIn(_In):
    group_id: Annotated[int, Field(ge=1)]
    label: Annotated[str, Field(min_length=1, max_length=120)]
    category: Annotated[str, Field(min_length=1, max_length=100)]
    budgeted: Annotated[float, Field(ge=0, le=MAX_MONEY, allow_inf_nan=False)] = 0.0


class BudgetEnvelopePatch(_In):
    group_id: Optional[int] = Field(default=None, ge=1)
    label: Optional[str] = Field(default=None, min_length=1, max_length=120)
    category: Optional[str] = Field(default=None, min_length=1, max_length=100)
    budgeted: Optional[float] = Field(
        default=None, ge=0, le=MAX_MONEY, allow_inf_nan=False
    )
    sort_order: Optional[int] = Field(default=None, ge=0)


class WhatIfReductionIn(_In):
    """One envelope the user chose to take part of a What if cost from."""

    envelope_id: Annotated[int, Field(ge=1)]
    amount: Annotated[float, Field(gt=0, le=MAX_MONEY, allow_inf_nan=False)]


class ApplyWhatIfIn(_In):
    """Apply to Budget from What if: a new envelope for the purchase's monthly
    cost, and the envelopes the user picked reduced by their amounts."""

    group_id: Annotated[int, Field(ge=1)]
    label: Annotated[str, Field(min_length=1, max_length=120)]
    category: Annotated[str, Field(min_length=1, max_length=100)]
    budgeted: Annotated[float, Field(gt=0, le=MAX_MONEY, allow_inf_nan=False)]
    reductions: Annotated[list[WhatIfReductionIn], Field(max_length=100)] = []


class PrefsPatch(_In):
    """Partial update — only fields present are written."""

    base_currency: Optional[Currency] = None


class RateIn(_In):
    """Single FX rate: `1 unit of currency = rate units of the user's base currency`."""

    currency: Currency
    rate: Annotated[float, Field(ge=MIN_RATE_FX, le=MAX_RATE_FX, allow_inf_nan=False)]


class RatesPut(_In):
    """Bulk replace of the user's manual rates table."""

    rates: list[RateIn] = Field(default_factory=list)


# ─── Outbound schemas ─────────────────────────────────────────────────────────


class UserOut(BaseModel):
    id: int
    username: str


class PrefsOut(BaseModel):
    base_currency: Currency = DEFAULT_CURRENCY


class RateOut(BaseModel):
    currency: Currency
    rate: float
    updated_at: Optional[str] = None


class RatesOut(BaseModel):
    base_currency: Currency
    rates: list[RateOut]


class RegisterOut(BaseModel):
    id: int
    username: str


class LoginOut(BaseModel):
    ok: bool
    username: str


class OkOut(BaseModel):
    ok: bool


class LowBalanceOut(BaseModel):
    # The first day the projected closing balance is under the threshold
    # (ISO ``YYYY-MM-DD``; today when it already is), and that balance.
    date: str
    balance: float


class AccountOut(BaseModel):
    id: int
    user_id: int
    name: str
    type: AccountType
    subtype: AccountSubtype = "general"
    # Catalogue slug, or None when the User hasn't recorded a provider.
    institution: Optional[InstitutionSlug] = None
    # The User-supplied label, set only when institution == 'other'.
    institution_name: Optional[str] = None
    currency: Currency = DEFAULT_CURRENCY
    interest_rate: float
    color: str
    counts_to_net_worth: bool = True
    closed: bool = False
    created_at: str
    current_balance: Optional[float] = None
    last_updated: Optional[str] = None
    # The "Warn me below" amount, in the account's currency; None when unset.
    low_balance_threshold: Optional[float] = None
    # Set by GET /api/accounts when an open asset account is projected to close
    # below its threshold (zero when unset) within the next 30 days; None
    # otherwise, and always None from the create and update routes.
    low_balance: Optional[LowBalanceOut] = None


class BalanceEntryOut(BaseModel):
    balance: float
    notes: Optional[str] = None
    recorded_at: str


class AccountActivityOut(BaseModel):
    # Start of the window (canonical UTC ``ISO_FMT``), ``days`` before now.
    since: str
    # The balance the account had at ``since``: its latest snapshot at or before
    # that moment, or None when its history starts inside the window.
    opening_balance: Optional[float] = None
    # Current balance minus ``opening_balance``; None when there's no opening.
    change: Optional[float] = None
    # Transactions on the account dated at or after ``since``.
    count: int
    # Sum of the window's credits, and of its debits as a positive magnitude.
    total_in: float
    total_out: float


# ─── Account projection (GET /api/accounts/{aid}/projection) ─────────────────
# Every balance is in the account's own currency and is what the account
# stores, so for a credit card or loan it is the projected amount owed. Dates
# are ISO ``YYYY-MM-DD``.

# A scheduled item's kind, or a projected monthly interest credit.
ProjectionEventKind = Literal[SubscriptionKind, "interest"]


class ProjectionPointOut(BaseModel):
    # The closing balance on ``date``.
    date: str
    balance: float


class ProjectionHorizonOut(BaseModel):
    # ``months`` calendar months from today, month-end clamped on the server.
    months: int
    date: str
    balance: float
    # ``balance`` minus the start balance.
    change: float


class ProjectionEventOut(BaseModel):
    date: str
    # None for an interest credit.
    subscription_id: Optional[int] = None
    name: str
    kind: ProjectionEventKind
    frequency: Frequency
    category: str
    # The other account of a transfer ("To …" / "From …"), else None.
    counterparty_name: Optional[str] = None
    # Signed cash flow for this account: money out is negative.
    amount: float
    auto_post: bool
    balance_after: float


class ProjectionSummaryOut(BaseModel):
    min_balance: float
    # First day the lowest balance is reached.
    min_date: str
    # First day an asset account closes below zero; always None for debt.
    first_negative_date: Optional[str] = None
    end_balance: float


class AccountProjectionOut(BaseModel):
    account_id: int
    currency: Currency
    # Today, the first day of ``points``.
    as_of: str
    start_balance: float
    points: list[ProjectionPointOut]
    horizons: list[ProjectionHorizonOut]
    events: list[ProjectionEventOut]
    summary: ProjectionSummaryOut


class SavingsProjectionOut(BaseModel):
    """One savings account in the Projections window (``GET /api/projections``),
    in its own currency. ``points`` has one entry per month from today (month 0
    is the current balance); the milestones are always 12, 24 and 60 months on,
    whatever horizon ``points`` covers."""

    model_config = ConfigDict(populate_by_name=True)

    id: int
    name: str
    color: Optional[str] = None
    currency: Currency
    initial_balance: float
    interest_rate: float
    one_year: float = Field(alias="1yr")
    two_year: float = Field(alias="2yr")
    five_year: float = Field(alias="5yr")
    points: list[ProjectionPointOut]


class SummaryOut(BaseModel):
    # All figures below cover only Accounts flagged to count toward net worth
    # ("Accessible net worth", ADR-0003), except `set_aside` and
    # `total_net_worth`, which describe the excluded Accounts and the full
    # picture. `total` is the Accessible net-worth headline.
    total: float
    total_current: float
    total_savings: float
    total_loans: float
    total_credit: float = 0.0
    total_invest: float = 0.0
    assets: float = 0.0
    debts: float = 0.0
    savings_rate: float = 0.0
    set_aside: float = 0.0
    total_net_worth: float = 0.0
    account_count: int
    base_currency: Currency = DEFAULT_CURRENCY
    missing_rates: list[Currency] = Field(default_factory=list)


class HistoryPointOut(BaseModel):
    balance: float
    date: str


class HistoryAccountOut(BaseModel):
    id: int
    name: str
    color: str
    type: AccountType
    currency: Currency = DEFAULT_CURRENCY
    history: list[HistoryPointOut]


class TransactionOut(BaseModel):
    id: int
    user_id: int
    account_id: int
    amount: float
    occurred_at: str
    merchant: str
    category: str
    note: str
    transfer_id: Optional[str] = None
    # The scheduled item whose occurrence created this row (auto-post or "Post
    # now"), from the posting log; null for anything entered by hand.
    subscription_id: Optional[int] = None
    # A Balance adjustment: recorded by a manual balance update for the change
    # it made. Its amount and account can't be edited, and it isn't counted as
    # money in or out (budget spend, activity totals).
    adjustment: bool = False
    created_at: str


class ImportMatch(BaseModel):
    """The scheduled transaction a CSV row matches: its id, the scheduled
    item's name and the transaction's date (``YYYY-MM-DD``)."""

    transaction_id: int
    name: str
    date: str


class ImportMatchedRow(BaseModel):
    """A CSV row (1-based, as in the error list) that matches a transaction a
    schedule already posted, with the bank's date, description and amount."""

    row: int
    date: str
    merchant: str
    amount: float
    match: ImportMatch


class ImportPreviewOut(BaseModel):
    columns: list[str]
    sample_rows: list[list[str]]
    row_count: int
    suggested_mapping: dict[str, Optional[str]]
    # Filled only when the preview was given an account and a mapping.
    matches: list[ImportMatchedRow] = Field(default_factory=list)


class ImportRowError(BaseModel):
    row: int
    message: str


class ImportCommitOut(BaseModel):
    imported: int
    # Rows that claimed a scheduled transaction instead of adding a new one.
    matched: int = 0
    skipped_duplicates: int
    errors: list[ImportRowError]


class GoalOut(BaseModel):
    id: int
    user_id: int
    name: str
    target: float
    saved: float
    monthly: float
    color: str
    account_id: Optional[int] = None
    account_name: Optional[str] = None
    interest_rate: Optional[float] = None
    created_at: str


class SubscriptionOut(BaseModel):
    id: int
    user_id: int
    name: str
    amount: float
    category: str
    kind: SubscriptionKind
    account_id: Optional[int] = None
    account_name: Optional[str] = None
    to_account_id: Optional[int] = None
    to_account_name: Optional[str] = None
    frequency: Frequency
    start_date: str
    end_date: Optional[str] = None
    color: str
    notes: str
    active: bool
    # Computed on read (never stored): the next due date on or after today that
    # isn't already posted or skipped, or null when the subscription is
    # inactive or has elapsed past its end_date.
    next_due_date: Optional[str] = None
    auto_post: bool = False
    # The first day auto-post may post (the day it was switched on); null while
    # auto-post is off.
    auto_post_from: Optional[str] = None
    created_at: str


class SubscriptionOccurrenceOut(BaseModel):
    """One expanded calendar hit, for the month-grid view."""

    date: str
    subscription_id: int
    name: str
    amount: float
    color: str
    kind: SubscriptionKind
    account_id: Optional[int] = None
    to_account_id: Optional[int] = None
    # From the posting log: null while the date is still to come or unhandled.
    status: Optional[PostingStatus] = None


class SubscriptionPostingOut(BaseModel):
    """One handled occurrence in a scheduled item's posting log."""

    subscription_id: int
    date: str
    status: PostingStatus
    # The transaction a plain posting created, or the transfer's shared id —
    # both null when skipped (or once the user deleted what was posted).
    transaction_id: Optional[int] = None
    transfer_id: Optional[str] = None


class PostDueOut(BaseModel):
    posted: int


class NetWorthPointOut(BaseModel):
    date: str
    value: float


# ─── Envelope budget (read API) ───────────────────────────────────────────────
# Money is exposed as pounds (floats). `budgeted` and income `amount` are monthly
# figures; `spent` is the current month's actual, converted to the base currency.


class BudgetIncomeOut(BaseModel):
    id: int
    label: str
    amount: float
    sort_order: int


class BudgetEnvelopeOut(BaseModel):
    id: int
    group_id: int
    label: str
    category: str
    budgeted: float
    sort_order: int


class BudgetEnvelopeDetailOut(BudgetEnvelopeOut):
    """An envelope plus its live, current-month `spent` — used by
    `GET /api/budget`. The bare `BudgetEnvelopeOut` is what envelope CRUD
    returns."""

    spent: float


class BudgetGroupOut(BaseModel):
    id: int
    name: str
    color: str
    flexible: bool
    sort_order: int


class BudgetGroupDetailOut(BudgetGroupOut):
    """A group plus its envelopes (with live spent) — used by `GET /api/budget`.
    The bare `BudgetGroupOut` is what the group CRUD endpoints return."""

    envelopes: list[BudgetEnvelopeDetailOut]


class BudgetHistoryPoint(BaseModel):
    month: str  # "YYYY-MM"
    budgeted: float  # current total allocation (flat reference, not a snapshot)
    spent: float  # that month's spend across enveloped categories, in base currency


class ApplyWhatIfOut(BaseModel):
    """The envelope Apply to Budget created and the envelopes it reduced."""

    envelope: BudgetEnvelopeOut
    reduced: list[BudgetEnvelopeOut]


class BudgetOut(BaseModel):
    incomes: list[BudgetIncomeOut]
    groups: list[BudgetGroupDetailOut]
    history: list[BudgetHistoryPoint]
    base_currency: str
    missing_rates: list[str]


class CashflowMonthOut(BaseModel):
    month: str  # "YYYY-MM"
    income: float
    spend: float


class CashflowBaselineOut(BaseModel):
    months_used: int
    avg_income: float
    avg_spend: float
    avg_surplus: float
    months: list[CashflowMonthOut]
    base_currency: str
    missing_rates: list[str]


class CategoryIn(_In):
    name: Annotated[str, Field(min_length=1, max_length=100)]

    @field_validator("name")
    @classmethod
    def _strip_name(cls, v: str) -> str:
        """Trim surrounding whitespace and reject a name that is blank once
        trimmed."""
        v = v.strip()
        if not v:
            raise ValueError("Category name must not be blank")
        return v


class CustomCategoryOut(BaseModel):
    id: int
    name: str


class CategoriesOut(BaseModel):
    defaults: list[str]
    custom: list[CustomCategoryOut]


# Projection responses include keys like "1yr" / "2yr" / "5yr" that aren't valid
# Python identifiers; FastAPI handles them fine via a plain dict return type.


class TokenCreate(_In):
    name: Annotated[str, Field(min_length=1, max_length=100)]


class TokenOut(BaseModel):
    id: int
    name: str
    created_at: str
    last_used_at: Optional[str] = None


class TokenCreatedOut(TokenOut):
    """`TokenOut` plus the raw token value, returned once on creation only —
    it is never recoverable afterwards since only its hash is stored."""

    token: str
