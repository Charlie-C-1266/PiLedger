import type { FundingSource, PayMode, ScenarioInputs } from "./scenario";

// The What if inputs as the form holds them (text fields as typed), and the
// one conversion to the `ScenarioInputs` that `computeScenario` takes. Kept
// apart from the components so the parsing rules are tested in one place.

/** Which source a "Paid from" row names: `unallocated`, `envelope:<id>`, `savings:<id>`, or "" for none chosen yet. */
export type SourceKey = "" | "unallocated" | `envelope:${number}` | `savings:${number}`;

/** One "Paid from" row: a source the user picked and its monthly amount, as typed. */
export interface SourceRow {
  /** Stable React key; not sent anywhere. */
  id: number;
  source: SourceKey;
  amount: string;
  /** True until the user types an amount: a lone row like this follows the monthly cost. */
  auto: boolean;
}

export interface WhatIfForm {
  label: string;
  price: string;
  mode: PayMode;
  /** Pay now: account id, or "" for none chosen. */
  payFromAccountId: string;
  /** Save up: a target month, or a monthly amount. */
  saveBy: "date" | "amount";
  /** Save up by date: months from now. */
  saveMonths: number;
  /** Save up by amount: pounds a month. */
  saveMonthly: string;
  /** Save up: savings account id whose balance counts towards the price, or "". */
  startingAccountId: string;
  /** Save up: annual rate (%), or "" to use the starting account's. */
  saveRate: string;
  deposit: string;
  apr: string;
  termMonths: string;
  sources: SourceRow[];
}

export const DEFAULT_FORM: WhatIfForm = {
  label: "",
  price: "",
  mode: "now",
  payFromAccountId: "",
  saveBy: "date",
  saveMonths: 12,
  saveMonthly: "",
  startingAccountId: "",
  saveRate: "",
  deposit: "",
  apr: "",
  termMonths: "24",
  sources: [],
};

/**
 * A typed amount as a number: commas and a leading £ are allowed, anything
 * else that isn't a finite number reads as `null`. Blank is `null` too.
 */
export function parseAmount(text: string): number | null {
  const cleaned = text.trim().replace(/^£/, "").replace(/,/g, "");
  if (cleaned === "") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/** True when a field holds something that isn't an amount (blank is fine). */
export function isInvalidAmount(text: string): boolean {
  return text.trim() !== "" && parseAmount(text) === null;
}

/** A source key as the `FundingSource` it names, with an amount; `null` for none chosen. */
export function toFundingSource(key: SourceKey, amount: number): FundingSource | null {
  if (key === "unallocated") return { kind: "unallocated", amount };
  if (key.startsWith("envelope:"))
    return { kind: "envelope", envelopeId: Number(key.slice(9)), amount };
  if (key.startsWith("savings:"))
    return { kind: "savings", accountId: Number(key.slice(8)), amount };
  return null;
}

const idOrNull = (text: string): number | null => (text === "" ? null : Number(text));

/** The form as the scenario's inputs. Blank or unreadable amounts read as 0. */
export function toScenarioInputs(form: WhatIfForm): ScenarioInputs {
  const amount = (text: string) => parseAmount(text) ?? 0;
  return {
    label: form.label,
    price: amount(form.price),
    mode: form.mode,
    payFromAccountId: idOrNull(form.payFromAccountId),
    save:
      form.saveBy === "date"
        ? { by: "date", months: form.saveMonths }
        : { by: "amount", monthly: amount(form.saveMonthly) },
    startingAccountId: idOrNull(form.startingAccountId),
    saveRatePct: parseAmount(form.saveRate),
    deposit: amount(form.deposit),
    aprPct: amount(form.apr),
    termMonths: amount(form.termMonths),
    sources: form.sources
      .map((row) => toFundingSource(row.source, amount(row.amount)))
      .filter((s): s is FundingSource => s !== null),
  };
}

/** Pounds to the text an amount field shows: whole pounds without pence, else two places. */
export function amountText(pounds: number): string {
  if (pounds <= 0) return "";
  return Number.isInteger(pounds) ? String(pounds) : pounds.toFixed(2);
}

/**
 * A new, empty "Paid from" row. Its amount starts at what's still unassigned
 * (all of the monthly cost for the first row), so a single source covers the
 * cost without retyping it. No source is picked: that's the user's choice.
 */
export function newSourceRow(id: number, unassignedPence: number): SourceRow {
  return { id, source: "", amount: amountText(Math.max(0, unassignedPence) / 100), auto: true };
}

/**
 * The form with a lone, untyped-in "Paid from" row set to the whole monthly
 * cost, so changing the price or term doesn't leave it stale. Once there are
 * several rows, or the user has typed an amount, rows keep what they hold.
 */
export function followCost(form: WhatIfForm, monthlyCostPence: number): WhatIfForm {
  const [only] = form.sources;
  if (form.sources.length !== 1 || !only.auto) return form;
  const amount = amountText(monthlyCostPence / 100);
  return amount === only.amount ? form : { ...form, sources: [{ ...only, amount }] };
}
