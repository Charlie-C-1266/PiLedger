import { num } from "./finance";
import { DEFAULT_PAY_INPUTS, type PayInputs } from "./tax/payInputs";
import { describePayProfile, payProfileOf } from "./tax/payProfile";
import { currentPayOf, salaryFlip } from "./tax/reverse";
import { monthlyTakeHomeFromGross } from "./tax/salary";
import { CURRENT_TAX_YEAR } from "./tax/taxYears";

// The salary panel's figures: the take-home and gross salary it would take to
// cover a purchase's monthly cost without changing the Budget. The pay the
// user has now defaults to their Budget income as monthly take-home; they can
// type it, or an annual salary, plus a student loan and pension, in the panel.
// Nothing here is saved.

/** The panel's inputs. `takeHome` null means "use the Budget's income". */
export interface SalaryPanelState extends Omit<PayInputs, "takeHome"> {
  takeHome: string | null;
}

export const DEFAULT_SALARY_PANEL: SalaryPanelState = { ...DEFAULT_PAY_INPUTS, takeHome: null };

export interface SalaryNeeded {
  /** More take-home a month: the monthly cost. Pounds. */
  takeHomeMonthlyMore: number;
  /** More gross salary a year, or null when more than one salary gives the
   * user's take-home now, so there's no telling which is theirs. Pounds. */
  grossAnnualMore: number | null;
  /** The gross salary a year the plan needs. Pounds. */
  requiredGross: number;
  /** In the £100k personal-allowance taper: £ of salary per extra £1 of
   * take-home there, or null outside it (or when it can't be quoted). */
  taperSalaryPerTakeHome: number | null;
  /** "Plan 2 student loan, 5% net pay pension", as the assumptions put it. */
  profileText: string;
  taxYearLabel: string;
}

/** The take-home a month the panel works from, in pounds as typed (or the Budget's). */
export function takeHomeText(state: SalaryPanelState, budgetIncome: number): string {
  if (state.takeHome !== null) return state.takeHome;
  return budgetIncome > 0 ? String(Math.round(budgetIncome * 100) / 100) : "";
}

/**
 * What it would take to cover `monthlyCost` (pounds) on top of the user's pay
 * now. Null until there's pay to work from: a take-home above 0, or in
 * salary mode a salary above 0.
 */
export function salaryNeeded(
  monthlyCost: number,
  state: SalaryPanelState,
  budgetIncome: number,
): SalaryNeeded | null {
  // Salary mode waits for a salary: the engine would otherwise fall back to
  // the take-home, which isn't on screen in that mode.
  if (state.takeHomeMode === "salary" && num(state.grossSalary) <= 0) return null;
  const takeHome = takeHomeText(state, budgetIncome);
  const current = currentPayOf({ ...state, takeHome });
  const known = current.kind === "salary" ? current.grossAnnual > 0 : current.takeHomeMonthly > 0;
  if (!known || monthlyCost <= 0) return null;

  const profile = payProfileOf(state);
  const year = CURRENT_TAX_YEAR;
  const takeHomeNow =
    current.kind === "salary"
      ? monthlyTakeHomeFromGross(current.grossAnnual, year, profile)
      : num(takeHome);
  const flip = salaryFlip(takeHomeNow + monthlyCost, current, year, profile);
  return {
    takeHomeMonthlyMore: monthlyCost,
    grossAnnualMore: flip.grossGap,
    requiredGross: flip.requiredGross,
    taperSalaryPerTakeHome: flip.inTaperBand ? flip.salaryPerTakeHome : null,
    profileText: describePayProfile(profile),
    taxYearLabel: year.label,
  };
}
