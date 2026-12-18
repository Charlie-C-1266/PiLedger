import type { Account, Budget } from "../../types";
import { contributionForGoal, monthsToSave, paymentForFinance } from "./finance";
import { flexibleRemaining } from "../budgetTotals";
import { isDebtType } from "../accountTypes";

// Every figure the What if screen shows, as one pure function of what the
// user typed and their own PiLedger data. The screen only renders this.
//
// Numbers, not verdicts: nothing here says whether a result is good or bad.
// A figure that goes negative is just negative.
//
// Money: the API hands over pounds (`Budget`, `Account`, the cash-flow
// baseline). Everything this module returns is integer pence.
// The formulas in finance.ts work in pounds, so each figure is converted on
// the way in and rounded to the penny once on the way out. A monthly payment
// is rounded to the penny; totals (total repayable, total interest) are worked
// out from the exact payment and rounded once, so they are the true totals
// and a lender's final payment may differ from the others by a few pence.

/** How the user would pay: all at once, by saving up first, or monthly on finance. */
export type PayMode = "now" | "save" | "monthly";

/**
 * Where part of a monthly cost would come from, as the user picked it. PiLedger
 * never picks or suggests a source. `amount` is pounds a month.
 */
export type FundingSource =
  | { kind: "unallocated"; amount: number }
  | { kind: "envelope"; envelopeId: number; amount: number }
  | { kind: "savings"; accountId: number; amount: number };

/** How a save-up plan is given: a target date (in months from now), or a monthly amount. */
export type SavePlan = { by: "date"; months: number } | { by: "amount"; monthly: number };

/** What the user typed. Amounts are pounds, as the inputs hold them. */
export interface ScenarioInputs {
  label: string;
  price: number;
  mode: PayMode;
  /** Pay now: the account the money leaves. */
  payFromAccountId: number | null;
  /** Save up: the plan. */
  save: SavePlan;
  /** Save up: an account whose current balance counts towards the price. */
  startingAccountId: number | null;
  /** Save up: annual interest rate (%). `null` uses the starting account's rate, or 0 with none. */
  saveRatePct: number | null;
  /** Pay monthly: paid up front. */
  deposit: number;
  /** Pay monthly: APR (%). */
  aprPct: number;
  /** Pay monthly: term in months. */
  termMonths: number;
  /** Save up / pay monthly: where the monthly cost comes from. */
  sources: FundingSource[];
}

/** The parts of `GET /api/cashflow/baseline` the scenario uses. Pounds, base currency. */
export interface BaselineInput {
  months_used: number;
  avg_surplus: number;
}

export type ScenarioAccount = Pick<
  Account,
  "id" | "name" | "current_balance" | "interest_rate" | "closed"
> &
  Partial<Pick<Account, "type" | "currency">>;

/** The user's own data the scenario works from. */
export interface ScenarioContext {
  budget: Pick<Budget, "incomes" | "groups"> | null;
  accounts: ScenarioAccount[];
  baseline: BaselineInput | null;
}

export interface SaveFigures {
  /** The price less what the starting account already holds, never below 0. */
  targetPence: number;
  /** What the starting account holds, counted towards the price. */
  startingPence: number;
  ratePct: number;
  /** Months to reach the target: 0 when it's already covered, `Infinity` when the plan never reaches it. */
  months: number;
  /** What is put in each month. */
  monthlyPence: number;
  /** Total paid in: monthly amount × months. 0 when the plan never reaches the target. */
  totalSavedPence: number;
  /** Interest earned on the way: target less total paid in, never below 0. */
  interestEarnedPence: number;
}

export interface FinanceFigures {
  depositPence: number;
  /** The amount borrowed: price less deposit, never below 0. */
  principalPence: number;
  termMonths: number;
  aprPct: number;
  monthlyPence: number;
  /** Deposit plus every monthly payment. */
  totalRepayablePence: number;
  totalInterestPence: number;
}

export interface PayNowFigures {
  accountId: number;
  accountName: string;
  /** A credit or loan account, whose balance is what's owed: it rises by the price. */
  owed: boolean;
  /** The account's own currency, when known; its balances are in it. */
  currency: string | null;
  balanceBeforePence: number;
  balanceAfterPence: number;
}

