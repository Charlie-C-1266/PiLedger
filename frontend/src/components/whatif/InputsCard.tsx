import { useId } from "react";
import SegmentedControl from "../SegmentedControl";
import { useMoney } from "../../privacy/useMoney";
import { isInvalidAmount, type SourceRow, type WhatIfForm } from "../../lib/whatif/form";
import type { PayMode, ScenarioResult } from "../../lib/whatif/scenario";
import type { Account, Budget } from "../../types";
import { MonthYearInput } from "./MonthYearInput";
import PaidFrom from "./PaidFrom";
import styles from "./Inputs.module.css";

const PAY_MODES: { value: PayMode; label: string }[] = [
  { value: "now", label: "Pay now" },
  { value: "save", label: "Save up" },
  { value: "monthly", label: "Pay monthly" },
];

const SAVE_BY: { value: WhatIfForm["saveBy"]; label: string }[] = [
  { value: "date", label: "By a date" },
  { value: "amount", label: "A set amount" },
];

interface Props {
  form: WhatIfForm;
  onChange: (patch: Partial<WhatIfForm>) => void;
  onAddSource: () => void;
  /** Open accounts, for the pickers. */
  accounts: Account[];
  budget: Pick<Budget, "incomes" | "groups"> | null;
  scenario: ScenarioResult;
  currency: string;
}

interface AmountFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  optional?: boolean;
  placeholder?: string;
  hint?: string;
}

/** A labelled amount field that says, in words, when what's typed isn't a number. */
function AmountField({ label, value, onChange, optional, placeholder, hint }: AmountFieldProps) {
  const id = useId();
  const messageId = useId();
  const invalid = isInvalidAmount(value);
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label} {optional && <span className={styles.optional}>(optional)</span>}
      </label>
      <input
        id={id}
        className={styles.input}
        inputMode="decimal"
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid || hint ? messageId : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {invalid ? (
        <span id={messageId} className={styles.error}>
          Enter a number, like 1200 or 49.99.
        </span>
      ) : (
        hint && (
          <span id={messageId} className={styles.hint}>
            {hint}
          </span>
        )
      )}
    </div>
  );
}

interface AccountSelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  accounts: Account[];
  empty: string;
  optional?: boolean;
}

function AccountSelect({ label, value, onChange, accounts, empty, optional }: AccountSelectProps) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label} {optional && <span className={styles.optional}>(optional)</span>}
      </label>
      <select
        id={id}
        className={styles.select}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{empty}</option>
        {accounts.map((a) => (
          <option key={a.id} value={String(a.id)}>
            {a.name}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * The purchase the user describes: what it is, its price and how they'd pay,
 * with the fields each way of paying needs. Every change recomputes straight
 * away; there's nothing to submit.
 */
export default function InputsCard({
  form,
  onChange,
  onAddSource,
  accounts,
  budget,
  scenario,
  currency,
}: Props) {
  const { fmt } = useMoney();
  const labelId = useId();
  const dateId = useId();
  const savingsAccounts = accounts.filter((a) => a.type === "savings");
  const startingAccount = savingsAccounts.find((a) => String(a.id) === form.startingAccountId);
  const monthly = form.mode !== "now";

  return (
    <section className={styles.card} aria-labelledby="whatif-inputs">
      <h2 id="whatif-inputs" className={styles.eyebrow}>
        Your purchase
      </h2>

      <div className={styles.row}>
        <div className={styles.field}>
          <label htmlFor={labelId} className={styles.label}>
            What is it? <span className={styles.optional}>(optional)</span>
          </label>
          <input
            id={labelId}
            className={styles.input}
            autoComplete="off"
            placeholder="e.g. New laptop"
            maxLength={120}
            value={form.label}
            onChange={(e) => onChange({ label: e.target.value })}
          />
        </div>
        <AmountField
          label="Price"
          placeholder="0.00"
          value={form.price}
          onChange={(price) => onChange({ price })}
        />
      </div>

      <div className={styles.field}>
        <span className={styles.label}>How you&rsquo;d pay</span>
        <SegmentedControl
          ariaLabel="How you'd pay"
          options={PAY_MODES}
          value={form.mode}
          onChange={(mode) => onChange({ mode })}
        />
      </div>

      {form.mode === "now" && (
        <AccountSelect
          label="From"
          value={form.payFromAccountId}
          onChange={(payFromAccountId) => onChange({ payFromAccountId })}
          accounts={accounts}
          empty="Choose an account"
        />
      )}

      {form.mode === "save" && (
        <>
          <div className={styles.field}>
            <span className={styles.label}>Save</span>
            <SegmentedControl
              ariaLabel="How you'd save"
              options={SAVE_BY}
              value={form.saveBy}
              onChange={(saveBy) => onChange({ saveBy })}
            />
          </div>
          <div className={styles.row}>
            {form.saveBy === "date" ? (
              <div className={styles.field}>
                <label htmlFor={dateId} className={styles.label}>
                  Reach it by
                </label>
                <MonthYearInput
                  id={dateId}
                  months={form.saveMonths}
                  minMonths={1}
                  onChange={(saveMonths) => onChange({ saveMonths })}
                />
              </div>
            ) : (
              <AmountField
                label="Each month"
                placeholder="0.00"
                value={form.saveMonthly}
                onChange={(saveMonthly) => onChange({ saveMonthly })}
              />
            )}
            <AmountField
              label="Interest rate (%)"
              optional
              placeholder={`${startingAccount?.interest_rate ?? 0}`}
              hint={
                startingAccount
                  ? `Blank uses ${startingAccount.name}'s ${startingAccount.interest_rate}%.`
                  : undefined
              }
              value={form.saveRate}
              onChange={(saveRate) => onChange({ saveRate })}
            />
          </div>
          <AccountSelect
            label="Starting from"
            optional
            value={form.startingAccountId}
            onChange={(startingAccountId) => onChange({ startingAccountId })}
            accounts={savingsAccounts}
            empty="Nothing saved yet"
          />
        </>
      )}

      {form.mode === "monthly" && (
        <div className={styles.row}>
          <AmountField
            label="Deposit"
            optional
            placeholder="0.00"
            value={form.deposit}
            onChange={(deposit) => onChange({ deposit })}
          />
          <AmountField
            label="APR (%)"
            placeholder="0"
            value={form.apr}
            onChange={(apr) => onChange({ apr })}
          />
          <AmountField
            label="Term (months)"
            placeholder="24"
            value={form.termMonths}
            onChange={(termMonths) => onChange({ termMonths })}
          />
        </div>
      )}

      {monthly && scenario.pricePence > 0 && (
        <p className={styles.cost} role="status" aria-live="polite">
          That&rsquo;s <strong>{fmt(scenario.monthlyCostPence / 100, currency)}</strong> a month.
        </p>
      )}

      {monthly && scenario.monthlyCostPence > 0 && (
        <PaidFrom
          rows={form.sources}
          onChange={(sources: SourceRow[]) => onChange({ sources })}
          onAdd={onAddSource}
          budget={budget}
          savingsAccounts={savingsAccounts}
          monthlyCostPence={scenario.monthlyCostPence}
          unassignedPence={scenario.unassignedPence}
          currency={currency}
        />
      )}
    </section>
  );
}
