import { describe, it, expect, beforeEach } from "vitest";
import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PrivacyProvider, STORAGE_KEY } from "../../privacy/PrivacyProvider";
import { DEFAULT_SALARY_PANEL, type SalaryPanelState } from "../../lib/whatif/salaryNeeded";
import { SALARY_SOURCES } from "../../lib/whatif/tax/sources";
import SalaryPanel from "./SalaryPanel";

/** The panel with its state held the way the screen holds it. */
function Harness({ budgetIncome }: { budgetIncome: number }) {
  const [state, setState] = useState<SalaryPanelState>(DEFAULT_SALARY_PANEL);
  return (
    <SalaryPanel
      state={state}
      onChange={(patch) => setState({ ...state, ...patch })}
      monthlyCostPence={10000}
      budgetIncome={budgetIncome}
      currency="GBP"
    />
  );
}

function renderPanel(budgetIncome = 2500) {
  const user = userEvent.setup();
  render(
    <PrivacyProvider>
      <Harness budgetIncome={budgetIncome} />
    </PrivacyProvider>,
  );
  return user;
}

const toggle = () => screen.getByRole("button", { name: /salary needed/i });
const headline = () => screen.getByText(/^To cover this without changing your budget/);

describe("SalaryPanel", () => {
  beforeEach(() => localStorage.clear());

  it("starts collapsed", () => {
    renderPanel();
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(/to cover this/i)).not.toBeInTheDocument();
  });

  it("works from the Budget's income and gives take-home and gross", async () => {
    const user = renderPanel();
    await user.click(toggle());
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByLabelText("Take-home a month")).toHaveValue("2500");
    expect(screen.getByText("Your Budget’s income.")).toBeInTheDocument();
    expect(headline()).toHaveTextContent("you’d need about £100 more take-home a month");
    expect(headline()).toHaveTextContent(/roughly £[\d,]+ more gross a year\.$/);
  });

  it("lists the assumptions next to the figure", async () => {
    const user = renderPanel();
    await user.click(toggle());
    const list = screen.getByRole("heading", { name: "Assumptions" }).nextElementSibling!;
    const items = within(list as HTMLElement)
      .getAllByRole("listitem")
      .map((li) => li.textContent);
    expect(items[0]).toMatch(
      /tax year, England, Wales and Northern Ireland bands, tax code 1257L$/,
    );
    expect(items).toContain("All of it employment income, paid through PAYE");
    expect(items).toContain("No student loan or pension");
  });

  it("asks for pay without a Budget income", async () => {
    const user = renderPanel(0);
    await user.click(toggle());
    expect(screen.getByText("Enter your pay to see the salary figures.")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Take-home a month"), "2000");
    expect(headline()).toBeInTheDocument();
  });

  it("works from an annual salary once one is typed", async () => {
    const user = renderPanel();
    await user.click(toggle());
    await user.click(screen.getByRole("radio", { name: "Salary a year" }));
    expect(screen.getByText("Enter your pay to see the salary figures.")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Salary a year"), "40000");
    expect(headline()).toHaveTextContent(/more gross a year/);
  });

  it("applies a student loan and a pension", async () => {
    const user = renderPanel();
    await user.click(toggle());
    await user.selectOptions(screen.getByLabelText("Student loan"), "plan2");
    await user.click(screen.getByLabelText("Postgraduate Loan"));
    await user.selectOptions(screen.getByLabelText("Workplace pension"), "sacrifice");
    expect(screen.getByText(/your salary itself is lowered/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Percentage of salary")).toHaveValue("5");
    expect(
      screen.getByText("Plan 2 and Postgraduate Loan, 5% salary sacrifice pension"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "£ a month" }));
    expect(screen.getByLabelText("Amount a month")).toHaveValue("");
  });

  it("shows the GOV.UK and HMRC sources on request", async () => {
    const user = renderPanel();
    await user.click(toggle());
    const sources = screen.getByRole("button", { name: "Sources" });
    expect(sources).toHaveAttribute("aria-expanded", "false");
    await user.click(sources);
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(SALARY_SOURCES.length);
    for (const link of links) {
      expect(link.getAttribute("href")).toMatch(/^https:\/\/www\.gov\.uk\//);
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
  });

  it("masks figures in privacy mode", async () => {
    localStorage.setItem(STORAGE_KEY, "hidden");
    const user = renderPanel();
    await user.click(toggle());
    expect(headline()).not.toHaveTextContent("£100");
  });
});
