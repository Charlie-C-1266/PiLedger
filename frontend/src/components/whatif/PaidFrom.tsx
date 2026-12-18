import { useId } from "react";
import { useMoney } from "../../privacy/useMoney";
import { isInvalidAmount, type SourceKey, type SourceRow } from "../../lib/whatif/form";
import type { Account, Budget } from "../../types";
import styles from "./Inputs.module.css";

interface Props {
  rows: SourceRow[];
  onChange: (rows: SourceRow[]) => void;
  onAdd: () => void;
  budget: Pick<Budget, "incomes" | "groups"> | null;
  /** Open savings accounts the money could come from. */
  savingsAccounts: Account[];
  monthlyCostPence: number;
  /** Monthly cost not yet given a source: negative when more is assigned than it costs. */
  unassignedPence: number;
  currency: string;
}

/**
 * "Paid from": the user says where a monthly cost would come from, as rows of
 * a source (Left to budget, an envelope or a savings account) and an amount.
 * Nothing is picked for them, and nothing suggests which source to use.
 */
export default function PaidFrom({
  rows,
  onChange,
  onAdd,
  budget,
  savingsAccounts,
  monthlyCostPence,
  unassignedPence,
  currency,
}: Props) {
  const { fmt } = useMoney();
  const hintId = useId();
  const statusId = useId();
  const hasBudget = !!budget && (budget.incomes.length > 0 || budget.groups.length > 0);

  const update = (id: number, patch: Partial<SourceRow>) =>
    onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  const remove = (id: number) => onChange(rows.filter((row) => row.id !== id));

  const status =
    rows.length === 0
      ? ""
      : unassignedPence > 0
        ? `${fmt(unassignedPence / 100, currency)} a month isn’t assigned to a source yet.`
        : unassignedPence < 0
          ? `${fmt(-unassignedPence / 100, currency)} a month more than the cost is assigned.`
          : "";

  return (
    <fieldset className={styles.sources} aria-describedby={hintId}>
      <legend className={styles.sourcesLegend}>Paid from</legend>
      <p id={hintId} className={styles.hint}>
        Choose where the {fmt(monthlyCostPence / 100, currency)} a month would come from. Split it
        across several if you like.
      </p>

      {rows.map((row, index) => {
        const n = index + 1;
        return (
          <div key={row.id} className={styles.sourceRow}>
            <select
              className={styles.select}
              aria-label={`Source ${n}`}
              value={row.source}
              onChange={(e) => update(row.id, { source: e.target.value as SourceKey })}
            >
              <option value="">Choose a source</option>
              {hasBudget && <option value="unallocated">Left to budget</option>}
              {hasBudget &&
                budget.groups
                  .filter((g) => g.envelopes.length > 0)
                  .map((g) => (
                    <optgroup key={g.id} label={g.name}>
                      {g.envelopes.map((e) => (
                        <option key={e.id} value={`envelope:${e.id}`}>
                          {e.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
              {savingsAccounts.length > 0 && (
                <optgroup label="Savings accounts">
                  {savingsAccounts.map((a) => (
                    <option key={a.id} value={`savings:${a.id}`}>
                      {a.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            <input
              className={`${styles.input} ${styles.amount}`}
              aria-label={`Amount a month from source ${n}`}
              inputMode="decimal"
              placeholder="0.00"
              value={row.amount}
              aria-invalid={isInvalidAmount(row.amount) || undefined}
              onChange={(e) => update(row.id, { amount: e.target.value, auto: false })}
            />
            <button
              type="button"
              className={styles.remove}
              aria-label={`Remove source ${n}`}
              onClick={() => remove(row.id)}
            >
              ×
            </button>
          </div>
        );
      })}

      <button type="button" className={styles.add} onClick={onAdd}>
        + Add a source
      </button>
      <div id={statusId} role="status" aria-live="polite" className={styles.hint}>
        {status}
      </div>
    </fieldset>
  );
}
