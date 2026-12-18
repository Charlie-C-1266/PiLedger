import { useBudget } from "../hooks/useBudget";
import { useAccounts } from "../hooks/useAccounts";
import { useCashflowBaseline } from "../hooks/useCashflowBaseline";
import { PageStagger, StaggerItem } from "../components/PageStagger";
import BaselineCard from "../components/whatif/BaselineCard";
import NoBudgetCard from "../components/whatif/NoBudgetCard";
import styles from "./WhatIf.module.css";

/**
 * What if: describe a purchase and see what it would do to your own numbers,
 * your Budget, your accounts and your average monthly surplus. It shows the
 * effect and never judges it.
 *
 * This is the screen's frame and data: the inputs, result and impact cards
 * arrive in later phases (see the What if plan).
 */
export default function WhatIf() {
  const budget = useBudget();
  const accounts = useAccounts();
  const baseline = useCashflowBaseline();

  const isLoading = budget.isLoading || accounts.isLoading || baseline.isLoading;
  const isError = budget.isError || accounts.isError || baseline.isError;
  const hasBudget =
    !!budget.data && (budget.data.incomes.length > 0 || budget.data.groups.length > 0);

  return (
    <PageStagger className={styles.page}>
      <StaggerItem className={styles.header}>
        <h1 className={styles.title}>What if</h1>
        <p className={styles.lead}>
          Describe a purchase to see what it would do to your budget, your accounts and your average
          monthly surplus.
        </p>
      </StaggerItem>

      {isLoading && (
        <StaggerItem className={styles.status} role="status">
          Loading…
        </StaggerItem>
      )}

      {!isLoading && isError && (
        <StaggerItem className={styles.status} role="alert">
          Your figures couldn&rsquo;t be loaded. Refresh the page to try again.
        </StaggerItem>
      )}

      {!isLoading && !isError && baseline.data && (
        <StaggerItem className={styles.layout}>
          <div className={styles.left}>{!hasBudget && <NoBudgetCard />}</div>
          <div className={styles.rail}>
            <BaselineCard baseline={baseline.data} />
          </div>
        </StaggerItem>
      )}
    </PageStagger>
  );
}
