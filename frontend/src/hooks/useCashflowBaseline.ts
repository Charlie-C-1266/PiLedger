import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getCashflowBaseline } from "../api/client";

/** How many full months the What if baseline averages over. */
export type BaselineWindow = 3 | 6;

/** The user's average monthly income, spending and surplus over the last
 * `months` full months, for the What if screen. Switching window keeps the
 * previous figures on screen until the new ones arrive, rather than
 * flashing the loading state. */
export function useCashflowBaseline(months: BaselineWindow = 3) {
  return useQuery({
    queryKey: ["cashflow", months],
    queryFn: () => getCashflowBaseline(months),
    placeholderData: keepPreviousData,
  });
}
