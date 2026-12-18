import TextLink from "../TextLink";
import { useMoney } from "../../privacy/useMoney";
import type { CashflowBaseline } from "../../types";
import styles from "./Card.module.css";

interface Props {
  baseline: CashflowBaseline;
}

/**
 * The user's average monthly surplus over recent full months, from their own
 * transactions. Until a full month is recorded there's nothing to average, so
 * it says how to get one instead.
 */
export default function BaselineCard({ baseline }: Props) {
  const { fmt } = useMoney();
  const currency = baseline.base_currency;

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
  return (
    <section className={styles.card} aria-labelledby="whatif-baseline">
      <h2 id="whatif-baseline" className={styles.eyebrow}>
        Your last {months} {months === 1 ? "month" : "months"}
      </h2>
      <div className={`${styles.big} ${surplus < 0 ? styles.down : surplus > 0 ? styles.up : ""}`}>
        {fmt(surplus, currency, { decimals: 0 })}
      </div>
      <div className={styles.caption}>
        average surplus a month, based on {months} full {months === 1 ? "month" : "months"} of
        transactions
      </div>
    </section>
  );
}
