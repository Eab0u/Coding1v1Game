// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-polarity-repair.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function byTryingEachRepair(readings: number[]) {
  let best = -Infinity;
  for (let start = 0; start < readings.length; start++) {
    let total = 0;
    for (let end = start; end < readings.length; end++) {
      total += readings[end];
      best = Math.max(best, total);
      for (let repair = start; repair <= end; repair++) {
        best = Math.max(best, total - 2 * readings[repair]);
      }
    }
  }
  return best;
}

function byEndingPosition(readings: number[]) {
  let unchanged = -Infinity;
  let repaired = -Infinity;
  let best = -Infinity;
  for (const reading of readings) {
    repaired = Math.max(-reading, unchanged - reading, repaired + reading);
    unchanged = Math.max(reading, unchanged + reading);
    best = Math.max(best, unchanged, repaired);
  }
  return best;
}

it("checks examples and edge cases with explicit interval and repair enumeration", () => {
  const cases = [...draft.examples, ...draft.tests.filter(test => !test.benchmark)];
  for (const { args, expected } of cases) {
    const [readings] = args as [number[]];
    expect(byTryingEachRepair(readings), JSON.stringify(readings)).toBe(expected);
    expect(byEndingPosition(readings), JSON.stringify(readings)).toBe(expected);
  }
});

it("matches explicit enumeration on 2,000 seeded logs", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2_000);
  for (const [readings] of cases) {
    expect(byEndingPosition(readings), JSON.stringify(readings)).toBe(byTryingEachRepair(readings));
  }
});

it("checks maximum-size logs that require a repair or benefit from skipping it", () => {
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  for (const [index, value] of [-1_000_000, 1_000_000].entries()) {
    const { args, expected } = benchmarks[index];
    const [readings] = args as [number[]];
    expect(readings).toHaveLength(100_000);
    expect(readings.every(reading => reading === value)).toBe(true);
    expect(expected).toBe(value < 0 ? -value : 100_000 * value);
    expect(byEndingPosition(readings)).toBe(expected);
  }
});
