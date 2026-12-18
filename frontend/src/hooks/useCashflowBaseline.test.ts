import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement, type ReactNode } from "react";
import type { CashflowBaseline } from "../types";
import type { BaselineWindow } from "./useCashflowBaseline";

vi.mock("../api/client", () => ({ getCashflowBaseline: vi.fn() }));

import { getCashflowBaseline } from "../api/client";
import { useCashflowBaseline } from "./useCashflowBaseline";

function makeWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: qc }, children);
}

const sample: CashflowBaseline = {
  months_used: 3,
  avg_income: 2500,
  avg_spend: 1800,
  avg_surplus: 700,
  months: [{ month: "2026-11", income: 2500, spend: 1800 }],
  base_currency: "GBP",
  missing_rates: [],
};

describe("useCashflowBaseline", () => {
  beforeEach(() => vi.mocked(getCashflowBaseline).mockReset());

  it("defaults to the last 3 full months", async () => {
    vi.mocked(getCashflowBaseline).mockResolvedValue(sample);
    const { result } = renderHook(() => useCashflowBaseline(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getCashflowBaseline).toHaveBeenCalledWith(3);
    expect(result.current.data).toEqual(sample);
  });

  it("asks for 6 months when told to", async () => {
    vi.mocked(getCashflowBaseline).mockResolvedValue(sample);
    const { result } = renderHook(() => useCashflowBaseline(6), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getCashflowBaseline).toHaveBeenCalledWith(6);
  });

  it("keeps the previous figures while a new window loads", async () => {
    let resolveSix: (b: CashflowBaseline) => void = () => {};
    vi.mocked(getCashflowBaseline).mockImplementation((months) =>
      months === 6
        ? new Promise<CashflowBaseline>((r) => (resolveSix = r))
        : Promise.resolve(sample),
    );
    const { result, rerender } = renderHook(
      ({ months }: { months: BaselineWindow }) => useCashflowBaseline(months),
      { wrapper: makeWrapper(), initialProps: { months: 3 as BaselineWindow } },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    rerender({ months: 6 });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isPlaceholderData).toBe(true);
    expect(result.current.data).toEqual(sample);

    const six = { ...sample, months_used: 6 };
    resolveSix(six);
    await waitFor(() => expect(result.current.data).toEqual(six));
  });
});
