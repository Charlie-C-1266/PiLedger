/**
 * Vendor chunk assignment for the production build.
 *
 * Screens are already split per route (see src/screens/lazy.ts); this groups
 * the big third-party libraries into long-lived chunks of their own so they
 * cache across deploys and only load where they're used:
 *
 * - `charts`: Recharts and the packages only it pulls in. Only screens and
 *   modals that draw a chart load it.
 * - `motion`: the animation library, used by the app shell.
 * - `vendor`: React, React Router and TanStack Query, needed on every page.
 *
 * Anything else stays with whichever chunk imports it.
 */

const CHUNKS: Record<string, readonly string[]> = {
  charts: [
    "recharts",
    "victory-vendor",
    "@reduxjs/toolkit",
    "react-redux",
    "redux",
    "redux-thunk",
    "reselect",
    "immer",
    "decimal.js-light",
    "eventemitter3",
    "es-toolkit",
    "tiny-invariant",
    "use-sync-external-store",
  ],
  motion: ["motion", "framer-motion", "motion-dom", "motion-utils"],
  vendor: [
    "react",
    "react-dom",
    "scheduler",
    "react-router",
    "react-router-dom",
    "cookie",
    "set-cookie-parser",
    "@tanstack/query-core",
    "@tanstack/react-query",
  ],
};

const CHUNK_BY_PACKAGE = new Map(
  Object.entries(CHUNKS).flatMap(([chunk, packages]) =>
    packages.map((pkg) => [pkg, chunk] as const),
  ),
);

/** The npm package a module id belongs to, or null for app code. */
export function packageOf(id: string): string | null {
  const normalised = id.replace(/\\/g, "/");
  const marker = "/node_modules/";
  const at = normalised.lastIndexOf(marker);
  if (at === -1) return null;
  const parts = normalised.slice(at + marker.length).split("/");
  if (parts[0].startsWith("@")) return parts.length > 1 ? `${parts[0]}/${parts[1]}` : null;
  // d3 modules ship under victory-vendor, but a direct d3-* install belongs
  // with the charts too.
  return parts[0] || null;
}

/** Rollup `manualChunks` hook: the chunk name for a module, if pinned. */
export function manualChunks(id: string): string | undefined {
  const pkg = packageOf(id);
  if (pkg === null) return undefined;
  if (pkg.startsWith("d3-") || pkg === "internmap") return "charts";
  return CHUNK_BY_PACKAGE.get(pkg);
}
