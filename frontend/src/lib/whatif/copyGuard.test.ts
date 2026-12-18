import { describe, it, expect } from "vitest";

// "Numbers, not verdicts": the What if screen states what a purchase would do
// to the user's own figures and never judges the result. The easiest way to
// break that is a well-meaning "you can afford this!" added later, so this
// scans the code and copy behind the screen for verdict wording.
//
// Comments are skipped (they may explain the rule, as this one does); every
// string, JSX text and identifier left over is checked.

const VERDICT_PHRASES = [
  "can afford",
  "can't afford",
  "cannot afford",
  "affordable",
  "comfortable",
  "tight",
  "you should",
];

/** Source of everything behind the What if screen, keyed by path. Tests are left out. */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "/src/lib/whatif/**/*.{ts,tsx}",
    "/src/components/whatif/**/*.{ts,tsx}",
    "/src/screens/WhatIf*.tsx",
    "/src/screens/whatif/**/*.{ts,tsx}",
    "!**/*.test.{ts,tsx}",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** Drops block comments and whole-line `//` comments, keeping strings such as URLs intact. */
function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

/** The verdict phrases a piece of source uses outside its comments. */
function verdictPhrasesIn(source: string): string[] {
  const code = withoutComments(source).toLowerCase();
  return VERDICT_PHRASES.filter((phrase) => new RegExp(`\\b${phrase}\\b`).test(code));
}

describe("What if copy guard", () => {
  it("finds the What if sources to check", () => {
    expect(Object.keys(SOURCES)).toContain("/src/lib/whatif/scenario.ts");
  });

  it.each(Object.entries(SOURCES))("%s uses no verdict wording", (_path, source) => {
    expect(verdictPhrasesIn(source)).toEqual([]);
  });

  it("catches verdict wording in strings and JSX text", () => {
    expect(verdictPhrasesIn('const msg = "Yes, you can afford it";')).toEqual(["can afford"]);
    expect(verdictPhrasesIn("<p>That looks Comfortable</p>")).toEqual(["comfortable"]);
    expect(verdictPhrasesIn("label: `Money is tight`")).toEqual(["tight"]);
  });

  it("ignores comments and words that only contain a phrase", () => {
    expect(verdictPhrasesIn("// never say affordable\n/* or tight */\nconst x = 1;")).toEqual([]);
    expect(verdictPhrasesIn('const s = "tighten the comfortableness";')).toEqual([]);
  });
});
