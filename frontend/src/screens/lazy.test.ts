import { describe, it, expect } from "vitest";
import * as lazyScreens from "./lazy";

describe("lazy screens", () => {
  it("has a lazy component for every loader", () => {
    for (const name of Object.keys(lazyScreens.screenLoaders)) {
      expect(lazyScreens).toHaveProperty(name);
    }
  });

  it("each loader resolves to a module with a default component", async () => {
    for (const load of Object.values(lazyScreens.screenLoaders)) {
      const mod = await load();
      expect(typeof mod.default).toBe("function");
    }
  });

  it("preloadScreens fetches every screen", async () => {
    const modules = (await lazyScreens.preloadScreens()) as { default: unknown }[];
    expect(modules).toHaveLength(Object.keys(lazyScreens.screenLoaders).length);
  });
});
