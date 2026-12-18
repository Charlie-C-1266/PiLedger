import { useRef, type KeyboardEvent } from "react";
import styles from "./SegmentedControl.module.css";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Required accessible name for the radiogroup. */
  ariaLabel: string;
}

/**
 * A compact segmented pill bar — one shared implementation for the net-worth
 * range picker, the account layout picker, and the account type filter, which
 * were three near-identical copies before. Exposes proper `radiogroup`/`radio`
 * semantics (so screen readers announce "1 of N selected"), and the buttons
 * grow to a 44px touch target on coarse pointers while staying compact on
 * desktop. The keyboard focus ring comes from the global `:focus-visible` rule.
 *
 * Keyboard follows the ARIA radio group pattern: Tab reaches the selected
 * option only, and the arrow keys (plus Home / End) move to and select the
 * next one, wrapping at the ends. Enter and Space still select.
 */
export default function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: Props<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const selected = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const last = options.length - 1;
    const moves: Record<string, number> = {
      ArrowRight: selected === last ? 0 : selected + 1,
      ArrowDown: selected === last ? 0 : selected + 1,
      ArrowLeft: selected === 0 ? last : selected - 1,
      ArrowUp: selected === 0 ? last : selected - 1,
      Home: 0,
      End: last,
    };
    const next = moves[e.key];
    if (next === undefined) return;
    e.preventDefault();
    refs.current[next]?.focus();
    if (next !== selected) onChange(options[next].value);
  };

  return (
    <div className={styles.group} role="radiogroup" aria-label={ariaLabel} onKeyDown={onKeyDown}>
      {options.map((opt, i) => (
        <button
          key={opt.value}
          ref={(el) => {
            refs.current[i] = el;
          }}
          tabIndex={i === selected ? 0 : -1}
          type="button"
          className={`${styles.pill} ${opt.value === value ? styles.active : ""}`}
          role="radio"
          aria-checked={opt.value === value}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
