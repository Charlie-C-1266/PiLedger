import { useMemo, useRef, useState } from "react";
import { useBudget } from "../hooks/useBudget";
import { useAccounts } from "../hooks/useAccounts";
import { useCashflowBaseline, type BaselineWindow } from "../hooks/useCashflowBaseline";
import { useAccountProjection } from "../hooks/useAccountProjection";
import { PageStagger, StaggerItem } from "../components/PageStagger";
import BaselineCard from "../components/whatif/BaselineCard";
import NoBudgetCard from "../components/whatif/NoBudgetCard";
import InputsCard from "../components/whatif/InputsCard";
import ResultCard from "../components/whatif/ResultCard";
import BudgetImpactCard from "../components/whatif/BudgetImpactCard";
import AccountImpactCard from "../components/whatif/AccountImpactCard";
import SalaryPanel from "../components/whatif/SalaryPanel";
import ActionsCard from "../components/whatif/ActionsCard";
import { DEFAULT_SALARY_PANEL, type SalaryPanelState } from "../lib/whatif/salaryNeeded";
import { accountImpact } from "../lib/whatif/accountImpact";
import { isDebtType } from "../lib/accountTypes";
import type { Period } from "../components/budget/period";
import {
  DEFAULT_FORM,
  followCost,
  newSourceRow,
  toScenarioInputs,
  type WhatIfForm,
} from "../lib/whatif/form";
import { computeScenario, type ScenarioContext } from "../lib/whatif/scenario";
import styles from "./WhatIf.module.css";

/**
 * What if: describe a purchase and see what it would do to your own numbers,
 * your Budget, your accounts and your average monthly surplus. It shows the
 * effect and never judges it.
 *
 * Everything typed lives here, in component state only: nothing is saved and
 * no amount goes in the URL. Each change recomputes the whole scenario.
 */
export default function WhatIf() {
  const budget = useBudget();
  const accounts = useAccounts();
  const [window, setWindow] = useState<BaselineWindow>(3);
  const [period, setPeriod] = useState<Period>("monthly");
  const baseline = useCashflowBaseline(window);
  const [form, setForm] = useState<WhatIfForm>(DEFAULT_FORM);
  const [pay, setPay] = useState<SalaryPanelState>(DEFAULT_SALARY_PANEL);
  const nextRowId = useRef(1);

  const openAccounts = useMemo(
    () => (accounts.data ?? []).filter((a) => !a.closed),
    [accounts.data],
  );
  const ctx = useMemo<ScenarioContext>(
    () => ({
      budget: budget.data ?? null,
      accounts: openAccounts,
      baseline: baseline.data ?? null,
    }),
    [budget.data, openAccounts, baseline.data],
  );
  // The monthly cost doesn't depend on where it's paid from, so work it out
  // first, then let a lone untouched "Paid from" row follow it.
  const costPence = computeScenario(toScenarioInputs(form), ctx).monthlyCostPence;
  const shownForm = followCost(form, costPence);
  const scenario = computeScenario(toScenarioInputs(shownForm), ctx);
  const currency = budget.data?.base_currency ?? baseline.data?.base_currency ?? "GBP";

  // Pay now: the paying account's projection, with the purchase applied.
  const payAccount =
    scenario.payNow && openAccounts.find((a) => a.id === scenario.payNow!.accountId);
  const projection = useAccountProjection(payAccount ? payAccount.id : 0, {
    enabled: !!payAccount,
  });
  const impact = useMemo(
    () =>
      payAccount && projection.data
        ? accountImpact(projection.data, scenario.pricePence, {
            owed: isDebtType(payAccount.type),
            low_balance_threshold: payAccount.low_balance_threshold,
          })
        : null,
    [payAccount, projection.data, scenario.pricePence],
  );

  const update = (patch: Partial<WhatIfForm>) => setForm({ ...shownForm, ...patch });
  const addSource = () =>
    setForm({
      ...shownForm,
      sources: [...shownForm.sources, newSourceRow(nextRowId.current++, scenario.unassignedPence)],
    });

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
          <div className={styles.left}>
            <InputsCard
              form={shownForm}
              onChange={update}
              onAddSource={addSource}
              accounts={openAccounts}
              budget={ctx.budget}
              scenario={scenario}
              currency={currency}
            />
            <ResultCard
              scenario={scenario}
              period={period}
              onPeriodChange={setPeriod}
              currency={currency}
              next30={impact?.next30 ?? null}
            />
            {hasBudget && scenario.budget && (
              <BudgetImpactCard
                scenario={scenario}
                budget={scenario.budget}
                period={period}
                currency={currency}
              />
            )}
            {payAccount && scenario.pricePence > 0 && (
              <AccountImpactCard
                account={payAccount}
                projection={projection}
                impact={impact}
                pricePence={scenario.pricePence}
                baseCurrency={currency}
              />
            )}
            {!hasBudget && <NoBudgetCard />}
          </div>
          <div className={styles.rail}>
            <BaselineCard
              baseline={baseline.data}
              window={window}
              onWindowChange={setWindow}
              effect={scenario.baseline}
              monthlyCostPence={scenario.monthlyCostPence}
            />
            {scenario.monthlyCostPence > 0 && (
              <SalaryPanel
                state={pay}
                onChange={(patch) => setPay({ ...pay, ...patch })}
                monthlyCostPence={scenario.monthlyCostPence}
                budgetIncome={(budget.data?.incomes ?? []).reduce((s, i) => s + i.amount, 0)}
                currency={currency}
              />
            )}
            <ActionsCard
              scenario={scenario}
              form={shownForm}
              budget={ctx.budget}
              currency={currency}
              onApplied={() => setForm(DEFAULT_FORM)}
            />
          </div>
        </StaggerItem>
      )}
    </PageStagger>
  );
}
