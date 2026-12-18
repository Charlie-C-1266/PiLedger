import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { PrivacyProvider } from "../../privacy/PrivacyProvider";
import {
  computeScenario,
  type ScenarioContext,
  type ScenarioInputs,
} from "../../lib/whatif/scenario";
import { DEFAULT_FORM } from "../../lib/whatif/form";
import { WHATIF_BUDGET } from "../../lib/whatif/test/budgetFixture";

vi.mock("../../api/client", () => ({
  applyWhatIf: vi.fn(),
  createGoal: vi.fn(),
  updateGoal: vi.fn(),
  deleteGoal: vi.fn(),
  createSubscription: vi.fn(),
  updateSubscription: vi.fn(),
  deleteSubscription: vi.fn(),
  getAccounts: vi.fn().mockResolvedValue([]),
  getCategories: vi
    .fn()
    .mockResolvedValue({ defaults: ["Food", "Transport", "Housing"], custom: [] }),
}));

import { applyWhatIf } from "../../api/client";
import ActionsCard from "./ActionsCard";

const CTX: ScenarioContext = { budget: WHATIF_BUDGET, accounts: [], baseline: null };

const INPUTS: ScenarioInputs = {
  label: "Bike",
  price: 1200,
  mode: "monthly",
  payFromAccountId: null,
  save: { by: "date", months: 12 },
  startingAccountId: null,
  saveRatePct: null,
  deposit: 0,
  aprPct: 0,
  termMonths: 12,
  sources: [{ kind: "envelope", envelopeId: 101, amount: 30 }],
};

function renderCard(patch: Partial<ScenarioInputs> = {}, budget = WHATIF_BUDGET) {
  const onApplied = vi.fn();
  const scenario = computeScenario({ ...INPUTS, ...patch }, { ...CTX, budget });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <PrivacyProvider>
          <ActionsCard
            scenario={scenario}
            form={DEFAULT_FORM}
            budget={budget}
            currency="GBP"
            onApplied={onApplied}
          />
        </PrivacyProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { onApplied };
}

const button = (name: string) => screen.queryByRole("button", { name });

beforeEach(() => {
  vi.mocked(applyWhatIf).mockReset();
});

describe("ActionsCard", () => {
  it("offers Apply to Budget and Add as scheduled payment for pay monthly", () => {
    renderCard();
    expect(button("Apply to Budget")).toBeInTheDocument();
    expect(button("Add as scheduled payment")).toBeInTheDocument();
    expect(button("Save as goal")).toBeNull();
    expect(screen.getByText("Nothing is saved until you choose one of these.")).toBeInTheDocument();
  });

  it("offers Save as goal for save up", () => {
    renderCard({ mode: "save" });
    expect(button("Save as goal")).toBeInTheDocument();
    expect(button("Add as scheduled payment")).toBeNull();
  });

  it("renders nothing for pay now", () => {
    renderCard({ mode: "now" });
    expect(screen.queryByRole("heading", { name: "Use this" })).toBeNull();
  });

  it("has no Apply to Budget without a budget", () => {
    renderCard({}, { incomes: [], groups: [] });
    expect(button("Apply to Budget")).toBeNull();
    expect(button("Add as scheduled payment")).toBeInTheDocument();
  });

  it("confirms exactly what will change, then applies it in one call", async () => {
    vi.mocked(applyWhatIf).mockResolvedValue({ envelope: {} as never, reduced: [] });
    const user = userEvent.setup();
    const { onApplied } = renderCard();

    await user.click(button("Apply to Budget")!);
    const dialog = screen.getByRole("dialog", { name: "Apply to Budget" });
    const changes = within(dialog)
      .getAllByRole("listitem")
      .map((li) => li.textContent);
    expect(changes).toEqual([
      "Add Bike to Everyday with £100.00 a month",
      "Change Groceries from £150.00 to £120.00 a month",
      "Change Left to budget from £0.00 to −£70.00 a month",
    ]);

    const apply = within(dialog).getByRole("button", { name: "Apply to Budget" });
    expect(apply).toBeDisabled(); // no category yet
    const category = within(dialog).getByLabelText("Category it tracks");
    // Food and Housing already back envelopes, so only Transport is offered.
    await waitFor(() =>
      expect(
        within(category)
          .getAllByRole("option")
          .map((o) => o.textContent),
      ).toEqual(["Choose a category", "Transport"]),
    );
    await user.selectOptions(category, "Transport");
    await user.selectOptions(within(dialog).getByLabelText("Group"), "Home");
    await user.click(apply);

    await waitFor(() => expect(onApplied).toHaveBeenCalled());
    expect(applyWhatIf).toHaveBeenCalledWith({
      group_id: 20,
      label: "Bike",
      category: "Transport",
      budgeted: 100,
      reductions: [{ envelope_id: 101, amount: 30 }],
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("Added Bike to your Budget.");
  });

  it("says the Budget wasn't changed when the call fails", async () => {
    vi.mocked(applyWhatIf).mockRejectedValue(new Error("Transport is already in an envelope"));
    const user = userEvent.setup();
    const { onApplied } = renderCard();

    await user.click(button("Apply to Budget")!);
    const dialog = screen.getByRole("dialog");
    const category = within(dialog).getByLabelText("Category it tracks");
    await waitFor(() => expect(within(category).getAllByRole("option")).toHaveLength(2));
    await user.selectOptions(category, "Transport");
    await user.click(within(dialog).getByRole("button", { name: "Apply to Budget" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Your Budget wasn’t changed: Transport is already in an envelope",
    );
    expect(onApplied).not.toHaveBeenCalled();
  });

  it("can't apply a split that takes an envelope below zero", async () => {
    const user = userEvent.setup();
    renderCard({ sources: [{ kind: "envelope", envelopeId: 101, amount: 200 }] });
    await user.click(button("Apply to Budget")!);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      /Groceries would go below zero.*Take less from it under Paid from/,
    );
    expect(within(dialog).getByRole("button", { name: "Apply to Budget" })).toBeDisabled();
  });

  it("opens the goal form filled in from the scenario", async () => {
    const user = userEvent.setup();
    renderCard({ mode: "save" });
    await user.click(button("Save as goal")!);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByDisplayValue("Bike")).toBeInTheDocument();
    expect(within(dialog).getByDisplayValue("1200")).toBeInTheDocument();
    expect(within(dialog).getByDisplayValue("100")).toBeInTheDocument();
  });

  it("opens the scheduled form filled in from the scenario", async () => {
    const user = userEvent.setup();
    renderCard();
    await user.click(button("Add as scheduled payment")!);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByDisplayValue("Bike")).toBeInTheDocument();
    expect(within(dialog).getByDisplayValue("100")).toBeInTheDocument();
  });
});
