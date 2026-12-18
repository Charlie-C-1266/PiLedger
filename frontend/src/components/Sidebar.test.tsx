import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Sidebar from "./Sidebar";

describe("Sidebar", () => {
  it("lists the screens in order, with What if straight after Budget", () => {
    render(
      <MemoryRouter>
        <Sidebar username="alice" />
      </MemoryRouter>,
    );
    const links = screen.getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")]);
    expect(links).toEqual([
      ["Overview", "/overview"],
      ["Accounts", "/accounts"],
      ["Transactions", "/transactions"],
      ["Budget", "/budget"],
      ["What if", "/what-if"],
      ["Goals", "/goals"],
      ["Scheduled", "/scheduled"],
      ["Settings", "/settings"],
    ]);
  });
});
