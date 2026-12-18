import { useEffect } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { MotionConfig } from "motion/react";
import Shell from "./components/Shell";
import {
  Overview,
  Accounts,
  AccountPage,
  Transactions,
  Budget,
  WhatIf,
  Goals,
  Subscriptions,
  Settings,
  preloadScreens,
} from "./screens/lazy";

/** Run `task` when the browser is idle, or shortly after if it can't say. */
function whenIdle(task: () => void): () => void {
  if ("requestIdleCallback" in window) {
    const id = window.requestIdleCallback(task);
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(task, 1);
  return () => clearTimeout(id);
}

export default function App() {
  // Screens are split into their own chunks; once the first one is up, fetch
  // the rest in the background so switching screens stays instant.
  useEffect(
    () =>
      whenIdle(() => {
        preloadScreens().catch(() => {
          // A failed prefetch is harmless: the screen loads on navigation.
        });
      }),
    [],
  );

  return (
    <MotionConfig reducedMotion="user">
      <Routes>
        <Route element={<Shell />}>
          <Route path="/overview" element={<Overview />} />
          <Route path="/accounts" element={<Accounts />} />
          <Route path="/accounts/:id" element={<AccountPage />} />
          <Route path="/transactions" element={<Transactions />} />
          <Route path="/budget" element={<Budget />} />
          <Route path="/what-if" element={<WhatIf />} />
          <Route path="/goals" element={<Goals />} />
          <Route path="/scheduled" element={<Subscriptions />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
        <Route path="/" element={<Navigate to="/overview" replace />} />
        {/* The Scheduled screen's old path, kept so saved links still work. */}
        <Route path="/subscriptions" element={<Navigate to="/scheduled" replace />} />
        <Route path="*" element={<Navigate to="/overview" replace />} />
      </Routes>
    </MotionConfig>
  );
}
