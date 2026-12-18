import { useMemo } from "react";
import TextLink from "../TextLink";
import ProjectionChart from "../charts/ProjectionChart";
import { useMoney } from "../../privacy/useMoney";
import { buildChartSeries, dayLong, horizonLabel } from "../../lib/projection";
import { projectionWithPurchase, type AccountImpact } from "../../lib/whatif/accountImpact";
import type { Account, BalanceProjection } from "../../types";
import styles from "./Card.module.css";

interface Props {
  account: Pick<Account, "id" | "name" | "currency">;
  projection: { data?: BalanceProjection; isPending: boolean; isError: boolean };
  impact: AccountImpact | null;
  pricePence: number;
  /** The Budget's base currency, to say when the account's differs. */
  baseCurrency: string;
}

/**
 * Pay now: the paying account's 12-month projection with the purchase taken
 * today. The balance at each horizon before → after, the low point (or for a
 * card or loan, the most owed), and, when it happens, the day the balance
 * would go below the user's own "Warn me below" level. That level is theirs,
 * so stating it is a fact, not our judgement.
 */
export default function AccountImpactCard({
  account,
  projection,
  impact,
  pricePence,
  baseCurrency,
}: Props) {
  const { fmt } = useMoney();
  const currency = account.currency;
  const money = (pence: number) => fmt(pence / 100, currency);
  const down = (pence: number) => (pence < 0 ? styles.down : undefined);

  const data = projection.data;
  const series = useMemo(() => {
    if (!data || !impact) return null;
    const horizon = data.horizons[data.horizons.length - 1];
    if (!horizon) return null;
    return buildChartSeries(
      projectionWithPurchase(data, pricePence, impact.owed),
      undefined,
      horizon,
    );
  }, [data, impact, pricePence]);

  let body;
  if (projection.isPending) {
    body = <p className={styles.text}>Loading the projection…</p>;
  } else if (projection.isError || !data || !impact || !series) {
    body = <p className={styles.text}>The projection couldn&rsquo;t be loaded.</p>;
  } else {
    const months = data.horizons[data.horizons.length - 1].months;
    body = (
      <>
        {impact.crossing && impact.warnPence !== null && (
          <p className={styles.fact}>
            {impact.warnSet ? (
              <>
                Projected to go below your {money(impact.warnPence)} warning level on{" "}
                {dayLong(impact.crossing)}.
              </>
            ) : (
              <>Projected to go below zero on {dayLong(impact.crossing)}.</>
            )}
          </p>
        )}
        <div className={styles.chart}>
          <ProjectionChart
            series={series}
            months={months}
            currency={currency}
            showLow={!impact.owed}
          />
        </div>
        <p className={styles.caption}>
          {impact.owed ? "Owed" : "Balance"} with the purchase, before → after.
        </p>
        <ul className={styles.changes}>
          {impact.horizons.map((h) => (
            <li key={h.months}>
              <span className={styles.changeName}>
                {horizonLabel(h.months)}{" "}
                <span className={styles.changeDate}>({dayLong(h.date)})</span>
              </span>
              <span className={styles.changeFigures}>
                <span>{money(h.beforePence)}</span>
                <span aria-hidden="true"> → </span>
                <span className="sr-only"> to </span>
                <strong className={impact.owed ? undefined : down(h.afterPence)}>
                  {money(h.afterPence)}
                </strong>
              </span>
            </li>
          ))}
        </ul>
        <dl className={styles.rows}>
          <div className={styles.rowItem}>
            <dt>{impact.owed ? "Most owed" : "Lowest"} in the next 12 months</dt>
            <dd className={impact.owed ? undefined : down(impact.extreme.pence)}>
              {money(impact.extreme.pence)} on {dayLong(impact.extreme.date)}
            </dd>
          </div>
        </dl>
        <p className={styles.note}>
          Includes your scheduled payments into and out of {account.name}. Interest in the
          projection isn&rsquo;t recalculated for the purchase.
          {currency !== baseCurrency &&
            ` The price is taken as ${currency}, ${account.name}’s currency.`}
        </p>
      </>
    );
  }

  return (
    <section className={styles.card} aria-labelledby="whatif-account">
      <div className={styles.head}>
        <h2 id="whatif-account" className={styles.eyebrow}>
          {account.name}
        </h2>
        <TextLink to={`/accounts/${account.id}`}>Open account</TextLink>
      </div>
      {body}
    </section>
  );
}
