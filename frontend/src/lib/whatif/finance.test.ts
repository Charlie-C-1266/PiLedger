import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  fmtPence,
  fmtPenceIfAny,
  num,
  monthsToSave,
  contributionForGoal,
  paymentForFinance,
  addMonths,
  addMonthsShort,
  monthYearFromMonths,
  monthsFromMonthYear,
  formatMonthYearDraft,
  goalMonthsCeiling,
  LATEST_GOAL_YEAR,
} from "./finance";

describe("num", () => {
  it("passes through positive finite numbers", () => {
    expect(num(150)).toBe(150);
    expect(num("150")).toBe(150);
  });

  it("floors zero, negative, and non-numeric input to 0", () => {
    expect(num(0)).toBe(0);
    expect(num(-50)).toBe(0);
    expect(num("")).toBe(0);
    expect(num("abc")).toBe(0);
    expect(num(Infinity)).toBe(0);
  });
});

describe("fmtPence", () => {
  it("formats GBP to the penny", () => {
    expect(fmtPence(1234.5)).toBe("£1,234.50");
    expect(fmtPence(0)).toBe("£0.00");
    expect(fmtPence(2993.304)).toBe("£2,993.30");
  });

  it("treats falsy input as £0.00", () => {
    expect(fmtPence(Number("not-a-number"))).toBe("£0.00");
  });
});

describe("fmtPenceIfAny", () => {
  it("shows the pence when there are any", () => {
    expect(fmtPenceIfAny(150.5)).toBe("£150.50");
    expect(fmtPenceIfAny(99.5)).toBe("£99.50");
    expect(fmtPenceIfAny(0.4)).toBe("£0.40");
    expect(fmtPenceIfAny(0.01)).toBe("£0.01");
  });

  it("keeps the thousands separator", () => {
    expect(fmtPenceIfAny(1234.56)).toBe("£1,234.56");
    expect(fmtPenceIfAny(1200)).toBe("£1,200");
  });

  it("drops a whole-pound amount's .00", () => {
    expect(fmtPenceIfAny(0)).toBe("£0");
    expect(fmtPenceIfAny(1)).toBe("£1");
    expect(fmtPenceIfAny(123456)).toBe("£123,456");
    // Written with explicit pence, the same figure still reads as whole pounds.
    expect(fmtPenceIfAny(150.0)).toBe("£150");
  });

  it("agrees with fmtPence to the penny for every amount", () => {
    // The guarantee the formatter exists for (#318): the digits come from
    // fmtPence itself, so a caption can never name a different figure from
    // the payslip line beside it. Only a trailing ".00" may differ.
    for (const amount of [
      0, 0.004, 0.01, 0.4, 99.5, 150, 150.5, 150.505, 150.995, 1234.56, 99999.99,
    ]) {
      expect(`${fmtPenceIfAny(amount)}.00`.replace(/(\.\d\d)\.00$/, "$1"), `£${amount}`).toBe(
        fmtPence(amount),
      );
    }
  });

  it("treats falsy input as £0", () => {
    expect(fmtPenceIfAny(Number("not-a-number"))).toBe("£0");
    expect(fmtPenceIfAny(0)).toBe("£0");
  });
});

/** The balance after `months` contributions, compounding monthly — the same steps monthsToSave takes. */
function balanceAfter(months: number, contribution: number, annualRatePct: number): number {
  const i = annualRatePct / 100 / 12;
  let bal = 0;
  for (let k = 0; k < months; k++) bal = bal * (1 + i) + contribution;
  return bal;
}

