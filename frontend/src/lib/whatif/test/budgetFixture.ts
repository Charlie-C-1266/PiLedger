import type { Budget } from "../../../types";

/**
 * A complete zero-based Budget for the What if card tests: income £2,500;
 * Everyday (flexible) holds Groceries £150 with £40 spent; Home (fixed) holds
 * Rent £2,350. Left to budget £0; safe to spend £110.
 */
export const WHATIF_BUDGET: Pick<Budget, "incomes" | "groups"> = {
  incomes: [{ id: 1, label: "Salary", amount: 2500, sort_order: 0 }],
  groups: [
    {
      id: 10,
      name: "Everyday",
      color: "#22aa55",
      flexible: true,
      sort_order: 0,
      envelopes: [
        {
          id: 101,
          group_id: 10,
          label: "Groceries",
          category: "Food",
          budgeted: 150,
          spent: 40,
          sort_order: 0,
        },
      ],
    },
    {
      id: 20,
      name: "Home",
      color: "#3355cc",
      flexible: false,
      sort_order: 1,
      envelopes: [
        {
          id: 201,
          group_id: 20,
          label: "Rent",
          category: "Housing",
          budgeted: 2350,
          spent: 2350,
          sort_order: 0,
        },
      ],
    },
  ],
};
