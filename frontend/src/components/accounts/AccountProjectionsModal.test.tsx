import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { ThemeProvider } from "../../theme/ThemeProvider";
import type { AccountProjection } from "../../types";

vi.mock("../../hooks/useProjections", () => ({ useProjections: vi.fn() }));

// Recharts needs real layout (ResizeObserver) jsdom lacks; stub it so we can
// count one <Line> per shown account. The row shaping is covered separately.
vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  LineChart: ({ children }: { children: ReactNode }) => (
    <div data-testid="linechart">{children}</div>
  ),
  Line: ({ name }: { name: string }) => <div data-testid="line">{name}</div>,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  CartesianGrid: () => null,
}));

import { useProjections } from "../../hooks/useProjections";
import AccountProjectionsModal from "./AccountProjectionsModal";
import { buildProjectionRows } from "./accountProjections";

const projA: AccountProjection = {
  id: 1,
  name: "Savings",
  color: "#111111",
  currency: "GBP",
  initial_balance: 100,
  interest_rate: 5,
  "1yr": 105,
  "2yr": 110,
  "5yr": 128,
  points: [
    { date: "2026-01-01", balance: 100 },
    { date: "2026-02-01", balance: 101 },
  ],
};

const projB: AccountProjection = {
  id: 2,
  name: "Cash ISA",
  color: "#222222",
  currency: "GBP",
  initial_balance: 200,
  interest_rate: 3,
  "1yr": 206,
  "2yr": 212,
  "5yr": 999,
  points: [
    { date: "2026-01-01", balance: 200 },
    { date: "2026-02-01", balance: 201 },
  ],
};

describe("buildProjectionRows", () => {
  it("keys series by account and builds one row per aligned month index", () => {
    const { rows, series } = buildProjectionRows([projA, projB]);

    expect(series.map((s) => s.key)).toEqual(["acc1", "acc2"]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ month: 0, date: "2026-01-01", acc1: 100, acc2: 200 });
    expect(rows[1]).toMatchObject({ month: 1, date: "2026-02-01", acc1: 101, acc2: 201 });
  });

  it("tolerates differing point lengths and an empty input", () => {
    const short: AccountProjection = {
      ...projB,
      id: 3,
      points: [{ date: "2026-01-01", balance: 200 }],
    };
    const { rows } = buildProjectionRows([projA, short]);
    expect(rows).toHaveLength(2);
    expect("acc3" in rows[1]).toBe(false); // no second point for the short series
    expect(buildProjectionRows([])).toEqual({ rows: [], series: [] });
  });
});

function renderModal() {
  return render(
    <ThemeProvider>
      <AccountProjectionsModal currency="GBP" onClose={() => {}} />
    </ThemeProvider>,
  );
}

function mockProjections(data: AccountProjection[] | undefined, isPending = false) {
  vi.mocked(useProjections).mockReturnValue({
    data,
    isPending,
  } as ReturnType<typeof useProjections>);
}

describe("AccountProjectionsModal", () => {
  beforeEach(() => vi.mocked(useProjections).mockReset());

  it("shows a loading state while projections are fetched", () => {
    mockProjections(undefined, true);
    renderModal();
    expect(screen.getByText(/loading projections/i)).toBeInTheDocument();
  });

  it("prompts to add a savings account when there are none", () => {
    mockProjections([]);
    renderModal();
    expect(screen.getByText(/add a savings account to see/i)).toBeInTheDocument();
  });

  it("says the figures come from scheduled transactions and interest", () => {
    mockProjections([projA]);
    renderModal();
    expect(screen.getByText(/from scheduled transactions and interest/i)).toBeInTheDocument();
  });

  it("renders a milestone card and a line per account", () => {
    mockProjections([projA, projB]);
    renderModal();

    expect(screen.getAllByTestId("line")).toHaveLength(2);
    // 1/2/5-year milestones in each card, in the account's own currency.
    expect(screen.getByText("£128.00")).toBeInTheDocument(); // Savings 5yr
    expect(screen.getByText("£999.00")).toBeInTheDocument(); // Cash ISA 5yr
    expect(screen.getAllByText("5 yr").length).toBe(2);
  });

  it("toggling a chip off removes that account's line and card", async () => {
    mockProjections([projA, projB]);
    const user = userEvent.setup();
    renderModal();

    expect(screen.getAllByTestId("line")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: /Cash ISA/ }));

    expect(screen.getAllByTestId("line")).toHaveLength(1);
    // The ISA milestone value is gone; the Savings one stays.
    expect(screen.queryByText("£999.00")).not.toBeInTheDocument();
    expect(screen.getByText("£128.00")).toBeInTheDocument();
  });
});

