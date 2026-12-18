import { PERIODS, type Period } from "../budget/period";
import { useMoney } from "../../privacy/useMoney";
import type { ScenarioResult, SourceEffect } from "../../lib/whatif/scenario";
import styles from "./Card.module.css";

type BudgetEffect = Exclude<SourceEffect, { kind: "savings" }>;

interface Props {
  scenario: ScenarioResult;
  period: Period;
  currency: string;
}

const PER: Record<Period, string> = { monthly: "a month", weekly: "a week", yearly: "a year" };

/**
 * What the Budget would look like with the monthly cost taken from the
 * sources the user picked: Left to budget and each envelope, before → after.
 * A figure that goes below zero is shown as a plain negative, with no
 * judgement. Savings sources are shown with the accounts, not here.
 */
export default function BudgetImpactCard({ scenario, period, currency }: Props) {
  const { fmt } = useMoney();
  const factor = PERIODS[period].factor;
  const money = (pence: number) => fmt(Math.round(pence * factor) / 100, currency);
  const tone = (pence: number) => (pence < 0 ? styles.down : "");

  const effects = scenario.sources.filter((s): s is BudgetEffect => s.kind !== "savings");

  return (
    <section className={styles.card} aria-labelledby="whatif-budget">
      <h2 id="whatif-budget" className={styles.eyebrow}>
        Your Budget
      </h2>
      {effects.length === 0 ? (
        <p className={styles.text}>
          Choose Left to budget or an envelope under Paid from to see how your Budget would change.
        </p>
      ) : (
        <>
          <p className={styles.caption}>Amounts {PER[period]}, before and after this purchase.</p>
          <ul className={styles.changes}>
            {effects.map((e) => {
              const name = e.kind === "unallocated" ? "Left to budget" : e.label;
              return (
                <li key={e.kind === "unallocated" ? "unallocated" : `envelope:${e.envelopeId}`}>
                  <span className={styles.changeName}>{name}</span>
                  <span className={styles.changeFigures}>
                    <span>{money(e.beforePence)}</span>
                    <span aria-hidden="true"> → </span>
                    <span className="sr-only"> to </span>
                    <strong className={tone(e.afterPence)}>{money(e.afterPence)}</strong>
                  </span>
                  <span className={styles.changeDelta}>−{money(e.amountPence)}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
