import type { ReactNode } from "react";
import SegmentedControl from "../SegmentedControl";
import { PERIODS, PERIOD_KEYS, type Period } from "../budget/period";
import { useMoney } from "../../privacy/useMoney";
import { addMonths } from "../../lib/whatif/finance";
import type { ScenarioResult, SourceEffect } from "../../lib/whatif/scenario";
import type { DatedPence } from "../../lib/whatif/accountImpact";
import { dayLong } from "../../lib/projection";
import { resultSummary } from "../../lib/whatif/summary";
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
  /** Pay now: the paying account's lowest balance (most owed, for a card or
   * loan) over the next 30 days with the purchase, once its projection loads. */
  next30?: DatedPence | null;
}

interface Row {
  label: string;
  value: string;
}

interface Line {
  key: string;
  text: ReactNode;
  /** The sum behind it, e.g. "£150 − £30 = £120". */
  sum?: string;
}

/**
 * The headline for the purchase described. For a monthly cost, one line per
 * source the user picked, before → after ("Groceries would go from £150 to
 * £120 a month"), and how long a savings account would last. For pay now,
 * what it would leave in the account. Then the facts for the way of paying.
 * Figures only: a negative is shown as a negative, with no judgement.
 */
export default function ResultCard({
  scenario,
  period,
  onPeriodChange,
  currency,
  next30 = null,
}: Props) {
  const { fmt } = useMoney();
  const factor = PERIODS[period].factor;
  const per = PER[period];
  const money = (pence: number) => fmt(pence / 100, currency);
  const scaled = (pence: number) => money(Math.round(pence * factor));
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

  const recurring = scenario.monthlyCostPence > 0;
  const sourceLine = (s: SourceEffect): Line => {
    if (s.kind === "savings") {
      const at = `at ${scaled(s.amountPence)} ${per}`;
      const text = !Number.isFinite(s.lastsMonths) ? (
        <>
          <strong>{s.name}</strong>&rsquo;s balance would last more than 50 years {at}
        </>
      ) : s.lastsMonths === 0 ? (
        <>
          <strong>{s.name}</strong>&rsquo;s balance would cover less than one month {at}
        </>
      ) : (
        <>
          <strong>{s.name}</strong> would last until {addMonths(s.lastsMonths)} ({s.lastsMonths}{" "}
          {s.lastsMonths === 1 ? "month" : "months"}) {at}
        </>
      );
      return { key: `savings:${s.accountId}`, text };
    }
    const name = s.kind === "unallocated" ? "Left to budget" : s.label;
    return {
      key: s.kind === "unallocated" ? "unallocated" : `envelope:${s.envelopeId}`,
      text: (
        <>
          <strong>{name}</strong> would go from {scaled(s.beforePence)} to{" "}
          <span className={s.afterPence < 0 ? styles.down : undefined}>{scaled(s.afterPence)}</span>{" "}
          {per}
        </>
      ),
      sum: `${scaled(s.beforePence)} − ${scaled(s.amountPence)} = ${scaled(s.afterPence)}`,
    };
  };

  let lines: Line[] = [];
  let prompt: string | null = null;
  let rows: Row[] = [];

  if (scenario.mode === "now") {
    const p = scenario.payNow;
    if (p) {
      const inAccount = (pence: number) => fmt(pence / 100, p.currency ?? currency);
      const after = (
        <strong className={!p.owed && p.balanceAfterPence < 0 ? styles.down : undefined}>
          {inAccount(p.balanceAfterPence)}
        </strong>
      );
      lines = [
        {
          key: "now",
          text: p.owed ? (
            <>
              This would take what you owe on {p.accountName} to {after}.
            </>
          ) : (
            <>
              This would leave {after} in {p.accountName}.
            </>
          ),
          sum: `${inAccount(p.balanceBeforePence)} ${p.owed ? "+" : "−"} ${inAccount(scenario.pricePence)} = ${inAccount(p.balanceAfterPence)}`,
        },
      ];
      if (next30) {
        lines.push({
          key: "next30",
          text: (
            <>
              {p.owed ? "Most owed" : "Lowest balance"} in the next 30 days:{" "}
              <span className={!p.owed && next30.pence < 0 ? styles.down : undefined}>
                {inAccount(next30.pence)}
              </span>{" "}
              on {dayLong(next30.date)}, with your scheduled payments.
            </>
          ),
        });
      }
    } else {
      prompt = "Choose the account it would come from to see what it would leave.";
    }
    rows = [{ label: "Price, paid in one go", value: money(scenario.pricePence) }];
  } else {
    if (scenario.mode === "save" && scenario.save?.months === 0) {
      prompt = "What you’ve already saved covers the price, so there’s nothing to put aside.";
    } else if (scenario.sources.length === 0) {
      prompt = `Choose where the ${scaled(scenario.monthlyCostPence)} ${per} would come from under Paid from.`;
    } else {
      lines = scenario.sources.map(sourceLine);
      if (scenario.unassignedPence > 0) {
        lines.push({
          key: "unassigned",
          text: (
            <>
              {scaled(scenario.unassignedPence)} {per} isn&rsquo;t assigned to a source yet.
            </>
          ),
        });
      }
    }

    if (scenario.mode === "save" && scenario.save) {
      const s = scenario.save;
      const reached = Number.isFinite(s.months);
      rows = [
        ...(s.months > 0 ? [{ label: `To save ${per}`, value: scaled(s.monthlyPence) }] : []),
        ...(reached && s.months > 0
          ? [{ label: "Price reached", value: `${addMonths(s.months)} (${s.months} months)` }]
          : []),
        ...(!reached ? [{ label: "Price reached", value: "Not at this amount" }] : []),
        { label: "Price", value: money(scenario.pricePence) },
        ...(s.startingPence > 0 ? [{ label: "Already saved", value: money(s.startingPence) }] : []),
        { label: "Still to save", value: money(s.targetPence) },
        ...(reached && s.months > 0
          ? [
              { label: "Paid in", value: money(s.totalSavedPence) },
              { label: `Interest earned at ${s.ratePct}%`, value: money(s.interestEarnedPence) },
            ]
          : []),
      ];
    } else if (scenario.finance) {
      const f = scenario.finance;
      rows = [
        { label: `Payment ${per}`, value: scaled(f.monthlyPence) },
        {
          label: "Last payment",
          value: `${addMonths(f.termMonths)} (${f.termMonths} ${f.termMonths === 1 ? "month" : "months"})`,
        },
        { label: "Price", value: money(scenario.pricePence) },
        ...(f.depositPence > 0 ? [{ label: "Deposit", value: money(f.depositPence) }] : []),
        { label: "Borrowed", value: money(f.principalPence) },
        { label: "Total repayable", value: money(f.totalRepayablePence) },
        { label: `Interest at ${f.aprPct}% APR`, value: money(f.totalInterestPence) },
      ];
    }
  }

  return (
    <section className={styles.card} aria-labelledby="whatif-result">
      <p className="sr-only">{resultSummary(scenario, money)}</p>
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

      <div aria-live="polite">
        {prompt && <p className={styles.text}>{prompt}</p>}
        {lines.length > 0 && (
          <ul className={styles.headline}>
            {lines.map((l) => (
              <li key={l.key}>
                <span className={styles.headlineText}>{l.text}</span>
                {l.sum && <span className={styles.sum}>{l.sum}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>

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

      <p className={styles.note}>
        These figures are based on your PiLedger data and the assumptions shown. Whether this works
        for you is your decision.
      </p>
    </section>
  );
}
