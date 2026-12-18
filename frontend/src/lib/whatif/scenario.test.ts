import { describe, it, expect } from "vitest";
import {
  computeScenario,
  leftToBudgetPence,
  monthsBalanceLasts,
  toPence,
  type ScenarioAccount,
  type ScenarioContext,
  type ScenarioInputs,
} from "./scenario";
import { contributionForGoal, monthsToSave, paymentForFinance } from "./finance";
import type { Budget } from "../../types";

const BUDGET: Pick<Budget, "incomes" | "groups"> = {
  incomes: [
    { id: 1, label: "Salary", amount: 2500, sort_order: 0 },
    { id: 2, label: "Side work", amount: 100.5, sort_order: 1 },
  ],
  groups: [
    {
      id: 10,
      name: "Bills",
      color: "#000000",
      flexible: false,
      sort_order: 0,
      envelopes: [
        {
          id: 100,
          group_id: 10,
          label: "Rent",
          category: "Housing",
          budgeted: 1200,
          spent: 1200,
          sort_order: 0,
        },
      ],
    },
    {
      id: 11,
      name: "Everyday",
      color: "#111111",
      flexible: true,
      sort_order: 1,
      envelopes: [
        {
          id: 101,
          group_id: 11,
          label: "Groceries",
          category: "Food",
          budgeted: 150,
          spent: 80,
          sort_order: 0,
        },
        {
          id: 102,
          group_id: 11,
          label: "Eating out",
          category: "Food",
          budgeted: 50.25,
          spent: 10,
          sort_order: 1,
        },
      ],
    },
  ],
};

const ACCOUNTS: ScenarioAccount[] = [
  { id: 1, name: "Current", current_balance: 1500, interest_rate: 0, closed: false },
  { id: 2, name: "Easy Saver", current_balance: 3000, interest_rate: 0, closed: false },
  { id: 3, name: "Old ISA", current_balance: 900, interest_rate: 3, closed: true },
  { id: 4, name: "Bonus Saver", current_balance: 2000, interest_rate: 4.8, closed: false },
  { id: 5, name: "New account", current_balance: null, interest_rate: 0, closed: false },
];

const CTX: ScenarioContext = {
  budget: BUDGET,
  accounts: ACCOUNTS,
  baseline: { months_used: 3, avg_surplus: 400 },
};

function inputs(patch: Partial<ScenarioInputs> = {}): ScenarioInputs {
  return {
    label: "Laptop",
    price: 1200,
    mode: "monthly",
    payFromAccountId: null,
    save: { by: "date", months: 12 },
    startingAccountId: null,
    saveRatePct: null,
    deposit: 0,
    aprPct: 0,
    termMonths: 12,
    sources: [],
    ...patch,
  };
}

describe("toPence", () => {
  it("rounds pounds to whole pence", () => {
    expect(toPence(12.345)).toBe(1235);
    expect(toPence(0.1 + 0.2)).toBe(30);
    expect(toPence(-5.5)).toBe(-550);
  });

  it("reads non-finite input as 0", () => {
    expect(toPence(Number.NaN)).toBe(0);
    expect(toPence(Infinity)).toBe(0);
  });
});

describe("leftToBudgetPence", () => {
  it("is income less every envelope, in pence", () => {
    // 2500 + 100.50 − (1200 + 150 + 50.25)
    expect(leftToBudgetPence(BUDGET)).toBe(120025);
  });

  it("goes negative when more is allocated than earned", () => {
    expect(leftToBudgetPence({ incomes: [], groups: BUDGET.groups })).toBe(-140025);
  });
});

