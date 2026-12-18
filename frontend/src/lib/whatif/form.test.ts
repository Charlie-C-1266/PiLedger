import { describe, it, expect } from "vitest";
import {
  DEFAULT_FORM,
  amountText,
  followCost,
  isInvalidAmount,
  newSourceRow,
  parseAmount,
  toFundingSource,
  toScenarioInputs,
  type WhatIfForm,
} from "./form";

const form = (patch: Partial<WhatIfForm> = {}): WhatIfForm => ({ ...DEFAULT_FORM, ...patch });

describe("parseAmount", () => {
  it("reads plain, comma'd and £-prefixed amounts", () => {
    expect(parseAmount("1200")).toBe(1200);
    expect(parseAmount(" 1,200.50 ")).toBe(1200.5);
    expect(parseAmount("£99")).toBe(99);
    expect(parseAmount("-5")).toBe(-5);
  });

  it("is null for blank or unreadable text", () => {
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("   ")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
    expect(parseAmount("12..5")).toBeNull();
  });
});

describe("isInvalidAmount", () => {
  it("flags unreadable text but not blank", () => {
    expect(isInvalidAmount("abc")).toBe(true);
    expect(isInvalidAmount("")).toBe(false);
    expect(isInvalidAmount("12")).toBe(false);
  });
});

describe("toFundingSource", () => {
  it("maps each key to its source", () => {
    expect(toFundingSource("unallocated", 5)).toEqual({ kind: "unallocated", amount: 5 });
    expect(toFundingSource("envelope:12", 5)).toEqual({
      kind: "envelope",
      envelopeId: 12,
      amount: 5,
    });
    expect(toFundingSource("savings:3", 5)).toEqual({ kind: "savings", accountId: 3, amount: 5 });
  });

  it("is null when no source is chosen", () => {
    expect(toFundingSource("", 5)).toBeNull();
  });
});

describe("toScenarioInputs", () => {
  it("starts as an empty pay-now scenario", () => {
    expect(toScenarioInputs(DEFAULT_FORM)).toEqual({
      label: "",
      price: 0,
      mode: "now",
      payFromAccountId: null,
      save: { by: "date", months: 12 },
      startingAccountId: null,
      saveRatePct: null,
      deposit: 0,
      aprPct: 0,
      termMonths: 24,
      sources: [],
    });
  });

  it("parses amounts and ids, reading blanks and nonsense as 0", () => {
    const inputs = toScenarioInputs(
      form({
        label: "Bike",
        price: "1,500",
        mode: "monthly",
        payFromAccountId: "4",
        deposit: "abc",
        apr: "9.9",
        termMonths: "36",
      }),
    );
    expect(inputs).toMatchObject({
      label: "Bike",
      price: 1500,
      mode: "monthly",
      payFromAccountId: 4,
      deposit: 0,
      aprPct: 9.9,
      termMonths: 36,
    });
  });

  it("gives a save-up plan by date or by amount", () => {
    expect(toScenarioInputs(form({ saveBy: "date", saveMonths: 18 })).save).toEqual({
      by: "date",
      months: 18,
    });
    expect(toScenarioInputs(form({ saveBy: "amount", saveMonthly: "250" })).save).toEqual({
      by: "amount",
      monthly: 250,
    });
  });

  it("uses the starting account's rate when none is typed", () => {
    expect(toScenarioInputs(form({ saveRate: "" })).saveRatePct).toBeNull();
    expect(toScenarioInputs(form({ saveRate: "4.5" })).saveRatePct).toBe(4.5);
    expect(toScenarioInputs(form({ startingAccountId: "7" })).startingAccountId).toBe(7);
  });

  it("keeps only rows with a source chosen", () => {
    const inputs = toScenarioInputs(
      form({
        sources: [
          { id: 1, source: "envelope:2", amount: "40", auto: false },
          { id: 2, source: "", amount: "30", auto: false },
          { id: 3, source: "unallocated", amount: "", auto: true },
        ],
      }),
    );
    expect(inputs.sources).toEqual([
      { kind: "envelope", envelopeId: 2, amount: 40 },
      { kind: "unallocated", amount: 0 },
    ]);
  });
});

describe("amountText", () => {
  it("shows whole pounds plainly and pence to two places", () => {
    expect(amountText(100)).toBe("100");
    expect(amountText(87.5)).toBe("87.50");
    expect(amountText(0)).toBe("");
  });
});

describe("newSourceRow", () => {
  it("starts with what's unassigned and no source picked", () => {
    expect(newSourceRow(1, 10050)).toEqual({ id: 1, source: "", amount: "100.50", auto: true });
  });

  it("starts blank once everything is assigned", () => {
    expect(newSourceRow(2, 0).amount).toBe("");
    expect(newSourceRow(3, -500).amount).toBe("");
  });
});

describe("followCost", () => {
  const row = (amount: string, auto: boolean, id = 1) => ({
    id,
    source: "unallocated" as const,
    amount,
    auto,
  });

  it("keeps a lone untouched row on the whole monthly cost", () => {
    const out = followCost(form({ sources: [row("100", true)] }), 12550);
    expect(out.sources[0].amount).toBe("125.50");
  });

  it("returns the same form when nothing changes", () => {
    const f = form({ sources: [row("100", true)] });
    expect(followCost(f, 10000)).toBe(f);
  });

  it("leaves a row the user typed into alone", () => {
    const f = form({ sources: [row("60", false)] });
    expect(followCost(f, 12550)).toBe(f);
  });

  it("leaves several rows alone", () => {
    const f = form({ sources: [row("60", true), row("40", true, 2)] });
    expect(followCost(f, 12550)).toBe(f);
  });

  it("clears the row when there's no monthly cost", () => {
    expect(followCost(form({ sources: [row("100", true)] }), 0).sources[0].amount).toBe("");
  });
});
