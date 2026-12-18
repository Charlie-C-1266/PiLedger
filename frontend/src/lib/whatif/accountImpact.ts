import type { BalanceProjection } from "../../types";
import { localIsoDate } from "../dates";
import { parseDay } from "../projection";
import { toPence } from "./scenario";

// Pay now's effect on the account it comes from, over the account's own
// 12-month projection (`GET /api/accounts/{aid}/projection`): the purchase is
// a one-off payment today, so every projected day moves by the price. Money
// is integer pence, in the account's own currency.
//
// For an asset account the balance falls by the price. For a credit or loan
// account the stored balance is what's owed, so it rises by the price.
// Interest in the projection isn't recalculated for the purchase.

/** Days ahead, counting today, that the "next 30 days" low point covers. */
export const NEXT_DAYS = 30;

export interface HorizonEffect {
  months: number;
  date: string;
  beforePence: number;
  afterPence: number;
}

export interface DatedPence {
  date: string;
  pence: number;
}

export interface AccountImpact {
  /** Credit or loan: figures are the amount owed. */
  owed: boolean;
  todayBeforePence: number;
  todayAfterPence: number;
  horizons: HorizonEffect[];
  /** Over the whole projection, with the purchase: the lowest balance, or for
   * an account that's owed, the most owed. First day it's reached. */
  extreme: DatedPence;
  /** The same over today and the next 30 days. */
  next30: DatedPence;
  /** The user's own "Warn me below" level (0 when unset); null when owed. */
  warnPence: number | null;
  /** Whether `warnPence` is a level the user set, rather than the default 0. */
  warnSet: boolean;
  /** First day the balance with the purchase closes below `warnPence`, if it does. */
  crossing: string | null;
}

/** The projection with the purchase applied today, for the chart. */
export function projectionWithPurchase(
  projection: BalanceProjection,
  pricePence: number,
  owed: boolean,
): BalanceProjection {
  const delta = (owed ? pricePence : -pricePence) / 100;
  const shift = (n: number) => Math.round((n + delta) * 100) / 100;
  const points = projection.points.map((p) => ({ ...p, balance: shift(p.balance) }));
  let min = points[0] ?? { date: projection.as_of, balance: shift(projection.start_balance) };
  for (const p of points) if (p.balance < min.balance) min = p;
  return {
    ...projection,
    start_balance: shift(projection.start_balance),
    points,
    horizons: projection.horizons.map((h) => ({ ...h, balance: shift(h.balance) })),
    events: projection.events.map((e) => ({ ...e, balance_after: shift(e.balance_after) })),
    summary: {
      min_balance: min.balance,
      min_date: min.date,
      first_negative_date: owed ? null : (points.find((p) => p.balance < 0)?.date ?? null),
      end_balance: shift(projection.summary.end_balance),
    },
  };
}

/** The first point with the lowest (or for owed, highest) balance. */
function extremeOf(points: { date: string; pence: number }[], owed: boolean): DatedPence {
  let best = points[0];
  for (const p of points) {
    if (owed ? p.pence > best.pence : p.pence < best.pence) best = p;
  }
  return best;
}

/** What paying `pricePence` today would do to the account's projection. */
export function accountImpact(
  projection: BalanceProjection,
  pricePence: number,
  account: { owed: boolean; low_balance_threshold?: number | null },
): AccountImpact {
  const { owed } = account;
  const delta = owed ? pricePence : -pricePence;
  const todayBefore = toPence(projection.start_balance);
  const after = projection.points.map((p) => ({ date: p.date, pence: toPence(p.balance) + delta }));
  const series =
    after.length > 0 ? after : [{ date: projection.as_of, pence: todayBefore + delta }];

  const last = parseDay(projection.as_of);
  last.setDate(last.getDate() + NEXT_DAYS);
  const cutoff = localIsoDate(last);
  const soon = series.filter((p) => p.date <= cutoff);

  const warnSet = !owed && account.low_balance_threshold != null;
  const warnPence = owed ? null : toPence(account.low_balance_threshold ?? 0);

  return {
    owed,
    todayBeforePence: todayBefore,
    todayAfterPence: todayBefore + delta,
    horizons: projection.horizons.map((h) => ({
      months: h.months,
      date: h.date,
      beforePence: toPence(h.balance),
      afterPence: toPence(h.balance) + delta,
    })),
    extreme: extremeOf(series, owed),
    next30: extremeOf(soon.length > 0 ? soon : series, owed),
    warnPence,
    warnSet,
    crossing: warnPence === null ? null : (series.find((p) => p.pence < warnPence)?.date ?? null),
  };
}
