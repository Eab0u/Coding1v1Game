// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-ramp-repair.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function byDeletion(readings: number[]) {
  let best = 1;
  for (let discarded = -1; discarded < readings.length; discarded++) {
    const retained = readings.filter((_, index) => index !== discarded);
    let run = 1;
    for (let index = 1; index < retained.length; index++) {
      run = retained[index - 1] < retained[index] ? run + 1 : 1;
      best = Math.max(best, run);
    }
  }
  return best;
}

function byEndingRuns(readings: number[]) {
  let best = 1;
  let intact = 1;
  let repaired = 1;
  let twoBack = 0;

  for (let index = 1; index < readings.length; index++) {
    const rises = readings[index - 1] < readings[index];
    const nextIntact = rises ? intact + 1 : 1;
    let nextRepaired = rises ? repaired + 1 : 1;
    if (index >= 2 && readings[index - 2] < readings[index]) {
      nextRepaired = Math.max(nextRepaired, twoBack + 1);
    }
    twoBack = intact;
    intact = nextIntact;
    repaired = nextRepaired;
    best = Math.max(best, repaired);
  }
  return best;
}

it("checks optional deletion, strict joins, signed bounds and the single-deletion limit", () => {
  for (const { args: [readings], expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    expect(byDeletion(readings as number[]), JSON.stringify(readings)).toBe(expected);
    expect(byEndingRuns(readings as number[]), JSON.stringify(readings)).toBe(expected);
  }
});

it("matches exhaustive deletion on 2,000 seeded logs", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2_000);
  for (const [readings] of cases) {
    expect(byEndingRuns(readings), JSON.stringify(readings)).toBe(byDeletion(readings));
  }
});

it("checks full-size increasing, flat and interrupted ramps", () => {
  const size = 100_000;
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(3);
  const [increasing, flat, interrupted] = benchmarks.map(({ args }) => args[0] as number[]);
  expect(increasing).toEqual(Array.from({ length: size }, (_, index) => index));
  expect(flat).toEqual(Array(size).fill(4));
  expect(interrupted).toEqual(increasing.map((value, index) => index === size / 2 ? 1_000_000 : value));
  expect(benchmarks.map(test => test.expected)).toEqual([size, 1, size - 1]);
  for (const { args: [readings], expected } of benchmarks) {
    expect(byEndingRuns(readings as number[])).toBe(expected);
  }
});
