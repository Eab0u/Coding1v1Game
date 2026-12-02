// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

type CalibrationInput = [levels: number[], target: number, tolerance: number];

const fixtureUrl = new URL("../problems/drafts/relay-calibration-windows.json", import.meta.url);
const draft = parseProblemDraft(JSON.parse(await readFile(fixtureUrl, "utf8")));

function countWindows([levels, target, tolerance]: CalibrationInput) {
  const prefixes = [0];
  for (const level of levels) prefixes.push(prefixes[prefixes.length - 1] + level);

  let count = 0;
  for (let end = 1; end < prefixes.length; end++) {
    for (let start = 0; start < end; start++) {
      if (Math.abs(prefixes[end] - prefixes[start] - target) <= tolerance) count++;
    }
  }
  return count;
}

it("checks ordinary fixtures including inclusive endpoints and duplicate prefixes", () => {
  expect(draft).toMatchObject({ slug: "relay-calibration-windows", difficulty: "hard" });
  for (const fixture of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    expect(countWindows(fixture.args as CalibrationInput), JSON.stringify(fixture.args))
      .toBe(fixture.expected);
  }
});

it("generates 2000 reproducible windows with signed readings and valid tolerances", () => {
  const cases = generateSmallCases(draft) as CalibrationInput[];
  expect(cases).toHaveLength(2000);
  expect(cases).toEqual(generateSmallCases(draft));
  expect(cases.some(([levels]) => levels.length === 0)).toBe(true);
  expect(cases.some(([, target, tolerance]) => target < 0 && tolerance === 0)).toBe(true);
  for (const [levels, target, tolerance] of cases) {
    expect(tolerance).toBeGreaterThanOrEqual(0);
    const count = countWindows([levels, target, tolerance]);
    expect(countWindows([[...levels].reverse(), target, tolerance])).toBe(count);
    expect(countWindows([levels.map(level => -level), -target, tolerance])).toBe(count);
    expect(countWindows([levels, target, tolerance + 1])).toBeGreaterThanOrEqual(count);
  }
});

it("checks both maximum-size benchmarks with closed-form counts", () => {
  const size = 100_000;
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const [zero, increasingPrefixes] = benchmarks;
  expect(zero.args).toEqual([Array(size).fill(0), 0, 0]);
  expect(zero.expected).toBe(size * (size + 1) / 2);
  expect(zero.expected).toBeGreaterThan(2 ** 32);
  expect(increasingPrefixes.args).toEqual([Array(size).fill(1_000_000), 1_000_000, 1_000_000]);
  // All singletons and adjacent pairs qualify.
  expect(increasingPrefixes.expected).toBe(size + size - 1);
});
