import { describe, it, expect } from "vitest";
import { accountImpact, projectionWithPurchase } from "./accountImpact";
import { day, projectionFixture } from "./test/projectionFixture";

describe("accountImpact: an account that holds money", () => {
  const impact = (threshold?: number | null) =>
    accountImpact(projectionFixture(), 25000, { owed: false, low_balance_threshold: threshold });

  it("takes the price off today and every horizon", () => {
    const r = impact();
    expect(r.todayBeforePence).toBe(100000);
    expect(r.todayAfterPence).toBe(75000);
    expect(r.horizons.map((h) => [h.months, h.beforePence, h.afterPence])).toEqual([
      [1, 90000, 65000],
      [3, 80000, 55000],
      [6, 70000, 45000],
      [12, 60000, 35000],
    ]);
  });

  it("finds the low point overall and in the next 30 days", () => {
    const r = impact();
    expect(r.extreme).toEqual({ date: day(45), pence: -15000 });
    expect(r.next30).toEqual({ date: day(20), pence: 5000 });
  });

  it("warns below zero when the user set no level", () => {
    const r = impact(null);
    expect(r).toMatchObject({ warnPence: 0, warnSet: false, crossing: day(45) });
  });

  it("uses the user's own Warn me below level", () => {
    const r = impact(400);
    expect(r).toMatchObject({ warnPence: 40000, warnSet: true, crossing: day(20) });
  });

  it("has no crossing when it stays above the level", () => {
    const r = accountImpact(projectionFixture(), 5000, { owed: false, low_balance_threshold: 10 });
    expect(r.crossing).toBeNull();
  });
});

describe("accountImpact: a card or loan", () => {
  const r = accountImpact(projectionFixture(), 25000, { owed: true, low_balance_threshold: 400 });

  it("adds the price to what's owed", () => {
    expect(r.todayAfterPence).toBe(125000);
    expect(r.horizons[0]).toMatchObject({ beforePence: 90000, afterPence: 115000 });
  });

  it("reports the most owed and no warning level", () => {
    expect(r.extreme).toEqual({ date: day(0), pence: 125000 });
    expect(r).toMatchObject({ warnPence: null, warnSet: false, crossing: null });
  });
});

describe("projectionWithPurchase", () => {
  it("shifts every figure for the chart and recomputes the summary", () => {
    const p = projectionWithPurchase(projectionFixture(), 25000, false);
    expect(p.start_balance).toBe(750);
    expect(p.points[20].balance).toBe(50);
    expect(p.horizons[3].balance).toBe(350);
    expect(p.summary).toEqual({
      min_balance: -150,
      min_date: day(45),
      first_negative_date: day(45),
      end_balance: 750,
    });
  });

  it("raises what's owed and never reports a negative day for debt", () => {
    const p = projectionWithPurchase(projectionFixture(), 25000, true);
    expect(p.start_balance).toBe(1250);
    expect(p.summary.first_negative_date).toBeNull();
  });
});
