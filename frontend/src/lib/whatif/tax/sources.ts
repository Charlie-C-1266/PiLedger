// The GOV.UK and HMRC pages behind the salary panel's figures, ported from
// caniaffordthat's sources list (a3fc84e) and narrowed to the tax, National
// Insurance, student loan and pension rules the salary engine uses. The
// MoneyHelper and Halifax affordability pages are left out: they only backed
// the verdict bands, which PiLedger doesn't have.

export interface Source {
  label: string;
  url: string;
  /** Which figure or rule in the salary panel this page backs. */
  usedFor: string;
}

export const SALARY_SOURCES: readonly Source[] = [
  {
    label: "GOV.UK — Income Tax rates and personal allowances",
    url: "https://www.gov.uk/income-tax-rates",
    usedFor:
      "The £12,570 personal allowance (tapered over £100,000) and the 20%, 40% and 45% bands for England, Wales and Northern Ireland.",
  },
  {
    label: "GOV.UK — National Insurance rates and categories",
    url: "https://www.gov.uk/national-insurance-rates-letters",
    usedFor: "Employee (Class 1) National Insurance: 8% between £12,570 and £50,270, 2% above.",
  },
  {
    label: "GOV.UK — Repaying your student loan: how much you repay",
    url: "https://www.gov.uk/repaying-your-student-loan/what-you-pay",
    usedFor: "Student loan repayment thresholds and rates for each plan and the Postgraduate Loan.",
  },
  {
    label: "GOV.UK — Which repayment plan you're on",
    url: "https://www.gov.uk/repaying-your-student-loan/which-repayment-plan-you-are-on",
    usedFor: "Which plan applies: where and when you applied for funding, not where you live now.",
  },
  {
    label: "GOV.UK — Student loan and postgraduate loan repayment guidance for employers",
    url: "https://www.gov.uk/guidance/special-rules-for-student-loans",
    usedFor:
      "Repayments are worked out on the same pay as National Insurance, rounded down to the pound.",
  },
  {
    label: "HMRC — National Insurance Manual: pension contributions (NIM02365)",
    url: "https://www.gov.uk/hmrc-internal-manuals/national-insurance-manual/nim02365",
    usedFor: "A net pay pension lowers income tax but not National Insurance.",
  },
  {
    label: "GOV.UK — Salary sacrifice and the effects on PAYE",
    url: "https://www.gov.uk/guidance/salary-sacrifice-and-the-effects-on-paye",
    usedFor:
      "Salary sacrifice lowers the pay that income tax and National Insurance are charged on.",
  },
  {
    label: "GOV.UK — Workplace pensions: managing your pension",
    url: "https://www.gov.uk/workplace-pensions/managing-your-pension",
    usedFor: "How a net pay pension comes out of pay before income tax.",
  },
];