describe("monthsToSave", () => {
  it("is 0 when there is nothing to save for", () => {
    expect(monthsToSave(0, 100, 0)).toBe(0);
    expect(monthsToSave(-100, 100, 0)).toBe(0);
  });

  it("is Infinity when the contribution cannot make progress", () => {
    expect(monthsToSave(1000, 0, 0)).toBe(Infinity);
    expect(monthsToSave(1000, -10, 0)).toBe(Infinity);
  });

  it("reaches the target in the expected number of whole months at 0% interest", () => {
    // £100/mo needs exactly 12 months to reach £1200 with no interest.
    expect(monthsToSave(1200, 100, 0)).toBe(12);
  });

  it("reaches the target faster when interest is applied", () => {
    const noInterest = monthsToSave(5000, 100, 0);
    const withInterest = monthsToSave(5000, 100, 6);
    expect(withInterest).toBeLessThanOrEqual(noInterest);
  });

  it('caps out at "never" (Infinity) beyond 600 months', () => {
    expect(monthsToSave(1_000_000_000, 1, 0)).toBe(Infinity);
  });

  it("is 1 when a single contribution meets the target outright", () => {
    expect(monthsToSave(100, 100, 0)).toBe(1);
    expect(monthsToSave(100, 250, 5)).toBe(1);
  });

  it("counts a plan that finishes in exactly month 600, and only a later one as never (#381)", () => {
    expect(monthsToSave(599, 1, 0)).toBe(599);
    expect(monthsToSave(600, 1, 0)).toBe(600);
    expect(monthsToSave(601, 1, 0)).toBe(Infinity);
  });

  it("holds the 600-month boundary with interest too (#381)", () => {
    // The balance after exactly 600 months of £10 at 3% APR, built the same
    // way monthsToSave builds it, so the comparison is exact rather than
    // depending on the annuity formula's rounding.
    expect(balanceAfter(600, 10, 3)).toBeGreaterThan(6000);
    expect(monthsToSave(balanceAfter(600, 10, 3), 10, 3)).toBe(600);
    expect(monthsToSave(balanceAfter(600, 10, 3) + 0.01, 10, 3)).toBe(Infinity);
    expect(monthsToSave(balanceAfter(599, 10, 3), 10, 3)).toBe(599);
  });
});

describe("contributionForGoal", () => {
  it("is 0 when there is nothing to save for", () => {
    expect(contributionForGoal(0, 12, 5)).toBe(0);
  });

  it("divides evenly at 0% interest", () => {
    expect(contributionForGoal(1200, 12, 0)).toBeCloseTo(100, 6);
  });

  it("produces a contribution that actually reaches the target in n months when compounded", () => {
    const target = 5000;
    const n = 24;
    const rate = 4;
    const contribution = contributionForGoal(target, n, rate);
    const i = rate / 100 / 12;
    let bal = 0;
    for (let month = 0; month < n; month++) {
      bal = bal * (1 + i) + contribution;
    }
    expect(bal).toBeCloseTo(target, 4);
  });

  it("treats n < 1 the same as n = 1", () => {
    expect(contributionForGoal(1200, 0, 0)).toBe(contributionForGoal(1200, 1, 0));
  });
});

describe("paymentForFinance", () => {
  it("is 0 when there is nothing to finance", () => {
    expect(paymentForFinance(0, 12, 5)).toBe(0);
  });

  it("divides evenly at 0% interest", () => {
    expect(paymentForFinance(1200, 12, 0)).toBeCloseTo(100, 6);
  });

  it("produces a payment that fully amortises the principal over n months when compounded", () => {
    const principal = 10_000;
    const n = 36;
    const rate = 9;
    const payment = paymentForFinance(principal, n, rate);
    const i = rate / 100 / 12;
    let bal = principal;
    for (let month = 0; month < n; month++) {
      bal = bal * (1 + i) - payment;
    }
    expect(bal).toBeCloseTo(0, 4);
  });
});

