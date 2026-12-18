import SegmentedControl from "../SegmentedControl";
import { PERIODS, PERIOD_KEYS, type Period } from "../budget/period";
import { useMoney } from "../../privacy/useMoney";
import { addMonths } from "../../lib/whatif/finance";
import type { ScenarioResult } from "../../lib/whatif/scenario";
import styles from "./Card.module.css";

const PERIOD_OPTIONS = PERIOD_KEYS.map((k) => ({ value: k, label: PERIODS[k].label }));

/** "a month" / "a week" / "a year", after a figure shown for that period. */
const PER: Record<Period, string> = {
  monthly: "a month",
  weekly: "a week",
  yearly: "a year",
};

interface Props {
  scenario: ScenarioResult;
  period: Period;
  onPeriodChange: (period: Period) => void;
  currency: string;
}

interface Row {
  label: string;
  value: string;
}

/**
 * The headline figures for the purchase described: what it costs now, each
 * month, or over the life of a plan. A recurring cost can be shown per week,
 * month or year; totals are totals whatever the period. Figures only, with no
 * judgement of whether they're high or low.
 */
export default function ResultCard({ scenario, period, onPeriodChange, currency }: Props) {
  const { fmt } = useMoney();
  const money = (pence: number) => fmt(pence / 100, currency);
  const perPeriod = (monthlyPence: number) =>
    money(Math.round(monthlyPence * PERIODS[period].factor));
  const title = scenario.label || "The result";

  if (scenario.pricePence === 0) {
    return (
      <section className={styles.card} aria-labelledby="whatif-result">
        <h2 id="whatif-result" className={styles.eyebrow}>
          {title}
        </h2>
        <p className={styles.text}>Enter a price to see the figures.</p>
      </section>
    );
  }

  let big: string;
  let caption: string;
  let rows: Row[] = [];
  const recurring = scenario.monthlyCostPence > 0;

  if (scenario.mode === "save" && scenario.save) {
    const s = scenario.save;
    if (s.months === 0) {
      big = money(0);
      caption = "to put aside: what you’ve already saved covers the price";
    } else if (!Number.isFinite(s.months)) {
      big = perPeriod(s.monthlyPence);
      caption = `${PER[period]}, which doesn’t reach the price at this rate`;
    } else {
      big = perPeriod(s.monthlyPence);
      caption = `${PER[period]} to save, reaching it in ${addMonths(s.months)}`;
    }
    rows = [
      { label: "Price", value: money(scenario.pricePence) },
      ...(s.startingPence > 0 ? [{ label: "Already saved", value: money(s.startingPence) }] : []),
      { label: "Still to save", value: money(s.targetPence) },
      ...(Number.isFinite(s.months) && s.months > 0
        ? [
            { label: "Months", value: String(s.months) },
            { label: "Paid in", value: money(s.totalSavedPence) },
            { label: `Interest earned at ${s.ratePct}%`, value: money(s.interestEarnedPence) },
          ]
        : []),
    ];
  } else if (scenario.mode === "monthly" && scenario.finance) {
    const f = scenario.finance;
    big = perPeriod(f.monthlyPence);
    caption = `${PER[period]} for ${f.termMonths} ${f.termMonths === 1 ? "month" : "months"}, until ${addMonths(f.termMonths)}`;
    rows = [
      { label: "Price", value: money(scenario.pricePence) },
      ...(f.depositPence > 0 ? [{ label: "Deposit", value: money(f.depositPence) }] : []),
      { label: "Borrowed", value: money(f.principalPence) },
      { label: "Total repayable", value: money(f.totalRepayablePence) },
      { label: `Interest at ${f.aprPct}% APR`, value: money(f.totalInterestPence) },
    ];
  } else {
    big = money(scenario.pricePence);
    caption = "paid in one go";
  }

  return (
    <section className={styles.card} aria-labelledby="whatif-result">
      <div className={styles.head}>
        <h2 id="whatif-result" className={styles.eyebrow}>
          {title}
        </h2>
        {recurring && (
          <SegmentedControl
            ariaLabel="Show amounts"
            options={PERIOD_OPTIONS}
            value={period}
            onChange={onPeriodChange}
          />
        )}
      </div>
      <div className={styles.big} aria-live="polite">
        {big}
      </div>
      <div className={styles.caption}>{caption}</div>
      {rows.length > 0 && (
        <dl className={styles.rows}>
          {rows.map((r) => (
            <div key={r.label} className={styles.rowItem}>
              <dt>{r.label}</dt>
              <dd>{r.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
