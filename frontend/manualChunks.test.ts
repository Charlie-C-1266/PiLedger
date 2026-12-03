import { describe, it, expect } from "vitest";
import { manualChunks, packageOf } from "./manualChunks";

describe("packageOf", () => {
  it.each([
    ["/app/frontend/node_modules/recharts/es6/index.js", "recharts"],
    ["/app/frontend/node_modules/@tanstack/react-query/build/index.js", "@tanstack/react-query"],
    // A package nested under another's node_modules is that inner package.
    ["/app/node_modules/recharts/node_modules/immer/dist/immer.mjs", "immer"],
    ["C:\\app\\node_modules\\react-dom\\client.js", "react-dom"],
  ])("reads %s as %s", (id, pkg) => {
    expect(packageOf(id)).toBe(pkg);
  });

  it("returns null for app code", () => {
    expect(packageOf("/app/frontend/src/screens/Overview.tsx")).toBeNull();
  });
});

describe("manualChunks", () => {
  const mod = (pkg: string) => `/app/frontend/node_modules/${pkg}/index.js`;

  it.each([
    ["recharts", "charts"],
    ["victory-vendor", "charts"],
    ["@reduxjs/toolkit", "charts"],
    ["d3-scale", "charts"],
    ["motion", "motion"],
    ["framer-motion", "motion"],
    ["react", "vendor"],
    ["react-dom", "vendor"],
    ["react-router", "vendor"],
    ["@tanstack/react-query", "vendor"],
  ])("puts %s in the %s chunk", (pkg, chunk) => {
    expect(manualChunks(mod(pkg))).toBe(chunk);
  });

  it("leaves app code and unlisted packages to Rollup", () => {
    expect(manualChunks("/app/frontend/src/App.tsx")).toBeUndefined();
    expect(manualChunks(mod("some-small-helper"))).toBeUndefined();
  });
});