describe("date helpers (anchored to the real current date)", () => {
  beforeEach(() => {
    // Mid-month on purpose, to prove the helpers normalise to the 1st.
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 15)); // 15 July 2026
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("addMonths(0) resolves to the current month/year", () => {
    expect(addMonths(0)).toBe("July 2026");
  });

  it("addMonths(n) rolls forward across year boundaries", () => {
    expect(addMonths(6)).toBe("January 2027");
  });

  it("addMonthsShort abbreviates the month the UK way, rolling forward the same as addMonths", () => {
    expect(addMonthsShort(0)).toBe("Jul 2026");
    expect(addMonthsShort(5)).toBe("Dec 2026");
    expect(addMonthsShort(6)).toBe("Jan 2027");
  });

  it("addMonthsShort names the same month as addMonths, every month of the year", () => {
    // Whatever the abbreviation ("Sept" in UK English, not the US "Sep"), it
    // is the start of the full name, and the year is the same.
    for (let n = 0; n < 12; n++) {
      const [month, year] = addMonthsShort(n).split(" ");
      expect(addMonths(n).startsWith(month), `${addMonthsShort(n)} vs ${addMonths(n)}`).toBe(true);
      expect(addMonths(n).endsWith(` ${year}`)).toBe(true);
    }
  });

  it("monthYearFromMonths(0) resolves to the current MM-YYYY", () => {
    expect(monthYearFromMonths(0)).toBe("07-2026");
  });

  it("monthYearFromMonths and monthsFromMonthYear round-trip for future months", () => {
    for (const n of [1, 6, 13, 24]) {
      expect(monthsFromMonthYear(monthYearFromMonths(n))).toBe(n);
    }
  });

  it("monthYearFromMonths and monthsFromMonthYear round-trip across the December→January boundary", () => {
    // From July 2026: +5 lands on December 2026, +6 rolls into January 2027.
    expect(monthYearFromMonths(5)).toBe("12-2026");
    expect(monthYearFromMonths(6)).toBe("01-2027");
    expect(monthsFromMonthYear("12-2026")).toBe(5);
    expect(monthsFromMonthYear("01-2027")).toBe(6);
  });

  it("goalMonthsCeiling is December of the last year the field can show", () => {
    const ceiling = goalMonthsCeiling();
    // From July 2026: (9999 - 2026) * 12 + (12 - 7).
    expect(ceiling).toBe(95681);
    expect(monthYearFromMonths(ceiling)).toBe(`12-${LATEST_GOAL_YEAR}`);
    expect(addMonths(ceiling)).toBe(`December ${LATEST_GOAL_YEAR}`);
    // It round-trips, so it really is a date the goal-date field can hold.
    expect(monthsFromMonthYear(monthYearFromMonths(ceiling))).toBe(ceiling);
  });

  it("goalMonthsCeiling is the last month that renders — one past it does not", () => {
    // Why the ceiling is where it is: the next month rolls the year to 10000,
    // which monthYearFromMonths writes as a five-digit year the MM-YYYY field
    // cannot show, and far enough out the Date overflows altogether.
    expect(monthYearFromMonths(goalMonthsCeiling() + 1)).toBe("01-10000");
    expect(monthsFromMonthYear("01-10000")).toBeNull();
    expect(addMonths(1e7)).toBe("Invalid Date");
    expect(monthYearFromMonths(1e7)).toBe("NaN-NaN");
  });

  it("goalMonthsCeiling counts from today, falling by one each month", () => {
    const july = goalMonthsCeiling();
    vi.setSystemTime(new Date(2026, 7, 15)); // August 2026
    expect(goalMonthsCeiling()).toBe(july - 1);
    vi.setSystemTime(new Date(2027, 6, 15)); // a year on
    expect(goalMonthsCeiling()).toBe(july - 12);
  });

  it("monthsFromMonthYear does not clamp — it can return 0 or negative", () => {
    expect(monthsFromMonthYear("07-2026")).toBe(0);
    expect(monthsFromMonthYear("01-2025")).toBeLessThan(0);
  });

  it("monthsFromMonthYear returns null for anything that is not a fully valid MM-YYYY date", () => {
    expect(monthsFromMonthYear("")).toBeNull();
    expect(monthsFromMonthYear("08-202")).toBeNull();
    expect(monthsFromMonthYear("13-2026")).toBeNull();
    expect(monthsFromMonthYear("00-2026")).toBeNull();
    expect(monthsFromMonthYear("08")).toBeNull();
    expect(monthsFromMonthYear("not a date")).toBeNull();
  });
});

