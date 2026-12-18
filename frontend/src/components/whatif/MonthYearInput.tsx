import { useId, useState, type KeyboardEvent } from "react";
import {
  formatMonthYearDraft,
  monthYearError,
  monthYearFromMonths,
  monthsFromMonthYear,
} from "../../lib/whatif/finance";
import styles from "./Inputs.module.css";

interface Props {
  /** `id` for the `<input>`, so a `<label htmlFor>` can point at it. */
  id?: string;
  /** Committed value, in months from now. */
  months: number;
  /** Earliest value that counts as valid, in months from now. */
  minMonths: number;
  onChange: (months: number) => void;
}

/**
 * A masked "MM-YYYY" text field for a target month, ported from
 * caniaffordthat. Deliberately not a native `<input type="month">`: those
 * round-trip a cleared or half-typed value as NaN and snap back to their
 * `min`, which makes the date impossible to retype, and Safari on the desktop
 * doesn't offer one at all. The field keeps its own draft while typing and
 * only commits a complete, in-range month.
 *
 * A complete month it won't commit is said out loud, and marks the field
 * invalid for assistive tech (WCAG 2.2 SC 3.3.1). The message clears on blur,
 * when the draft snaps back to the last committed month, so it never
 * describes a value that's no longer on screen.
 */
export function MonthYearInput({ id, months, minMonths, onChange }: Props) {
  const [draft, setDraft] = useState(() => monthYearFromMonths(months));
  const [focused, setFocused] = useState(false);
  const errorId = useId();

  // Follow outside changes, but only while the user isn't typing, so an
  // in-progress edit isn't clobbered. Adjusted during render (React's pattern
  // for state that follows a prop) to save the extra render an effect costs.
  const [syncedMonths, setSyncedMonths] = useState(months);
  if (months !== syncedMonths && !focused) {
    setSyncedMonths(months);
    setDraft(monthYearFromMonths(months));
  }

  const error = monthYearError(draft, minMonths);

  const commitIfValid = (value: string) => {
    const parsed = monthsFromMonthYear(value);
    if (parsed !== null && parsed >= minMonths) onChange(parsed);
  };

  const handleChange = (value: string) => {
    let masked = formatMonthYearDraft(value);
    // The mask adds the hyphen after a two-digit month. When the user has just
    // deleted that hyphen, don't put it straight back: let the backspace reach
    // the month digit.
    if (value.length < draft.length && masked.endsWith("-") && !value.endsWith("-")) {
      masked = masked.slice(0, -1);
    }
    setDraft(masked);
    commitIfValid(masked);
  };

  const handleBlur = () => {
    setFocused(false);
    // Snap back to the last committed month if what's left isn't one; this
    // also clears any error, since the message comes from the draft.
    setDraft(monthYearFromMonths(months));
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") commitIfValid(draft);
  };

  return (
    <>
      <input
        id={id}
        className={styles.input}
        type="text"
        inputMode="numeric"
        placeholder="MM-YYYY"
        maxLength={7}
        value={draft}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(e) => handleChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
      />
      {/* Always in the DOM, so screen readers announce the text when it appears. */}
      <div id={errorId} role="status" aria-live="polite" className={styles.error}>
        {error}
      </div>
    </>
  );
}
