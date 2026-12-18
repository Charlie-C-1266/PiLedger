import { useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";

/**
 * Single source of truth for "what a change touches" — the React Query caches
 * that must be refetched after each kind of mutation.
 *
 * Before this existed, every mutating modal hand-rolled its own
 * `invalidateQueries` list, and those lists had drifted: adding a transaction
 * never refreshed the net-worth trend, nothing refreshed the per-account
 * history chart or savings projections, and a rate change left the budget's
 * (FX-converted) spend stale. Centralising the ripple sets here keeps them in
 * lock-step — `useInvalidate.test.ts` pins each one.
 *
 * Keys rely on TanStack Query's prefix matching: invalidating `["networth"]`
 * also invalidates `["networth", "30D"]`, `["transactions", filters]`, etc.
 */
export function useInvalidate() {
  const qc = useQueryClient();
  return useMemo(() => {
    const bust = (...keys: string[]) =>
      keys.forEach((key) => qc.invalidateQueries({ queryKey: [key] }));

    const ripple = {
      /** An account was created/edited or a balance was recorded: balances and
       *  every net-worth view derived from them change (but not transactions).
       *  Closing an account or changing its type also changes which accounts
       *  the What if cash-flow baseline counts. */
      accountChanged: () =>
        bust(
          "accounts",
          "account-activity",
          "account-history",
          "account-projection",
          "summary",
          "networth",
          "history-all",
          "projections",
          "cashflow",
        ),

      /** A balance was recorded by hand. As well as the account ripple, a
       *  changed balance records a Balance adjustment transaction, so the
       *  transaction lists go stale too (budget spend doesn't: adjustments
       *  aren't spending). */
      balanceRecorded: () => {
        ripple.accountChanged();
        bust("transactions");
      },

      /** A transaction was created/edited/deleted, or a transfer was made — and
       *  also an account *deletion*, which cascades its transactions. Adjusts a
       *  balance (so the whole net-worth picture moves) and may change budget
       *  spend. The widest money-flow ripple. */
      transactionChanged: () =>
        bust(
          "transactions",
          "accounts",
          "account-activity",
          "account-history",
          "account-projection",
          "summary",
          "networth",
          "history-all",
          "projections",
          "budget",
          "cashflow",
        ),

      /** A goal was created/edited/deleted. */
      goalChanged: () => bust("goals"),

      /** A scheduled item was created/edited/deleted: the list and any
       *  expanded calendar occurrences go stale. Items now create transactions
       *  (auto-post, Post now) and tag them with the item, so a change to one
       *  also carries the whole transactionChanged ripple — which includes
       *  the account projections built from scheduled items. */
      subscriptionChanged: () => {
        bust("subscriptions", "occurrences");
        ripple.transactionChanged();
      },

      /** A budget income/group/envelope changed (structure or allocation). */
      budgetChanged: () => bust("budget"),

      /** A custom transaction category was added or removed. */
      categoryChanged: () => bust("categories"),

      /** A personal access token was minted or revoked. */
      tokenChanged: () => bust("tokens"),

      /** The base currency changed: the server re-scales the stored rates, and
       *  every figure the app reports is denominated in it — so this is the
       *  widest ripple of all, the rates one plus the balance-derived views. */
      baseCurrencyChanged: () =>
        bust(
          "prefs",
          "rates",
          "summary",
          "networth",
          "budget",
          "history-all",
          "projections",
          "cashflow",
        ),

      /** An FX rate changed: re-converts every foreign balance into the base
       *  currency, so summary, net-worth trend, (converted) budget spend and
       *  the cash-flow baseline move. */
      ratesChanged: () => bust("rates", "summary", "networth", "budget", "cashflow"),
    };
    return ripple;
  }, [qc]);
}
