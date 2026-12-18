import { useId, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import Modal from "../Modal";
import ModalActions from "../ModalActions";
import { applyWhatIf } from "../../api/client";
import { useCategories } from "../../hooks/useCategories";
import { useInvalidate } from "../../hooks/useInvalidate";
import { useMoney } from "../../privacy/useMoney";
import { applyRequest, freeCategories, type ApplyPlan } from "../../lib/whatif/apply";
import type { Budget } from "../../types";
import modal from "../AddModal.module.css";
import styles from "./Card.module.css";

interface Props {
  plan: ApplyPlan;
  budget: Pick<Budget, "groups">;
  /** The purchase's label, as the new envelope's starting name. */
  label: string;
  currency: string;
  onClose: () => void;
  onApplied: (label: string) => void;
}

/**
 * Apply to Budget's confirmation: the user names the new envelope and picks
 * its group and category, and sees exactly what will change before anything
 * is saved. One atomic call does it all, so it can't half-apply.
 */
export default function ApplyToBudgetModal({
  plan,
  budget,
  label: startLabel,
  currency,
  onClose,
  onApplied,
}: Props) {
  const { fmt } = useMoney();
  const inv = useInvalidate();
  const { data: categories } = useCategories();
  const titleId = useId();
  const nameId = useId();
  const groupId = useId();
  const categoryId = useId();
  const [label, setLabel] = useState(startLabel || "What if");
  const [group, setGroup] = useState(budget.groups[0] ? String(budget.groups[0].id) : "");
  const [category, setCategory] = useState("");
  const money = (pence: number) => fmt(pence / 100, currency);
  const free = freeCategories(categories, budget);
  const groupName = budget.groups.find((g) => String(g.id) === group)?.name ?? "";

  const mutation = useMutation({
    mutationFn: () => applyWhatIf(applyRequest(plan, { groupId: Number(group), label, category })),
    onSuccess: () => {
      inv.budgetChanged();
      onApplied(label.trim());
      onClose();
    },
  });

  const ready = !plan.blocked && label.trim() !== "" && group !== "" && category !== "";

  return (
    <Modal onClose={onClose} labelledBy={titleId}>
      <h2 id={titleId} className={modal.title}>
        Apply to Budget
      </h2>

      <div className={modal.field}>
        <label htmlFor={nameId} className={modal.fieldLabel}>
          New envelope
        </label>
        <input
          id={nameId}
          className={modal.input}
          maxLength={120}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
      </div>
      <div className={modal.field}>
        <label htmlFor={groupId} className={modal.fieldLabel}>
          Group
        </label>
        <select
          id={groupId}
          className={modal.select}
          value={group}
          onChange={(e) => setGroup(e.target.value)}
        >
          {budget.groups.map((g) => (
            <option key={g.id} value={String(g.id)}>
              {g.name}
            </option>
          ))}
        </select>
      </div>
      <div className={modal.field}>
        <label htmlFor={categoryId} className={modal.fieldLabel}>
          Category it tracks
        </label>
        <select
          id={categoryId}
          className={modal.select}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">Choose a category</option>
          {free.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <span className={modal.fieldHint}>
          Each category can back one envelope, so ones already in your Budget aren&rsquo;t listed.
        </span>
      </div>

      <h3 className={styles.subhead}>This will</h3>
      <ul className={styles.confirmList}>
        <li>
          Add <strong>{label.trim() || "the envelope"}</strong> to {groupName} with{" "}
          {money(plan.budgetedPence)} a month
        </li>
        {plan.reductions.map((r) => (
          <li key={r.envelopeId}>
            Change <strong>{r.label}</strong> from {money(r.beforePence)} to {money(r.afterPence)} a
            month
          </li>
        ))}
        <li>
          Change Left to budget from {money(plan.leftBeforePence)} to {money(plan.leftAfterPence)} a
          month
        </li>
      </ul>

      {plan.blocked && (
        <p className={modal.errorMsg} role="alert">
          {plan.blocked}
        </p>
      )}
      {mutation.isError && (
        <p className={modal.errorMsg} role="alert">
          Your Budget wasn&rsquo;t changed: {(mutation.error as Error).message}
        </p>
      )}

      <ModalActions
        onCancel={onClose}
        onSave={() => mutation.mutate()}
        saveLabel="Apply to Budget"
        savingLabel="Applying…"
        saving={mutation.isPending}
        saveDisabled={!ready}
      />
    </Modal>
  );
}
