import { useId, useState } from "react";
import SegmentedControl from "../SegmentedControl";
import { useMoney } from "../../privacy/useMoney";
import { isInvalidAmount } from "../../lib/whatif/form";
import { salaryNeeded, takeHomeText, type SalaryPanelState } from "../../lib/whatif/salaryNeeded";
import {
  OFFERED_PENSION_ARRANGEMENTS,
  PENSION_ARRANGEMENT_BLURBS,
  PENSION_ARRANGEMENT_LABELS,
  STUDENT_LOAN_PLANS,
  STUDENT_PLAN_LABELS,
} from "../../lib/whatif/tax/payProfile";
import type {
  PensionArrangement,
  RateMode,
  StudentLoanPlan,
  TakeHomeMode,
} from "../../lib/whatif/tax/payInputs";
import { SALARY_SOURCES } from "../../lib/whatif/tax/sources";
import card from "./Card.module.css";
import styles from "./Inputs.module.css";

const PAY_MODES: { value: TakeHomeMode; label: string }[] = [
  { value: "takehome", label: "Take-home a month" },
  { value: "salary", label: "Salary a year" },
];

const PENSION_MODES: { value: RateMode; label: string }[] = [
  { value: "percent", label: "% of salary" },
  { value: "amount", label: "£ a month" },
];

interface Props {
  state: SalaryPanelState;
  onChange: (patch: Partial<SalaryPanelState>) => void;
  /** The purchase's monthly cost, in pence. */
  monthlyCostPence: number;
  /** The Budget's monthly income, in pounds: the take-home used until one is typed. */
  budgetIncome: number;
  currency: string;
}

/**
 * Collapsed by default: how much more take-home, and roughly how much more
 * gross salary, would cover the monthly cost without changing the Budget.
 * Every assumption sits next to the figure, and the GOV.UK and HMRC pages
 * behind the tax rules are a click away. What's typed here stays on screen.
 */
