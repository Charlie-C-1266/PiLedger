import TextLink from "../TextLink";
import styles from "./Card.module.css";

/** Shown in place of the budget figures when the user has no Budget yet. */
export default function NoBudgetCard() {
  return (
    <section className={styles.card} aria-labelledby="whatif-no-budget">
      <h2 id="whatif-no-budget" className={styles.eyebrow}>
        Your budget
      </h2>
      <p className={styles.text}>
        What if shows a purchase against your Budget. Set one up to see which envelopes it would
        change.
      </p>
      <TextLink to="/budget">Set up a budget</TextLink>
    </section>
  );
}
