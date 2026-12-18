import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { PrivacyProvider, STORAGE_KEY } from "../../privacy/PrivacyProvider";
import { dayLong } from "../../lib/projection";
import { accountImpact } from "../../lib/whatif/accountImpact";
import { day, projectionFixture } from "../../lib/whatif/test/projectionFixture";
import type { ChartSeries } from "../../lib/projection";

// Recharts needs real layout that jsdom lacks; the chart has its own tests.
// The stub reports what it was given.
vi.mock("../charts/ProjectionChart", () => ({
  default: ({ series, showLow }: { series: ChartSeries; showLow: boolean }) => (
    <div data-testid="chart" data-start={series.rows[0].projected} data-low={String(showLow)} />
  ),
}));

import AccountImpactCard from "./AccountImpactCard";

const ACCOUNT = { id: 1, name: "Current", currency: "GBP" };

function renderCard({
  owed = false,
  threshold = null as number | null,
  projection = { data: projectionFixture(), isPending: false, isError: false },
  currency = "GBP",
} = {}) {
  const impact = projection.data
    ? accountImpact(projection.data, 25000, { owed, low_balance_threshold: threshold })
    : null;
  render(
    <MemoryRouter>
      <PrivacyProvider>
        <AccountImpactCard
          account={{ ...ACCOUNT, currency }}
          projection={projection}
          impact={impact}
          pricePence={25000}
          baseCurrency="GBP"
        />
      </PrivacyProvider>
    </MemoryRouter>,
  );
}

const item = (text: RegExp) => screen.getByText(text).closest("li") as HTMLElement;

describe("AccountImpactCard", () => {
  beforeEach(() => localStorage.clear());

  it("names the account and links to it", () => {
    renderCard();
    expect(screen.getByRole("heading", { name: "Current" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /open account/i })).toHaveAttribute(
      "href",
      "/accounts/1",
    );
  });

  it("draws the projection with the purchase taken today", () => {
    renderCard();
    expect(screen.getByTestId("chart")).toHaveAttribute("data-start", "750");
    expect(screen.getByTestId("chart")).toHaveAttribute("data-low", "true");
  });

  it("shows each horizon before → after", () => {
    renderCard();
    expect(item(/^In 1 month/)).toHaveTextContent("£900.00 → to £650.00");
    expect(item(/^In 12 months/)).toHaveTextContent("£600.00 → to £350.00");
  });

  it("gives the lowest point over the 12 months", () => {
    renderCard();
    expect(screen.getByText("Lowest in the next 12 months").nextElementSibling).toHaveTextContent(
      `−£150.00 on ${dayLong(day(45))}`,
    );
  });

  it("states a crossing of the user's own warning level", () => {
    renderCard({ threshold: 400 });
    expect(
      screen.getByText(`Projected to go below your £400.00 warning level on ${dayLong(day(20))}.`),
    ).toBeInTheDocument();
  });

  it("states going below zero when no level is set", () => {
    renderCard();
    expect(
      screen.getByText(`Projected to go below zero on ${dayLong(day(45))}.`),
    ).toBeInTheDocument();
  });

  it("shows what's owed on a card, with no warning line or low marker", () => {
    renderCard({ owed: true, threshold: 400 });
    expect(item(/^In 1 month/)).toHaveTextContent("£900.00 → to £1,150.00");
    expect(screen.getByText("Most owed in the next 12 months")).toBeInTheDocument();
    expect(screen.queryByText(/projected to go below/i)).not.toBeInTheDocument();
    expect(screen.getByTestId("chart")).toHaveAttribute("data-low", "false");
  });

  it("says when the price is taken in the account's own currency", () => {
    renderCard({ currency: "EUR" });
    expect(screen.getByText(/The price is taken as EUR, Current’s currency/)).toBeInTheDocument();
  });

  it("shows loading and error states", () => {
    renderCard({ projection: { data: undefined as never, isPending: true, isError: false } });
    expect(screen.getByText("Loading the projection…")).toBeInTheDocument();
  });

  it("says when the projection can't be loaded", () => {
    renderCard({ projection: { data: undefined as never, isPending: false, isError: true } });
    expect(screen.getByText("The projection couldn’t be loaded.")).toBeInTheDocument();
  });

  it("masks figures in privacy mode", () => {
    localStorage.setItem(STORAGE_KEY, "hidden");
    renderCard();
    expect(item(/^In 1 month/)).not.toHaveTextContent("£900.00");
  });
});