/** What one picked source would look like after the change. Sources picked twice are combined. */
export type SourceEffect =
  | { kind: "unallocated"; amountPence: number; beforePence: number; afterPence: number }
  | {
      kind: "envelope";
      envelopeId: number;
      label: string;
      amountPence: number;
      beforePence: number;
      afterPence: number;
    }
  | {
      kind: "savings";
      accountId: number;
      name: string;
      amountPence: number;
      balancePence: number;
      /** Full monthly withdrawals the balance covers; `Infinity` when interest keeps up with them. */
      lastsMonths: number;
    };

/** One group's allocation before and after the envelopes the user picked are reduced. */
export interface GroupFigures {
  id: number;
  name: string;
  color: string;
  beforePence: number;
  afterPence: number;
}

/**
 * The Budget plan before and after, with the monthly cost added as a
 * hypothetical "What if" envelope (as Apply to Budget would add it) and the
 * envelopes the user picked reduced by their amounts. The part of the cost
 * paid from savings isn't in the Budget, so it isn't in the envelope either.
 */
export interface BudgetFigures {
  incomePence: number;
  groups: GroupFigures[];
  /** The hypothetical envelope: the monthly cost less what's paid from savings. */
  whatIfPence: number;
  leftBeforePence: number;
  /** Income less every envelope after the change, the What if one included. */
  leftAfterPence: number;
  /** Σ (budgeted − spent) across flexible groups, as on the Safe to spend card. May be negative. */
  safeToSpendBeforePence: number;
  safeToSpendAfterPence: number;
}

export interface BaselineFigures {
  monthsUsed: number;
  surplusBeforePence: number;
  /** The average surplus less the new monthly cost (unchanged for pay now). */
  surplusAfterPence: number;
}

export interface ScenarioResult {
  label: string;
  mode: PayMode;
  pricePence: number;
  /** The new monthly cost: 0 for pay now. */
  monthlyCostPence: number;
  save: SaveFigures | null;
  finance: FinanceFigures | null;
  payNow: PayNowFigures | null;
  sources: SourceEffect[];
  /** Monthly cost not yet given a source. Negative when the sources add up to more than the cost. */
  unassignedPence: number;
  /** `null` with no full month of history yet. */
  baseline: BaselineFigures | null;
  /** `null` for pay now, with no monthly cost, or with no Budget. */
  budget: BudgetFigures | null;
}

/** Pounds to integer pence. Non-finite input reads as 0. */
export function toPence(pounds: number): number {
  return Number.isFinite(pounds) ? Math.round(pounds * 100) : 0;
}

/** A pounds input that can't be negative or non-finite. */
function nonNegative(pounds: number): number {
  return Number.isFinite(pounds) && pounds > 0 ? pounds : 0;
}

/** Longest a savings account is followed when working out how long it lasts. */
const MAX_DRAWDOWN_MONTHS = 600;

/**
 * Full monthly withdrawals of `withdrawal` a balance covers, compounding
 * monthly at `annualRatePct`. `Infinity` when interest keeps up with the
 * withdrawals (or there are none) for the whole horizon.
 */
export function monthsBalanceLasts(
  balance: number,
  withdrawal: number,
  annualRatePct: number,
): number {
  if (withdrawal <= 0) return Infinity;
  const i = Math.max(0, annualRatePct) / 100 / 12;
  let bal = Math.max(0, balance);
  for (let n = 0; n < MAX_DRAWDOWN_MONTHS; n++) {
    bal = bal * (1 + i);
    if (bal < withdrawal) return n;
    bal -= withdrawal;
  }
  return Infinity;
}

/** What `monthly` paid in at the end of each month grows to after `months`, compounding monthly. */
function savedAfter(monthly: number, months: number, annualRatePct: number): number {
  const i = annualRatePct / 100 / 12;
  if (i === 0) return monthly * months;
  return (monthly * (Math.pow(1 + i, months) - 1)) / i;
}

function openAccount(accounts: ScenarioAccount[], id: number | null): ScenarioAccount | null {
  if (id === null) return null;
  return accounts.find((a) => a.id === id && !a.closed) ?? null;
}