describe("monthsBalanceLasts", () => {
  it("counts full withdrawals the balance covers", () => {
    expect(monthsBalanceLasts(1000, 300, 0)).toBe(3);
    expect(monthsBalanceLasts(900, 300, 0)).toBe(3);
  });

  it("is 0 for an empty balance", () => {
    expect(monthsBalanceLasts(0, 50, 0)).toBe(0);
    expect(monthsBalanceLasts(-20, 50, 0)).toBe(0);
  });

  it("is Infinity when nothing is withdrawn or interest keeps up", () => {
    expect(monthsBalanceLasts(1000, 0, 0)).toBe(Infinity);
    // £12,000 at 12% earns £120 a month.
    expect(monthsBalanceLasts(12000, 100, 12)).toBe(Infinity);
  });

  it("lasts longer with interest", () => {
    expect(monthsBalanceLasts(3000, 100, 5)).toBeGreaterThan(30);
  });
});

describe("computeScenario: pay monthly", () => {
  it("matches the amortisation formula and states totals", () => {
    const r = computeScenario(
      inputs({ price: 1200, deposit: 200, aprPct: 9.9, termMonths: 24 }),
      CTX,
    );
    const payment = paymentForFinance(1000, 24, 9.9);
    expect(r.finance).toMatchObject({
      depositPence: 20000,
      principalPence: 100000,
      termMonths: 24,
      aprPct: 9.9,
      monthlyPence: toPence(payment),
    });
    expect(r.finance!.totalRepayablePence).toBe(toPence(200 + payment * 24));
    expect(r.finance!.totalInterestPence).toBe(r.finance!.totalRepayablePence - 120000);
    expect(r.monthlyCostPence).toBe(toPence(payment));
    expect(r.save).toBeNull();
    expect(r.payNow).toBeNull();
  });

  it("splits evenly with no interest at 0% APR", () => {
    const r = computeScenario(inputs({ price: 1200, aprPct: 0, termMonths: 12 }), CTX);
    expect(r.finance!.monthlyPence).toBe(10000);
    expect(r.finance!.totalInterestPence).toBe(0);
    expect(r.finance!.totalRepayablePence).toBe(120000);
  });

  it("costs nothing a month when the deposit covers the price", () => {
    const r = computeScenario(inputs({ price: 500, deposit: 800, aprPct: 20 }), CTX);
    expect(r.finance).toMatchObject({ depositPence: 50000, principalPence: 0, monthlyPence: 0 });
    expect(r.finance!.totalRepayablePence).toBe(50000);
    expect(r.monthlyCostPence).toBe(0);
  });

  it("floors the term at one month", () => {
    const r = computeScenario(inputs({ price: 300, termMonths: 0 }), CTX);
    expect(r.finance!.termMonths).toBe(1);
    expect(r.finance!.monthlyPence).toBe(30000);
  });
});