// Regression: large figures (e.g. £22,537.34 three times) overflowed the card,
// the 5 YR value running into the next card. jsdom does no layout, so these
// pin the CSS that makes the milestones fit; the widths themselves were checked
// in a real browser at desktop and phone sizes.
describe("AccountProjectionsModal milestone layout", () => {
  /** The stylesheet's source. Vitest runs with `css: false`, which stubs CSS
   * modules (even `?raw` imports), so read the file itself. */
  async function readStylesheet(): Promise<string> {
    const fsModule = "node:fs";
    const { readFileSync } = (await import(/* @vite-ignore */ fsModule)) as {
      readFileSync: (path: string, encoding: "utf8") => string;
    };
    // Relative to the frontend/ folder, where vitest runs.
    return readFileSync("src/components/accounts/AccountProjectionsModal.module.css", "utf8");
  }

  /** The declarations of the first rule whose selector is exactly `selector`
   * inside `source` (whitespace-normalised). */
  function rule(source: string, selector: string): string {
    const match = source.match(new RegExp(`(?:^|\\n)\\s*\\${selector}\\s*\\{([^}]*)\\}`));
    expect(match, `no ${selector} rule`).not.toBeNull();
    return match![1].replace(/\s+/g, " ");
  }

  it("lets the cards and milestone cells shrink instead of overflowing", async () => {
    const css = await readStylesheet();
    // Cards never demand more than the modal's width.
    expect(rule(css, ".cards")).toContain("minmax(min(100%, 300px), 1fr)");
    // Each card is a size container, so the milestone layout follows its width.
    expect(rule(css, ".summaryCard")).toContain("container-type: inline-size");
    expect(rule(css, ".summaryCard")).toContain("min-width: 0");
    expect(rule(css, ".milestone")).toContain("min-width: 0");
  });

  it("stacks the milestones in narrow cards and uses equal shrinkable columns when wide", async () => {
    const css = await readStylesheet();
    // Default (narrow): one column of label/value rows.
    expect(rule(css, ".milestones")).toContain("grid-template-columns: minmax(0, 1fr)");
    const wide = css.match(/@container \(min-width: (\d+)px\)\s*\{([\s\S]*?)\n\}/);
    expect(wide).not.toBeNull();
    expect(Number(wide![1])).toBeGreaterThanOrEqual(300);
    expect(wide![2]).toContain("grid-template-columns: repeat(3, minmax(0, 1fr))");
  });

  it("keeps amounts whole: no wrapping or ellipsis on the figures", async () => {
    const css = await readStylesheet();
    const value = rule(css, ".milestoneValue");
    expect(value).toContain("white-space: nowrap");
    expect(value).toContain("tabular-nums");
    expect(value).not.toContain("text-overflow");
    expect(value).not.toContain("overflow: hidden");
  });

  it("renders each figure in full inside its own milestone cell of the card", () => {
    const big: AccountProjection = {
      ...projA,
      name: "Qinetiq Pension",
      interest_rate: 0,
      "1yr": 22537.34,
      "2yr": 22537.34,
      "5yr": 22537.34,
    };
    mockProjections([big]);
    renderModal();

    const figures = screen.getAllByText("£22,537.34");
    expect(figures).toHaveLength(3);
    for (const fig of figures) {
      // label + value side by side in one cell, one cell per milestone
      expect(fig.parentElement?.children).toHaveLength(2);
      expect(fig.textContent).toBe("£22,537.34");
      // The classes whose rules (pinned above) let the figure fit its card.
      expect(fig.className).toMatch(/milestoneValue/);
      expect(fig.parentElement?.className).toMatch(/milestone/);
      expect(fig.closest("[class*='summaryCard']")).not.toBeNull();
    }
    const cells = new Set(figures.map((f) => f.parentElement));
    expect(cells.size).toBe(3);
    // All three cells share the one milestones grid of the one card.
    const grids = new Set([...cells].map((c) => c?.parentElement));
    expect(grids.size).toBe(1);
    expect([...grids][0]?.className).toMatch(/milestones/);
  });
});
