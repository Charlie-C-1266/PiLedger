// What the salary panel asks about the user's pay. In caniaffordthat these
// fields lived on the calculator's whole form state (`src/state/types.ts`);
// here they are the panel's own, so the tax engine depends on nothing outside
// this folder. Text fields hold what the input holds (a string), as they did
// there, and are parsed with `num` where they're used.

/** Whether a pension is a percentage of salary or a fixed amount each month. */
export type RateMode = "percent" | "amount";

/** How take-home pay is given: typed directly, or worked out from an annual gross salary. */
export type TakeHomeMode = "takehome" | "salary";

/**
 * An undergraduate student loan repayment plan. Which one applies depends on
 * where and when the borrower applied for funding, not where they now live or
 * pay tax, so a Plan 4 borrower on rest-of-UK tax bands is an ordinary case.
 */
export type StudentLoanPlan = "plan1" | "plan2" | "plan4" | "plan5";

/**
 * How a workplace pension contribution comes out of pay. `sacrifice` lowers
 * the salary itself, before tax, NI and student loans. `netpay` comes off
 * before income tax but after NI. `ras` (relief at source) comes off after
 * tax and NI, and the provider adds basic-rate relief on top.
 */
export type PensionArrangement = "sacrifice" | "netpay" | "ras";

/** The salary panel's inputs. */
export interface PayInputs {
  /** Monthly take-home pay as typed, in take-home mode. */
  takeHome: string;
  takeHomeMode: TakeHomeMode;
  /** Salary mode only: the annual gross salary as typed. */
  grossSalary: string;
  studentPlan: StudentLoanPlan | "none";
  /** True when repaying a Postgraduate Loan, on top of any undergraduate plan. */
  postgradLoan: boolean;
  /** How a workplace pension is paid, or `'none'`. Never assumed: a wrong one would give a wrong take-home. */
  pensionArrangement: PensionArrangement | "none";
  pensionMode: RateMode;
  /** `pensionMode === 'percent'`: the scheme's rate, as a percentage of the whole salary. */
  pensionPercent: number;
  /** `pensionMode === 'amount'`: what leaves the payslip each month, as typed. */
  pensionMonthlyAmount: string;
}

/** Nothing typed, no loan and no pension. */
export const DEFAULT_PAY_INPUTS: PayInputs = {
  takeHome: "",
  takeHomeMode: "takehome",
  grossSalary: "",
  studentPlan: "none",
  postgradLoan: false,
  pensionArrangement: "none",
  pensionMode: "percent",
  pensionPercent: 5,
  pensionMonthlyAmount: "",
};