export default function SalaryPanel({
  state,
  onChange,
  monthlyCostPence,
  budgetIncome,
  currency,
}: Props) {
  const { fmt } = useMoney();
  const [open, setOpen] = useState(false);
  const [showSources, setShowSources] = useState(false);
  const bodyId = useId();
  const sourcesId = useId();
  const payId = useId();
  const planId = useId();
  const pensionId = useId();
  const pensionValueId = useId();
  const whole = (pounds: number) => fmt(pounds, currency, { decimals: 0 });

  const payText =
    state.takeHomeMode === "takehome" ? takeHomeText(state, budgetIncome) : state.grossSalary;
  const result = salaryNeeded(monthlyCostPence / 100, state, budgetIncome);

  return (
    <section className={card.card} aria-labelledby="whatif-salary">
      <h2 id="whatif-salary" className={card.eyebrow}>
        <button
          type="button"
          className={card.disclosure}
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen(!open)}
        >
          Salary needed
          <span aria-hidden="true">{open ? "−" : "+"}</span>
        </button>
      </h2>

      {open && (
        <div id={bodyId} className={card.panelBody}>
          {result ? (
            <p className={card.fact} aria-live="polite">
              To cover this without changing your budget, you&rsquo;d need about{" "}
              <strong>{whole(result.takeHomeMonthlyMore)} more take-home a month</strong>
              {result.grossAnnualMore !== null ? (
                <>
                  , roughly <strong>{whole(result.grossAnnualMore)} more gross a year</strong>.
                </>
              ) : (
                <>
                  . The gross figure can&rsquo;t be pinned down, because more than one salary gives
                  your take-home now.
                </>
              )}
            </p>
          ) : (
            <p className={card.text}>Enter your pay to see the salary figures.</p>
          )}

          <div className={styles.field}>
            <span className={styles.label}>Your pay now</span>
            <SegmentedControl
              ariaLabel="Your pay now"
              options={PAY_MODES}
              value={state.takeHomeMode}
              onChange={(takeHomeMode) => onChange({ takeHomeMode })}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor={payId} className={styles.label}>
              {state.takeHomeMode === "takehome" ? "Take-home a month" : "Salary a year"}
            </label>
            <input
              id={payId}
              className={styles.input}
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              value={payText}
              aria-invalid={isInvalidAmount(payText) || undefined}
              onChange={(e) =>
                onChange(
                  state.takeHomeMode === "takehome"
                    ? { takeHome: e.target.value }
                    : { grossSalary: e.target.value },
                )
              }
            />
            {state.takeHomeMode === "takehome" && state.takeHome === null && budgetIncome > 0 && (
              <span className={styles.hint}>Your Budget&rsquo;s income.</span>
            )}
          </div>

          <div className={styles.row}>
            <div className={styles.field}>
              <label htmlFor={planId} className={styles.label}>
                Student loan
              </label>
              <select
                id={planId}
                className={styles.select}
                value={state.studentPlan}
                onChange={(e) =>
                  onChange({ studentPlan: e.target.value as StudentLoanPlan | "none" })
                }
              >
                <option value="none">None</option>
                {STUDENT_LOAN_PLANS.map((p) => (
                  <option key={p} value={p}>
                    {STUDENT_PLAN_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>
            <label className={card.check}>
              <input
                type="checkbox"
                checked={state.postgradLoan}
                onChange={(e) => onChange({ postgradLoan: e.target.checked })}
              />
              Postgraduate Loan
            </label>
          </div>

          <div className={styles.field}>
            <label htmlFor={pensionId} className={styles.label}>
              Workplace pension
            </label>
            <select
              id={pensionId}
              className={styles.select}
              value={state.pensionArrangement}
              onChange={(e) =>
                onChange({ pensionArrangement: e.target.value as PensionArrangement | "none" })
              }
            >
              <option value="none">None</option>
              {OFFERED_PENSION_ARRANGEMENTS.map((a) => (
                <option key={a} value={a}>
                  {PENSION_ARRANGEMENT_LABELS[a]}
                </option>
              ))}
            </select>
            {state.pensionArrangement !== "none" && (
              <span className={styles.hint}>
                {PENSION_ARRANGEMENT_BLURBS[state.pensionArrangement]}
              </span>
            )}
          </div>

          {state.pensionArrangement !== "none" && (
            <div className={styles.row}>
              <div className={styles.field}>
                <span className={styles.label}>Pension paid as</span>
                <SegmentedControl
                  ariaLabel="Pension paid as"
                  options={PENSION_MODES}
                  value={state.pensionMode}
                  onChange={(pensionMode) => onChange({ pensionMode })}
                />
              </div>
              <div className={styles.field}>
                <label htmlFor={pensionValueId} className={styles.label}>
                  {state.pensionMode === "percent" ? "Percentage of salary" : "Amount a month"}
                </label>
                <input
                  id={pensionValueId}
                  className={styles.input}
                  inputMode="decimal"
                  autoComplete="off"
                  value={
                    state.pensionMode === "percent"
                      ? String(state.pensionPercent)
                      : state.pensionMonthlyAmount
                  }
                  onChange={(e) =>
                    onChange(
                      state.pensionMode === "percent"
                        ? { pensionPercent: Math.min(50, Math.max(0, Number(e.target.value) || 0)) }
                        : { pensionMonthlyAmount: e.target.value },
                    )
                  }
                />
              </div>
            </div>
          )}

          {result && (
            <>
              <h3 className={card.subhead}>Assumptions</h3>
              <ul className={card.assumptions}>
                <li>
                  {result.taxYearLabel} tax year, England, Wales and Northern Ireland bands, tax
                  code 1257L
                </li>
                <li>All of it employment income, paid through PAYE</li>
                <li>{result.profileText[0].toUpperCase() + result.profileText.slice(1)}</li>
                <li>A salary needed of about {whole(result.requiredGross)} a year</li>
                {result.taperSalaryPerTakeHome !== null && (
                  <li>
                    That salary is where the personal allowance is withdrawn (£100,000 to £125,140),
                    so each extra £1 of take-home there takes about{" "}
                    {fmt(result.taperSalaryPerTakeHome, currency)} of salary
                  </li>
                )}
              </ul>
            </>
          )}

          <button
            type="button"
            className={card.disclosureSmall}
            aria-expanded={showSources}
            aria-controls={sourcesId}
            onClick={() => setShowSources(!showSources)}
          >
            {showSources ? "Hide sources" : "Sources"}
          </button>
          {showSources && (
            <ul id={sourcesId} className={card.sources}>
              {SALARY_SOURCES.map((s) => (
                <li key={s.url}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer">
                    {s.label}
                  </a>
                  <span>{s.usedFor}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
