import SegmentedControl from "../SegmentedControl";
import TextLink from "../TextLink";
import { useMoney } from "../../privacy/useMoney";
import type { BaselineWindow } from "../../hooks/useCashflowBaseline";
import type { BaselineFigures } from "../../lib/whatif/scenario";
import type { CashflowBaseline } from "../../types";
import styles from "./Card.module.css";

/** "2026-11" as "Nov 2026". */
function monthName(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

const WINDOWS: { value: `${BaselineWindow}`; label: string }[] = [
  { value: "3", label: "3M" },
  { value: "6", label: "6M" },
];

interface Props {
  baseline: CashflowBaseline;
  window: BaselineWindow;
  onWindowChange: (window: BaselineWindow) => void;
  /** The surplus before and after the purchase's monthly cost; `null` with no history. */
  effect: BaselineFigures | null;
  /** The purchase's new monthly cost, in pence. */
  monthlyCostPence: number;
}

/**
 * The user's average monthly income, spending and surplus over recent full
 * months, from their own transactions, and that surplus after the purchase's
 * monthly cost. Until a full month is recorded there's nothing to average, so
 * it says how to get one instead.
 */
export default function BaselineCard({
  baseline,
  window,
  onWindowChange,
  effect,
  monthlyCostPence,
}: Props) {
  const { fmt } = useMoney();
  const currency = baseline.base_currency;
  const money = (pounds: number) => fmt(pounds, currency, { decimals: 0 });
  const tone = (n: number) => (n < 0 ? styles.down : n > 0 ? styles.up : "");

  const toggle = (
    <SegmentedControl
      ariaLabel="Months to average"
      options={WINDOWS}
      value={`${window}`}
      onChange={(v) => onWindowChange(Number(v) as BaselineWindow)}
    />
  );

  if (baseline.months_used === 0) {
    return (
      <section className={styles.card} aria-labelledby="whatif-baseline">
        <h2 id="whatif-baseline" className={styles.eyebrow}>
          Your average surplus
        </h2>
        <p className={styles.text}>Add a few months of transactions to see your average surplus.</p>
        <TextLink to="/transactions">Open Transactions</TextLink>
      </section>
    );
  }

  const months = baseline.months_used;
  const surplus = baseline.avg_surplus;
  const fewer = months < window;
  return (
    <section className={styles.card} aria-labelledby="whatif-baseline">
      <div className={styles.head}>
        <h2 id="whatif-baseline" className={styles.eyebrow}>
          Your last {months} {months === 1 ? "month" : "months"}
        </h2>
        {toggle}
      </div>
      <div className={`${styles.big} ${tone(surplus)}`}>{money(surplus)}</div>
      <div className={styles.caption}>
        average surplus a month, based on {months} full {months === 1 ? "month" : "months"} of
        transactions{fewer ? ` (that’s all there is so far)` : ""}
      </div>
      <dl className={styles.rows}>
        <div className={styles.rowItem}>
          <dt>Average income</dt>
          <dd>{money(baseline.avg_income)}</dd>
        </div>
        <div className={styles.rowItem}>
          <dt>Average spending</dt>
          <dd>{money(baseline.avg_spend)}</dd>
        </div>
        {effect && monthlyCostPence > 0 && (
          <div className={styles.rowItem}>
            <dt>After this purchase</dt>
            <dd className={tone(effect.surplusAfterPence)}>
              {money(effect.surplusAfterPence / 100)}
            </dd>
          </div>
        )}
      </dl>
      <table className={styles.months}>
        <caption className="sr-only">Income and spending by month</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">Income</th>
            <th scope="col">Spending</th>
          </tr>
        </thead>
        <tbody>
          {baseline.months.map((m) => (
            <tr key={m.month}>
              <th scope="row">{monthName(m.month)}</th>
              <td>{money(m.income)}</td>
              <td>{money(m.spend)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.note}>
        Transfers recorded in PiLedger aren&rsquo;t counted. A transfer imported from a bank
        statement shows as income on one account and spending on the other, so both can look higher
        than they are; the surplus isn&rsquo;t affected.
      </p>
      {baseline.missing_rates.length > 0 && (
        <p className={styles.note}>
          {baseline.missing_rates.join(", ")} {baseline.missing_rates.length > 1 ? "have" : "has"}{" "}
          no exchange rate yet and {baseline.missing_rates.length > 1 ? "are" : "is"} counted at
          1:1. <TextLink to="/settings">Set rates</TextLink>
        </p>
      )}
    </section>
  );
}
