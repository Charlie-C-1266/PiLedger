import { Suspense } from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("./components/Shell", async () => {
  const rrd = await vi.importActual<typeof import("react-router-dom")>(
    "react-router-dom",
  );
  return {
    // The real Shell gives each screen a Suspense boundary (AnimatedOutlet);
    // the screens are lazy, so the stand-in needs one too.
    default: () => (
      <div data-testid="shell">
        <Suspense fallback={<div>loading-screen</div>}>
          <rrd.Outlet />
        </Suspense>
      </div>
    ),
  };
});

vi.mock("./screens/Overview", () => ({ default: () => <div>overview-screen</div> }));
vi.mock("./screens/Accounts", () => ({ default: () => <div>accounts-screen</div> }));
vi.mock("./screens/Transactions", () => ({ default: () => <div>transactions-screen</div> }));
vi.mock("./screens/Budget", () => ({ default: () => <div>budget-screen</div> }));
vi.mock("./screens/Goals", () => ({ default: () => <div>goals-screen</div> }));
vi.mock("./screens/Subscriptions", async () => {
  const rrd = await vi.importActual<typeof import("react-router-dom")>(
    "react-router-dom",
  );
  return {
    default: () => <div>scheduled-screen at {rrd.useLocation().pathname}</div>,
  };
});
vi.mock("./screens/Settings", () => ({ default: () => <div>settings-screen</div> }));

const preloadSpy = vi.hoisted(() => vi.fn());
vi.mock("./screens/lazy", async () => {
  const actual = await vi.importActual<typeof import("./screens/lazy")>("./screens/lazy");
  return {
    ...actual,
    preloadScreens: () => {
      preloadSpy();
      return actual.preloadScreens();
    },
  };
});

import App from "./App";

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe("App routing", () => {
  it.each([
    ["/overview", "overview-screen"],
    ["/accounts", "accounts-screen"],
    ["/transactions", "transactions-screen"],
    ["/budget", "budget-screen"],
    ["/goals", "goals-screen"],
    ["/scheduled", "scheduled-screen"],
    ["/settings", "settings-screen"],
  ])("renders %s under the Shell layout", async (path, marker) => {
    renderAt(path);
    expect(screen.getByTestId("shell")).toBeInTheDocument();
    expect(await screen.findByText(new RegExp(marker))).toBeInTheDocument();
  });

  it("redirects the old /subscriptions path to /scheduled", async () => {
    renderAt("/subscriptions");
    expect(
      await screen.findByText("scheduled-screen at /scheduled")
    ).toBeInTheDocument();
  });

  it("redirects / to /overview", async () => {
    renderAt("/");
    expect(await screen.findByText("overview-screen")).toBeInTheDocument();
  });

  it("redirects unknown paths to /overview", async () => {
    renderAt("/nope/does-not-exist");
    expect(await screen.findByText("overview-screen")).toBeInTheDocument();
  });

  it("prefetches the other screens once the app is idle", async () => {
    preloadSpy.mockClear();
    renderAt("/overview");
    await screen.findByText("overview-screen");
    await waitFor(() => expect(preloadSpy).toHaveBeenCalledTimes(1));
  });
});
