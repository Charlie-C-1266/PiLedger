import { addMonths } from "./finance";
import type { ScenarioResult } from "./scenario";

/**
 * The result in one or two plain sentences, for a visually hidden summary at
 * the top of the result card: what it is, its price and how it's paid, and
 * the one figure that sums up that way of paying. Facts only, like the rest
 * of the screen. `money` formats pence.
 */
export function resultSummary(scenario: ScenarioResult, money: (pence: number) => string): string {
  if (scenario.pricePence === 0) return "";
  const what = `${scenario.label || "This purchase"}: ${money(scenario.pricePence)}`;

  if (scenario.mode === "now") {
    const p = scenario.payNow;
    if (!p) return `${what}, paid now.`;
    return p.owed
      ? `${what}, paid now by ${p.accountName}, taking what you owe to ${money(p.balanceAfterPence)}.`
      : `${what}, paid now from ${p.accountName}, leaving ${money(p.balanceAfterPence)}.`;
  }

  if (scenario.mode === "save" && scenario.save) {
    const s = scenario.save;
    if (s.months === 0) return `${what}, already covered by what you've saved.`;
    if (!Number.isFinite(s.months))
      return `${what}, saved up at ${money(s.monthlyPence)} a month, which doesn't reach the price.`;
    return `${what}, saved up at ${money(s.monthlyPence)} a month, reaching it in ${addMonths(s.months)}.`;
  }

  const f = scenario.finance!;
  return `${what}, paid monthly at ${money(f.monthlyPence)} a month for ${f.termMonths} ${
    f.termMonths === 1 ? "month" : "months"
  }, ${money(f.totalRepayablePence)} in total.`;
}
