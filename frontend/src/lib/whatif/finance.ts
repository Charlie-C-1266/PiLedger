// Pure, framework-agnostic money and month formulas for the What if screen,
// ported from caniaffordthat's `src/lib/calculations.ts` (commit a3fc84e).
// Amounts are plain pounds here; scenario.ts converts to and from PiLedger's
// integer pence at the boundary. The date helpers anchor to the real current
// date, in the browser's local time. Comments that mention shared links or
// `#NNN` issues refer to caniaffordthat.

/** Formats a sum of money to the penny (£1,234.56), for figures meant to be checked against a payslip. NaN reads as £0.00. */
export function fmtPence(n: number): string {
  return (n || 0).toLocaleString("en-GB", {
    style: "currency",
    currency: "GBP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Formats a sum to the penny, but drops a trailing `.00` so a whole-pound
 * figure reads as `£150` rather than `£150.00`.
 *
 * For a figure that sits beside a payslip line. The digits come straight from
 * `fmtPence`, so the two can never show different amounts for the same money
 * — which is what went wrong in #318, where `fmt`'s whole-pound rounding made
 * a caption read `£151/month` above a `−£150.50` PENSION line, and `£0/month`
 * above one taking 40p. Whole pounds keep the shorter wording the captions
 * already used. NaN reads as `£0`.
 */
export function fmtPenceIfAny(n: number): string {
  const withPence = fmtPence(n);
  return withPence.endsWith(".00") ? withPence.slice(0, -".00".length) : withPence;
}

/** Parses a form field's value, treating anything non-positive or non-finite as 0. */
export function num(v: number | string): number {
  const n = Number(v);
  return isFinite(n) && n > 0 ? n : 0;
}

/**
 * Months to reach `target` saving `contribution` per month, compounding
 * monthly at `annualRatePct` APR. A plan that reaches the target in month 600
 * or sooner returns that month — month 600 itself included. `Infinity`
 * ("never") is only for a balance still short of the target after 600 months,
 * and `0` is for an already-met target.
 */
export function monthsToSave(target: number, contribution: number, annualRatePct: number): number {
  if (target <= 0) return 0;
  if (contribution <= 0) return Infinity;
  const i = annualRatePct / 100 / 12;
  let n = 0;
  let bal = 0;
  while (bal < target && n < 600) {
    n++;
    bal = bal * (1 + i) + contribution;
  }
  // Judged on the balance rather than the month count: the loop also stops at
  // month 600 when that is exactly the month the target is met, and the old
  // `n >= 600` test reported that plan as never reachable (#381).
  return bal >= target ? n : Infinity;
}

/**
 * Monthly contribution required to reach `target` in exactly `n` months
 * (floored at 1), via the annuity formula at `annualRatePct` APR.
 */
export function contributionForGoal(target: number, n: number, annualRatePct: number): number {
  if (target <= 0) return 0;
  n = Math.max(1, n);
  const i = annualRatePct / 100 / 12;
  if (i === 0) return target / n;
  return (target * i) / (Math.pow(1 + i, n) - 1);
}

/**
 * Monthly payment to amortise `principal` over `n` months (floored at 1) at
 * `annualRatePct` APR, via the standard loan amortisation formula.
 */
export function paymentForFinance(principal: number, n: number, annualRatePct: number): number {
  if (principal <= 0) return 0;
  n = Math.max(1, n);
  const i = annualRatePct / 100 / 12;
  if (i === 0) return principal / n;
  return (principal * i) / (1 - Math.pow(1 + i, -n));
}

/** Midnight on the 1st of the current month — the anchor all the date helpers below count months from. */
function startOfCurrentMonth(): Date {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** The month `n` months from now, written out in UK English with the month as long or short as asked. */
function monthLabel(n: number, month: "long" | "short"): string {
  const d = startOfCurrentMonth();
  d.setMonth(d.getMonth() + n);
  return d.toLocaleDateString("en-GB", { month, year: "numeric" });
}

/** "Month Year" label for `n` months from now, e.g. "September 2027". */
export function addMonths(n: number): string {
  return monthLabel(n, "long");
}

/**
 * The same month with its name abbreviated, as UK English abbreviates it:
 * "Dec 2026", "Sept 2027". For the result's projection table, whose date
 * column has to fit a 320px phone (#397) — "December 2026" was what pushed
 * its last column out of view.
 */
export function addMonthsShort(n: number): string {
  return monthLabel(n, "short");
}

/**
 * "MM-YYYY" for `n` months from now, e.g. "08-2026" — used by the goal-date
 * field instead of a native `<input type="month">`, which clamps/snaps back
 * to a fallback value the moment the field is cleared or made temporarily
 * invalid while typing.
 */
export function monthYearFromMonths(n: number): string {
  const d = startOfCurrentMonth();
  d.setMonth(d.getMonth() + n);
  return `${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`;
}

/**
 * A month written as one digit and then closed off with a separator — `1/`,
 * `1-`, `1.` or `1 `, the natural way to write January. The separator is what
 * makes it unambiguous: it says the month is finished, so the digit is a whole
 * month and not the first half of one (`12`). A letter doesn't say that, which
 * is why noise like `1a2/2027` is still read as `12-2027` (#419).
 */
const SINGLE_DIGIT_MONTH = /^\s*\d[-.\s/]/;

/**
 * Masks free text to the "MM-YYYY" shape as it's typed: keeps only digits (at
 * most MMYYYY), and inserts the hyphen as soon as the two-digit month is
 * complete. Drops letters, stray separators, and overflow digits, so the
 * goal-date field can only ever hold MM-YYYY-shaped input — range validity is
 * a separate concern (see `monthsFromMonthYear`). Callers should suppress the
 * trailing hyphen while the user is deleting so it isn't sticky to backspace.
 *
 * A single-digit month closed off with a separator is zero-padded first
 * (#419). Without that, stripping the separators ran the year's first digit
 * into the month: `1/2027` masked to `12-027`, an incomplete draft that
 * `monthYearError` says nothing about and `MonthYearInput` silently reverts on
 * blur, so the date the user typed was lost without a word.
 */
export function formatMonthYearDraft(raw: string): string {
  // Prepending the zero to the whole match is enough: the separator (and any
  // leading whitespace) is stripped on the next line, leaving "01" in front.
  const padded = raw.replace(SINGLE_DIGIT_MONTH, (match) => `0${match}`);
  const digits = padded.replace(/\D/g, "").slice(0, 6);
  if (digits.length < 2) return digits;
  return `${digits.slice(0, 2)}-${digits.slice(2)}`;
}

/**
 * Parses "MM-YYYY" into months from now. Returns null (not a clamped
 * fallback) for anything that isn't a fully valid month/year, so callers can
 * tell "still being typed" apart from "a real date" and decide what to do,
 * rather than silently coercing bad input into NaN.
 */
export function monthsFromMonthYear(value: string): number | null {
  const match = /^(\d{1,2})-(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const month = Number(match[1]);
  const year = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return monthsUntil(year, month);
}

/** Months from the current month to an already-validated month/year. */
function monthsUntil(year: number, month: number): number {
  const now = startOfCurrentMonth();
  return (year - now.getFullYear()) * 12 + (month - (now.getMonth() + 1));
}

/**
 * The last year the goal-date field can express. `formatMonthYearDraft` keeps
 * at most six digits (MMYYYY) and `monthsFromMonthYear` only parses a
 * four-digit year, so December 9999 is as far ahead as the field goes.
 */
export const LATEST_GOAL_YEAR = 9999;

/**
 * How many months from now December 9999 is — the ceiling a `goalMonths` from
 * a shared link is held to (#336). Beyond it `addMonths` returns "Invalid
 * Date" and `monthYearFromMonths` returns "NaN-NaN", because the underlying
 * `Date` overflows; and well before that the figure names a year the
 * goal-date field could not show.
 *
 * A function, not a constant, because it counts from *today*: frozen at
 * import, a tab left open across a month boundary would hold the wrong
 * ceiling. It is recomputed on each hydration, which costs nothing.
 */
export function goalMonthsCeiling(): number {
  return monthsUntil(LATEST_GOAL_YEAR, 12);
}

/** A draft the user has finished typing: both digits of the month and all four of the year. */
const COMPLETE_DRAFT = /^\d{2}-\d{4}$/;

/**
 * Why a complete draft was rejected, or `null` if there's nothing to say.
 *
 * Derived from the draft rather than stored, which is what makes the message
 * clear itself everywhere it has to (#287): on blur the draft snaps back to a
 * valid date, an external change (e.g. "Start over") resets it, and correcting
 * the date re-derives to `null` — none of which needs its own bookkeeping.
 *
 * A partial draft is never flagged: `0`, `08-` and `08-20` are someone part-way
 * through typing, not a mistake, so only a complete MM-YYYY is judged.
 */
export function monthYearError(draft: string, minMonths: number): string | null {
  if (!COMPLETE_DRAFT.test(draft)) return null;

  const parsed = monthsFromMonthYear(draft);
  // Complete and four-digit, so the only thing `monthsFromMonthYear` can
  // reject it for is a month outside 01–12.
  if (parsed === null) return "Enter a month between 01 and 12.";
  if (parsed < minMonths) return `Pick a month from ${monthYearFromMonths(minMonths)} onwards.`;
  return null;
}