describe("computeScenario: save up", () => {
  it("by date: works out the monthly amount", () => {
    const r = computeScenario(
      inputs({ mode: "save", price: 1200, save: { by: "date", months: 10 }, saveRatePct: 0 }),
      CTX,
    );
    expect(r.save).toMatchObject({
      targetPence: 120000,
      months: 10,
      monthlyPence: 12000,
      interestEarnedPence: 0,
    });
    expect(r.monthlyCostPence).toBe(12000);
    expect(r.finance).toBeNull();
  });

  it("by amount: works out the months", () => {
    const r = computeScenario(
      inputs({ mode: "save", price: 1000, save: { by: "amount", monthly: 300 }, saveRatePct: 0 }),
      CTX,
    );
    expect(r.save).toMatchObject({ months: 4, monthlyPence: 30000, totalSavedPence: 120000 });
    expect(r.monthlyCostPence).toBe(30000);
  });

  it("counts the starting account's balance and uses its rate", () => {
    const r = computeScenario(
      inputs({ mode: "save", price: 5000, startingAccountId: 4, save: { by: "date", months: 24 } }),
      CTX,
    );
    expect(r.save).toMatchObject({ startingPence: 200000, targetPence: 300000, ratePct: 4.8 });
    expect(r.save!.monthlyPence).toBe(toPence(contributionForGoal(3000, 24, 4.8)));
    expect(r.save!.interestEarnedPence).toBeGreaterThan(0);
  });

  it("an explicit rate wins over the starting account's", () => {
    const r = computeScenario(
      inputs({ mode: "save", price: 5000, startingAccountId: 4, saveRatePct: 0 }),
      CTX,
    );
    expect(r.save!.ratePct).toBe(0);
  });

  it("costs nothing when starting savings already cover the price", () => {
    const r = computeScenario(
      inputs({
        mode: "save",
        price: 2500,
        startingAccountId: 2,
        save: { by: "amount", monthly: 100 },
      }),
      CTX,
    );
    expect(r.save).toMatchObject({
      startingPence: 250000,
      targetPence: 0,
      months: 0,
      monthlyPence: 0,
    });
    expect(r.monthlyCostPence).toBe(0);
  });

  it("ignores a closed starting account", () => {
    const r = computeScenario(inputs({ mode: "save", price: 1000, startingAccountId: 3 }), CTX);
    expect(r.save).toMatchObject({ startingPence: 0, targetPence: 100000, ratePct: 0 });
  });

  it("reports a plan that never gets there as Infinity months", () => {
    const r = computeScenario(
      inputs({ mode: "save", price: 1000, save: { by: "amount", monthly: 0 } }),
      CTX,
    );
    expect(r.save).toMatchObject({ months: Infinity, totalSavedPence: 0, interestEarnedPence: 0 });
  });

  it("counts interest earned from the pot when a fixed amount overshoots", () => {
    const months = monthsToSave(1000, 300, 6);
    const r = computeScenario(
      inputs({ mode: "save", price: 1000, save: { by: "amount", monthly: 300 }, saveRatePct: 6 }),
      CTX,
    );
    expect(r.save!.months).toBe(months);
    // £300 a month for 4 months at 6% grows to £1,209.03: £9.03 of interest.
    expect(r.save!.interestEarnedPence).toBe(903);
  });
});

describe("computeScenario: pay now", () => {
  it("takes the price off the chosen account", () => {
    const r = computeScenario(inputs({ mode: "now", price: 400, payFromAccountId: 1 }), CTX);
    expect(r.payNow).toEqual({
      accountId: 1,
      accountName: "Current",
      owed: false,
      currency: null,
      balanceBeforePence: 150000,
      balanceAfterPence: 110000,
    });
    expect(r.monthlyCostPence).toBe(0);
    expect(r.unassignedPence).toBe(0);
  });

  it("adds the price to what's owed on a credit card", () => {
    const card = {
      id: 9,
      name: "Card",
      type: "credit" as const,
      current_balance: 250,
      interest_rate: 0,
      closed: false,
    };
    const r = computeScenario(inputs({ mode: "now", price: 400, payFromAccountId: 9 }), {
      ...CTX,
      accounts: [...ACCOUNTS, card],
    });
    expect(r.payNow).toMatchObject({
      owed: true,
      balanceBeforePence: 25000,
      balanceAfterPence: 65000,
    });
  });

  it("goes negative when the price is more than the balance", () => {
    const r = computeScenario(inputs({ mode: "now", price: 2000, payFromAccountId: 1 }), CTX);
    expect(r.payNow!.balanceAfterPence).toBe(-50000);
  });

  it("reads an account with no balance yet as £0", () => {
    const r = computeScenario(inputs({ mode: "now", price: 10, payFromAccountId: 5 }), CTX);
    expect(r.payNow!.balanceAfterPence).toBe(-1000);
  });

  it("has nothing to show without an open account", () => {
    expect(computeScenario(inputs({ mode: "now", payFromAccountId: null }), CTX).payNow).toBeNull();
    expect(computeScenario(inputs({ mode: "now", payFromAccountId: 3 }), CTX).payNow).toBeNull();
  });

  it("ignores funding sources", () => {
    const r = computeScenario(
      inputs({ mode: "now", payFromAccountId: 1, sources: [{ kind: "unallocated", amount: 50 }] }),
      CTX,
    );
    expect(r.sources).toEqual([]);
  });

  it("leaves the baseline surplus unchanged", () => {
    const r = computeScenario(inputs({ mode: "now", payFromAccountId: 1 }), CTX);
    expect(r.baseline).toEqual({
      monthsUsed: 3,
      surplusBeforePence: 40000,
      surplusAfterPence: 40000,
    });
  });
});

