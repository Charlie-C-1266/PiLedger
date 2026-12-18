import { lazy } from "react";

/**
 * Each screen's module, loaded on demand so the first page load only fetches
 * the screen it lands on (plus the shared app shell). Kept in one table so the
 * same loaders back both `lazy()` and `preloadScreens()`.
 */
export const screenLoaders = {
  Overview: () => import("./Overview"),
  Accounts: () => import("./Accounts"),
  AccountPage: () => import("./AccountPage"),
  Transactions: () => import("./Transactions"),
  Budget: () => import("./Budget"),
  WhatIf: () => import("./WhatIf"),
  Goals: () => import("./Goals"),
  Subscriptions: () => import("./Subscriptions"),
  Settings: () => import("./Settings"),
};

export const Overview = lazy(screenLoaders.Overview);
export const Accounts = lazy(screenLoaders.Accounts);
export const AccountPage = lazy(screenLoaders.AccountPage);
export const Transactions = lazy(screenLoaders.Transactions);
export const Budget = lazy(screenLoaders.Budget);
export const WhatIf = lazy(screenLoaders.WhatIf);
export const Goals = lazy(screenLoaders.Goals);
export const Subscriptions = lazy(screenLoaders.Subscriptions);
export const Settings = lazy(screenLoaders.Settings);

/**
 * Fetch every screen's code in the background. Called once the first screen
 * has rendered, so later navigation doesn't wait on the network; the browser
 * caches the modules, and `lazy()` reuses the resolved import.
 */
export function preloadScreens(): Promise<unknown> {
  return Promise.all(Object.values(screenLoaders).map((load) => load()));
}
