import type { BalanceProjection } from "../../../types";
import { localIsoDate } from "../../dates";
import { parseDay } from "../../projection";

/** `n` days after 2026-12-18, as `YYYY-MM-DD`. */
export function day(n: number): string {
  const d = parseDay("2026-12-18");
  d.setDate(d.getDate() + n);
  return localIsoDate(d);
}

/**
 * A 60-day projection from 2026-12-18 for the What if tests: £1,000 a day,
 * dipping to £300 on day 20 and £100 on day 45; horizons of £900, £800, £700
 * and £600 at 1, 3, 6 and 12 months.
 */
export function projectionFixture(): BalanceProjection {
  const balance = (n: number) => (n === 20 ? 300 : n === 45 ? 100 : 1000);
  return {
    account_id: 1,
    currency: "GBP",
    as_of: day(0),
    start_balance: 1000,
    points: Array.from({ length: 61 }, (_, n) => ({ date: day(n), balance: balance(n) })),
    horizons: [1, 3, 6, 12].map((months, k) => ({
      months,
      date: day(months * 30),
      balance: 900 - k * 100,
      change: -100 - k * 100,
    })),
    events: [],
    summary: { min_balance: 100, min_date: day(45), first_negative_date: null, end_balance: 1000 },
  };
}