describe("computeScenario: funding sources", () => {
  // £1,200 over 12 months at 0% → £100 a month.
  const monthly = (sources: ScenarioInputs["sources"]) => computeScenario(inputs({ sources }), CTX);

  it("shows Left to budget before and after", () => {
    const r = monthly([{ kind: "unallocated", amount: 100 }]);
    expect(r.sources).toEqual([
      { kind: "unallocated", amountPence: 10000, beforePence: 120025, afterPence: 110025 },
    ]);
    expect(r.unassignedPence).toBe(0);
  });

  it("shows each envelope before and after, split across several", () => {
    const r = monthly([
      { kind: "envelope", envelopeId: 101, amount: 70 },
      { kind: "envelope", envelopeId: 102, amount: 30 },
    ]);
    expect(r.sources).toEqual([
      {
        kind: "envelope",
        envelopeId: 101,
        label: "Groceries",
        amountPence: 7000,
        beforePence: 15000,
        afterPence: 8000,
      },
      {
        kind: "envelope",
        envelopeId: 102,
        label: "Eating out",
        amountPence: 3000,
        beforePence: 5025,
        afterPence: 2025,
      },
    ]);
    expect(r.unassignedPence).toBe(0);
  });

  it("lets an envelope go negative, with no other change", () => {
    const r = monthly([{ kind: "envelope", envelopeId: 102, amount: 100 }]);
    expect(r.sources[0]).toMatchObject({ beforePence: 5025, afterPence: -4975 });
  });

  it("shows how long a savings account would last", () => {
    const r = monthly([{ kind: "savings", accountId: 2, amount: 100 }]);
    expect(r.sources).toEqual([
      {
        kind: "savings",
        accountId: 2,
        name: "Easy Saver",
        amountPence: 10000,
        balancePence: 300000,
        lastsMonths: 30,
      },
    ]);
  });

  it("combines rows naming the same source", () => {
    const r = monthly([
      { kind: "envelope", envelopeId: 101, amount: 40 },
      { kind: "unallocated", amount: 20 },
      { kind: "envelope", envelopeId: 101, amount: 40 },
    ]);
    expect(r.sources).toHaveLength(2);
    expect(r.sources[0]).toMatchObject({ envelopeId: 101, amountPence: 8000, afterPence: 7000 });
    expect(r.unassignedPence).toBe(0);
  });

  it("reports what isn't assigned yet, or what's assigned over the cost", () => {
    expect(monthly([]).unassignedPence).toBe(10000);
    expect(monthly([{ kind: "unallocated", amount: 60 }]).unassignedPence).toBe(4000);
    expect(monthly([{ kind: "unallocated", amount: 130 }]).unassignedPence).toBe(-3000);
  });

  it("leaves out sources that no longer exist", () => {
    const r = monthly([
      { kind: "envelope", envelopeId: 999, amount: 50 },
      { kind: "savings", accountId: 3, amount: 50 },
      { kind: "savings", accountId: 999, amount: 50 },
    ]);
    expect(r.sources).toEqual([]);
    expect(r.unassignedPence).toBe(10000);
  });

  it("can't use Left to budget or envelopes without a budget", () => {
    const r = computeScenario(
      inputs({
        sources: [
          { kind: "unallocated", amount: 50 },
          { kind: "envelope", envelopeId: 101, amount: 50 },
        ],
      }),
      { ...CTX, budget: null },
    );
    expect(r.sources).toEqual([]);
  });

  it("treats a negative amount as nothing", () => {
    const r = monthly([{ kind: "unallocated", amount: -50 }]);
    expect(r.sources[0]).toMatchObject({ amountPence: 0, afterPence: 120025 });
  });
});