function saveFigures(inputs: ScenarioInputs, accounts: ScenarioAccount[]): SaveFigures {
  const price = nonNegative(inputs.price);
  const starting = openAccount(accounts, inputs.startingAccountId);
  const startingBalance = nonNegative(starting?.current_balance ?? 0);
  const ratePct = nonNegative(inputs.saveRatePct ?? starting?.interest_rate ?? 0);
  // Rounded to the penny before clamping, so float noise can't leave a
  // covered price a fraction of a penny short.
  const target = Math.max(0, toPence(price - startingBalance) / 100);

  let months: number;
  let monthly: number;
  if (target === 0) {
    months = 0;
    monthly = 0;
  } else if (inputs.save.by === "date") {
    months = Math.max(1, Math.round(inputs.save.months));
    monthly = contributionForGoal(target, months, ratePct);
  } else {
    monthly = nonNegative(inputs.save.monthly);
    months = monthsToSave(target, monthly, ratePct);
  }

  const reached = Number.isFinite(months);
  const totalSavedPence = reached ? toPence(monthly * months) : 0;
  return {
    targetPence: toPence(target),
    startingPence: toPence(Math.min(startingBalance, price)),
    ratePct,
    months,
    monthlyPence: toPence(monthly),
    totalSavedPence,
    // What the pot holds when the target is reached, less what went in. A
    // fixed monthly amount usually overshoots in its last month, so this is
    // worked out from the pot, not from the target.
    interestEarnedPence: reached
      ? Math.max(0, toPence(savedAfter(monthly, months, ratePct)) - totalSavedPence)
      : 0,
  };
}

function financeFigures(inputs: ScenarioInputs): FinanceFigures {
  const price = nonNegative(inputs.price);
  const deposit = Math.min(nonNegative(inputs.deposit), price);
  const principal = price - deposit;
  const termMonths = Math.max(1, Math.round(nonNegative(inputs.termMonths)));
  const aprPct = nonNegative(inputs.aprPct);
  const payment = paymentForFinance(principal, termMonths, aprPct);
  const totalRepayablePence = toPence(deposit + payment * termMonths);
  return {
    depositPence: toPence(deposit),
    principalPence: toPence(principal),
    termMonths,
    aprPct,
    monthlyPence: toPence(payment),
    totalRepayablePence,
    totalInterestPence: Math.max(0, totalRepayablePence - toPence(price)),
  };
}

function payNowFigures(inputs: ScenarioInputs, accounts: ScenarioAccount[]): PayNowFigures | null {
  const account = openAccount(accounts, inputs.payFromAccountId);
  if (account === null) return null;
  const before = toPence(account.current_balance ?? 0);
  const price = toPence(nonNegative(inputs.price));
  const owed = account.type !== undefined && isDebtType(account.type);
  return {
    accountId: account.id,
    accountName: account.name,
    owed,
    currency: account.currency ?? null,
    balanceBeforePence: before,
    balanceAfterPence: owed ? before + price : before - price,
  };
}

/** Left to budget: monthly income less everything allocated, in pence. */
export function leftToBudgetPence(budget: Pick<Budget, "incomes" | "groups">): number {
  const income = budget.incomes.reduce((sum, i) => sum + toPence(i.amount), 0);
  const allocated = budget.groups.reduce(
    (sum, g) => sum + g.envelopes.reduce((s, e) => s + toPence(e.budgeted), 0),
    0,
  );
  return income - allocated;
}

/**
 * The effect of each picked source, in the order first picked. Rows naming
 * the same source are combined; rows naming an envelope or account that no
 * longer exists (or a closed account) are left out.
 */
function sourceEffects(sources: FundingSource[], ctx: ScenarioContext): SourceEffect[] {
  const totals = new Map<string, { source: FundingSource; pence: number }>();
  for (const source of sources) {
    const key =
      source.kind === "unallocated"
        ? "unallocated"
        : source.kind === "envelope"
          ? `envelope:${source.envelopeId}`
          : `savings:${source.accountId}`;
    const pence = toPence(nonNegative(source.amount));
    const seen = totals.get(key);
    if (seen) seen.pence += pence;
    else totals.set(key, { source, pence });
  }

  const effects: SourceEffect[] = [];
  for (const { source, pence } of totals.values()) {
    if (source.kind === "unallocated") {
      if (ctx.budget === null) continue;
      const before = leftToBudgetPence(ctx.budget);
      effects.push({
        kind: "unallocated",
        amountPence: pence,
        beforePence: before,
        afterPence: before - pence,
      });
    } else if (source.kind === "envelope") {
      const envelope = ctx.budget?.groups
        .flatMap((g) => g.envelopes)
        .find((e) => e.id === source.envelopeId);
      if (!envelope) continue;
      const before = toPence(envelope.budgeted);
      effects.push({
        kind: "envelope",
        envelopeId: envelope.id,
        label: envelope.label,
        amountPence: pence,
        beforePence: before,
        afterPence: before - pence,
      });
    } else {
      const account = openAccount(ctx.accounts, source.accountId);
      if (account === null) continue;
      const balance = account.current_balance ?? 0;
      effects.push({
        kind: "savings",
        accountId: account.id,
        name: account.name,
        amountPence: pence,
        balancePence: toPence(balance),
        lastsMonths: monthsBalanceLasts(balance, pence / 100, account.interest_rate),
      });
    }
  }
  return effects;
}

