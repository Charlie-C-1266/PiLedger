import { describe, it, expect } from "vitest";
import { DEFAULT_SALARY_PANEL, salaryNeeded, takeHomeText } from "./salaryNeeded";
import { grossFromNet, monthlyTakeHomeFromGross } from "./tax/salary";
import { payProfileOf } from "./tax/payProfile";
import { CURRENT_TAX_YEAR } from "./tax/taxYears";

const YEAR = CURRENT_TAX_YEAR;

describe("takeHomeText", () => {
  it("uses the Budget's income until a take-home is typed", () => {
    expect(takeHomeText(DEFAULT_SALARY_PANEL, 2500)).toBe("2500");
    expect(takeHomeText({ ...DEFAULT_SALARY_PANEL, takeHome: "1800" }, 2500)).toBe("1800");
    expect(takeHomeText({ ...DEFAULT_SALARY_PANEL, takeHome: "" }, 2500)).toBe("");
    expect(takeHomeText(DEFAULT_SALARY_PANEL, 0)).toBe("");
  });
});

describe("salaryNeeded", () => {
  it("is null until there's pay to work from, or with no monthly cost", () => {
    expect(salaryNeeded(100, DEFAULT_SALARY_PANEL, 0)).toBeNull();
    expect(salaryNeeded(0, DEFAULT_SALARY_PANEL, 2500)).toBeNull();
    expect(salaryNeeded(100, { ...DEFAULT_SALARY_PANEL, takeHomeMode: "salary" }, 2500)).toBeNull();
  });

  it("works from the Budget's take-home: the cost more a month, and the gross behind it", () => {
    const r = salaryNeeded(100, DEFAULT_SALARY_PANEL, 2500)!;
    const now = grossFromNet(2500 * 12, YEAR);
    const needed = grossFromNet(2600 * 12, YEAR);
    expect(r.takeHomeMonthlyMore).toBe(100);
    expect(r.requiredGross).toBeCloseTo(needed, 2);
    expect(r.grossAnnualMore).toBeCloseTo(needed - now, 2);
    // Tax and NI come off any rise, so it takes more than 12 × £100 of salary.
    expect(r.grossAnnualMore!).toBeGreaterThan(1200);
    expect(r.profileText).toBe("no student loan or pension");
    expect(r.taxYearLabel).toBe(YEAR.label);
  });

  it("works from a typed annual salary", () => {
    const state = {
      ...DEFAULT_SALARY_PANEL,
      takeHomeMode: "salary" as const,
      grossSalary: "40000",
    };
    const r = salaryNeeded(100, state, 2500)!;
    const needed = grossFromNet((monthlyTakeHomeFromGross(40000, YEAR) + 100) * 12, YEAR);
    expect(r.grossAnnualMore).toBeCloseTo(needed - 40000, 2);
  });

  it("takes a student loan and pension into account", () => {
    const state = {
      ...DEFAULT_SALARY_PANEL,
      takeHomeMode: "salary" as const,
      grossSalary: "40000",
      studentPlan: "plan2" as const,
      pensionArrangement: "netpay" as const,
    };
    const plain = salaryNeeded(
      100,
      { ...state, studentPlan: "none", pensionArrangement: "none" },
      0,
    )!;
    const r = salaryNeeded(100, state, 0)!;
    const profile = payProfileOf(state);
    const needed = grossFromNet(
      (monthlyTakeHomeFromGross(40000, YEAR, profile) + 100) * 12,
      YEAR,
      profile,
    );
    expect(r.grossAnnualMore).toBeCloseTo(needed - 40000, 2);
    // A loan repayment comes off the rise too, so it takes more salary.
    expect(r.grossAnnualMore!).toBeGreaterThan(plain.grossAnnualMore!);
    expect(r.profileText).toBe("Plan 2 student loan, 5% net pay pension");
  });

  it("quotes the taper only when the salary needed is in it", () => {
    expect(salaryNeeded(100, DEFAULT_SALARY_PANEL, 2500)!.taperSalaryPerTakeHome).toBeNull();
    const state = {
      ...DEFAULT_SALARY_PANEL,
      takeHomeMode: "salary" as const,
      grossSalary: "105000",
    };
    const r = salaryNeeded(100, state, 0)!;
    // 40% tax plus 20% from the allowance withdrawn, plus 2% NI: 38p kept per £1.
    expect(r.taperSalaryPerTakeHome).toBeCloseTo(1 / 0.38, 2);
  });
});