describe("formatMonthYearDraft", () => {
  it("keeps a single-digit month un-hyphenated", () => {
    expect(formatMonthYearDraft("")).toBe("");
    expect(formatMonthYearDraft("0")).toBe("0");
  });

  it("inserts the hyphen as soon as the two-digit month is complete", () => {
    expect(formatMonthYearDraft("08")).toBe("08-");
    expect(formatMonthYearDraft("083")).toBe("08-3");
    expect(formatMonthYearDraft("082026")).toBe("08-2026");
  });

  it("strips letters, spaces, and stray separators, keeping digit order", () => {
    expect(formatMonthYearDraft("08/2026")).toBe("08-2026");
    expect(formatMonthYearDraft("1a2/2027xy")).toBe("12-2027");
    expect(formatMonthYearDraft("not a date")).toBe("");
  });

  it("caps at six digits (MMYYYY), dropping any overflow", () => {
    expect(formatMonthYearDraft("12202699")).toBe("12-2026");
  });

  it("is idempotent on an already-formatted value", () => {
    expect(formatMonthYearDraft("08-2026")).toBe("08-2026");
  });

  // #419: a single-digit month closed off with a separator is the natural way
  // to write January. Before the zero-padding, stripping the separator ran the
  // year's first digit into the month ("1/2027" -> "12-027"), which is an
  // incomplete draft: monthYearError says nothing about it and MonthYearInput
  // reverts it on blur, so the date was thrown away in silence.
  it.each([
    ["1/2027", "01-2027"],
    ["1-2027", "01-2027"],
    ["1 2027", "01-2027"],
    ["1.2027", "01-2027"],
    ["3-2028", "03-2028"],
    ["9/2026", "09-2026"],
  ])("zero-pads a single-digit month: %s -> %s", (raw, masked) => {
    expect(formatMonthYearDraft(raw)).toBe(masked);
  });

  it("zero-pads a single-digit month that is still being typed", () => {
    expect(formatMonthYearDraft("9/")).toBe("09-");
    expect(formatMonthYearDraft("1-")).toBe("01-");
  });

  it("zero-pads through leading whitespace and past trailing text", () => {
    expect(formatMonthYearDraft("  1/2027")).toBe("01-2027");
    expect(formatMonthYearDraft("\t1/2027")).toBe("01-2027");
    // A pasted date with words after it, e.g. from an email.
    expect(formatMonthYearDraft("1/2027 at the latest")).toBe("01-2027");
  });

  it("leaves a two-digit month alone, padded or not", () => {
    expect(formatMonthYearDraft("12/2027")).toBe("12-2027");
    expect(formatMonthYearDraft("01/2027")).toBe("01-2027");
    expect(formatMonthYearDraft("10-2027")).toBe("10-2027");
  });

  it("leaves mid-typing digits alone, with no separator to close the month", () => {
    expect(formatMonthYearDraft("1")).toBe("1");
    expect(formatMonthYearDraft("12")).toBe("12-");
    expect(formatMonthYearDraft("122027")).toBe("12-2027");
  });

  it("still reads a letter as noise, not as the end of the month", () => {
    // The separator is what says "the month is finished"; a letter doesn't.
    expect(formatMonthYearDraft("1a2/2027xy")).toBe("12-2027");
  });

  it("pads a zero month too, so the out-of-range message can report it", () => {
    // "00-2027" is a complete draft, so monthYearError flags it rather than
    // leaving an incomplete "02-027" that says nothing.
    expect(formatMonthYearDraft("0/2027")).toBe("00-2027");
    // A complete draft, so monthYearError has something to judge — see
    // MonthYearInput.test.tsx for the message itself.
    expect(monthsFromMonthYear("00-2027")).toBeNull();
  });

  it("parses to the month the user meant, not a month short of a year", () => {
    // Derived from today rather than hard-coded, so the test can't rot: the
    // first upcoming month whose number is a single digit.
    const offset =
      [1, 2, 3, 4, 5, 6, 7, 8, 9].find((n) => monthYearFromMonths(n).startsWith("0")) ?? 0;
    expect(offset).toBeGreaterThan(0);
    const padded = monthYearFromMonths(offset);
    const typed = `${Number(padded.slice(0, 2))}/${padded.slice(3)}`;

    expect(formatMonthYearDraft(typed)).toBe(padded);
    expect(monthsFromMonthYear(formatMonthYearDraft(typed))).toBe(offset);
  });
});