function budgetFigures(
  budget: NonNullable<ScenarioContext["budget"]>,
  sources: SourceEffect[],
  monthlyCostPence: number,
): BudgetFigures {
  const cut = new Map<number, number>();
  let fromSavings = 0;
  for (const s of sources) {
    if (s.kind === "envelope") cut.set(s.envelopeId, s.amountPence);
    if (s.kind === "savings") fromSavings += s.amountPence;
  }
  const groups = budget.groups.map((g) => {
    const before = g.envelopes.reduce((sum, e) => sum + toPence(e.budgeted), 0);
    const reduced = g.envelopes.reduce((sum, e) => sum + (cut.get(e.id) ?? 0), 0);
    return {
      id: g.id,
      name: g.name,
      color: g.color,
      beforePence: before,
      afterPence: before - reduced,
    };
  });
  // Safe to spend after: flexible envelopes reduced; the What if envelope
  // is a fixed cost, so it isn't flexible.
  const flexCut = budget.groups
    .filter((g) => g.flexible)
    .reduce((sum, g) => sum + g.envelopes.reduce((a, e) => a + (cut.get(e.id) ?? 0), 0), 0);
  const income = budget.incomes.reduce((sum, i) => sum + toPence(i.amount), 0);
  const whatIfPence = Math.max(0, monthlyCostPence - fromSavings);
  const safeBefore = toPence(flexibleRemaining(budget.groups));
  return {
    incomePence: income,
    groups,
    whatIfPence,
    leftBeforePence: leftToBudgetPence(budget),
    leftAfterPence: income - groups.reduce((sum, g) => sum + g.afterPence, 0) - whatIfPence,
    safeToSpendBeforePence: safeBefore,
    safeToSpendAfterPence: safeBefore - flexCut,
  };
}

/** Every figure on the What if screen. */
export function computeScenario(inputs: ScenarioInputs, ctx: ScenarioContext): ScenarioResult {
  const save = inputs.mode === "save" ? saveFigures(inputs, ctx.accounts) : null;
  const finance = inputs.mode === "monthly" ? financeFigures(inputs) : null;
  const payNow = inputs.mode === "now" ? payNowFigures(inputs, ctx.accounts) : null;
  // A plan that never reaches its target still costs its monthly amount.
  const monthlyCostPence = save?.monthlyPence ?? finance?.monthlyPence ?? 0;

  const sources = inputs.mode === "now" ? [] : sourceEffects(inputs.sources, ctx);
  const assigned = sources.reduce((sum, s) => sum + s.amountPence, 0);

  const baseline =
    ctx.baseline && ctx.baseline.months_used > 0
      ? {
          monthsUsed: ctx.baseline.months_used,
          surplusBeforePence: toPence(ctx.baseline.avg_surplus),
          surplusAfterPence: toPence(ctx.baseline.avg_surplus) - monthlyCostPence,
        }
      : null;

  return {
    label: inputs.label.trim(),
    mode: inputs.mode,
    pricePence: toPence(nonNegative(inputs.price)),
    monthlyCostPence,
    save,
    finance,
    payNow,
    sources,
    unassignedPence: inputs.mode === "now" ? 0 : monthlyCostPence - assigned,
    baseline,
    budget:
      ctx.budget && inputs.mode !== "now" && monthlyCostPence > 0
        ? budgetFigures(ctx.budget, sources, monthlyCostPence)
        : null,
  };
}