describe("computeScenario: baseline", () => {
  it("takes the monthly cost off the average surplus", () => {
    const r = computeScenario(inputs(), CTX);
    expect(r.baseline).toEqual({
      monthsUsed: 3,
      surplusBeforePence: 40000,
      surplusAfterPence: 30000,
    });
  });

  it("goes negative, and starts negative, without comment", () => {
    const r = computeScenario(inputs(), {
      ...CTX,
      baseline: { months_used: 2, avg_surplus: -50 },
    });
    expect(r.baseline).toEqual({
      monthsUsed: 2,
      surplusBeforePence: -5000,
      surplusAfterPence: -15000,
    });
  });

  it("is null with no full month of history", () => {
    expect(
      computeScenario(inputs(), { ...CTX, baseline: { months_used: 0, avg_surplus: 0 } }).baseline,
    ).toBeNull();
    expect(computeScenario(inputs(), { ...CTX, baseline: null }).baseline).toBeNull();
  });
});

describe("computeScenario: inputs", () => {
  it("trims the label and floors a negative price at 0", () => {
    const r = computeScenario(inputs({ label: "  Bike ", price: -10 }), CTX);
    expect(r.label).toBe("Bike");
    expect(r.pricePence).toBe(0);
    expect(r.monthlyCostPence).toBe(0);
  });
});

// BUDGET: income £2,600.50; allocated £1,400.25 (Bills £1,200, Everyday
// £200.25); Left to budget £1,200.25. Safe to spend: flexible Everyday's
// (150 − 80) + (50.25 − 10) = £110.25.
describe("computeScenario: budget plan", () => {
  it("adds the monthly cost as a What if envelope", () => {
    const b = computeScenario(inputs(), CTX).budget!;
    expect(b.incomePence).toBe(260050);
    expect(b.whatIfPence).toBe(10000);
    expect(b.leftBeforePence).toBe(120025);
    expect(b.leftAfterPence).toBe(110025);
    expect(b.safeToSpendBeforePence).toBe(11025);
    expect(b.safeToSpendAfterPence).toBe(11025);
    expect(b.groups).toEqual([
      { id: 10, name: "Bills", color: "#000000", beforePence: 120000, afterPence: 120000 },
      { id: 11, name: "Everyday", color: "#111111", beforePence: 20025, afterPence: 20025 },
    ]);
  });

  it("reduces the picked envelopes and leaves savings out of the Budget", () => {
    const b = computeScenario(
      inputs({
        sources: [
          { kind: "envelope", envelopeId: 101, amount: 30 },
          { kind: "savings", accountId: 2, amount: 20 },
          { kind: "unallocated", amount: 50 },
        ],
      }),
      CTX,
    ).budget!;
    expect(b.whatIfPence).toBe(8000);
    expect(b.groups[1]).toMatchObject({ beforePence: 20025, afterPence: 17025 });
    // £2,600.50 − (£1,200 + £170.25) − £80 = £1,150.25: the £50 from Left to budget.
    expect(b.leftAfterPence).toBe(115025);
    expect(b.safeToSpendAfterPence).toBe(8025);
  });

  it("doesn't change safe to spend for a fixed envelope", () => {
    const b = computeScenario(
      inputs({ sources: [{ kind: "envelope", envelopeId: 100, amount: 100 }] }),
      CTX,
    ).budget!;
    expect(b.groups[0].afterPence).toBe(110000);
    expect(b.safeToSpendAfterPence).toBe(11025);
    expect(b.leftAfterPence).toBe(120025);
  });

  it("adds nothing to the Budget when savings cover the whole cost", () => {
    const b = computeScenario(
      inputs({ sources: [{ kind: "savings", accountId: 2, amount: 100 }] }),
      CTX,
    ).budget!;
    expect(b.whatIfPence).toBe(0);
    expect(b.leftAfterPence).toBe(b.leftBeforePence);
  });

  it("is null for pay now, with no monthly cost, or without a budget", () => {
    expect(computeScenario(inputs({ mode: "now" }), CTX).budget).toBeNull();
    expect(computeScenario(inputs({ price: 0 }), CTX).budget).toBeNull();
    expect(computeScenario(inputs(), { ...CTX, budget: null }).budget).toBeNull();
  });
});
