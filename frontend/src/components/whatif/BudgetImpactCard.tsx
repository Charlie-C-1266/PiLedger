import TextLink from "../TextLink";
import { PERIODS, type Period } from "../budget/period";
import { useMoney } from "../../privacy/useMoney";
import type { BudgetFigures, ScenarioResult } from "../../lib/whatif/scenario";
import styles from "./Card.module.css";

interface Props {
  scenario: ScenarioResult;
  budget: BudgetFigures;
  period: Period;
  currency: string;
}

const PER: Record<Period, string> = { monthly: "a month", weekly: "a week", yearly: "a year" };

/**
 * The Budget before and after, read-only: the monthly cost added as a
 * hypothetical "What if" envelope (hatched on the allocation bar) and the
 * envelopes the user picked reduced. Left to budget and Safe to spend before
 * → after, then each picked envelope. Only the envelopes the user chose
 * change; nothing suggests which to reduce. A negative is a plain negative.
 */
export default function BudgetImpactCard({ scenario, budget, period, currency }: Props) {
  const { fmt } = useMoney();
  const factor = PERIODS[period].factor;
  const per = PER[period];
  const money = (pence: number) => fmt(Math.round(pence * factor) / 100, currency);
  const down = (pence: number) => (pence < 0 ? styles.down : undefined);

  const whatIfName = scenario.label ? `What if: ${scenario.label}` : "What if";
  const allocatedAfter = budget.groups.reduce((s, g) => s + g.afterPence, 0) + budget.whatIfPence;
  // The bar spans income, or the whole allocation when that's more.
  const span = Math.max(budget.incomePence, allocatedAfter, 1);
  const pct = (pence: number) => `${(Math.max(0, pence) / span) * 100}%`;
  const envelopes = scenario.sources.filter((s) => s.kind === "envelope");

  const change = (label: string, before: number, after: number) => (
    <li>
      <span className={styles.changeName}>{label}</span>
      <span className={styles.changeFigures}>
        <span>{money(before)}</span>
        <span aria-hidden="true"> → </span>
        <span className="sr-only"> to </span>
        <strong className={down(after)}>{money(after)}</strong>
      </span>
    </li>
  );

  return (
    <section className={styles.card} aria-labelledby="whatif-budget">
      <div className={styles.head}>
        <h2 id="whatif-budget" className={styles.eyebrow}>
          Your Budget
        </h2>
        <TextLink to="/budget">Open Budget</TextLink>
      </div>

      {budget.whatIfPence === 0 ? (
        <p className={styles.text}>
          All of it would come from savings, so your Budget wouldn&rsquo;t change.
        </p>
      ) : (
        <>
          <div className={styles.bar} aria-hidden="true">
            {budget.groups.map((g) => (
              <div
                key={g.id}
                className={styles.barSegment}
                title={g.name}
                style={{ width: pct(g.afterPence), background: g.color }}
              />
            ))}
            <div
              className={`${styles.barSegment} ${styles.barWhatIf}`}
              title={whatIfName}
              style={{ width: pct(budget.whatIfPence) }}
            />
          </div>
          <p className={styles.legend}>
            <span className={styles.legendSwatch} aria-hidden="true" />
            {whatIfName}: {money(budget.whatIfPence)} {per}, added as a new envelope
          </p>
        </>
      )}

      <p className={styles.caption}>Amounts {per}, before and after this purchase.</p>
      <ul className={styles.changes}>
        {change("Left to budget", budget.leftBeforePence, budget.leftAfterPence)}
        {change(
          "Safe to spend",
          Math.max(0, budget.safeToSpendBeforePence),
          Math.max(0, budget.safeToSpendAfterPence),
        )}
        {envelopes.map(
          (e) =>
            e.kind === "envelope" && (
              <li key={e.envelopeId}>
                <span className={styles.changeName}>{e.label}</span>
                <span className={styles.changeFigures}>
                  <span>{money(e.beforePence)}</span>
                  <span aria-hidden="true"> → </span>
                  <span className="sr-only"> to </span>
                  <strong className={down(e.afterPence)}>{money(e.afterPence)}</strong>
                </span>
                <span className={styles.changeDelta}>−{money(e.amountPence)}</span>
              </li>
            ),
        )}
      </ul>

      {budget.leftAfterPence < 0 && (
        <p className={styles.note}>
          Left to budget goes below zero because your plan would allocate{" "}
          {money(-budget.leftAfterPence)} {per} more than your income.
        </p>
      )}
      {scenario.unassignedPence > 0 && budget.whatIfPence > 0 && (
        <p className={styles.note}>
          Left to budget includes the {money(scenario.unassignedPence)} {per} not yet assigned to a
          source.
        </p>
      )}
    </section>
  );
}
