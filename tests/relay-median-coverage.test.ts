// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-median-coverage.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function countBySorting(readings: number[], required: number) {
  let total = 0;
  for (let start = 0; start < readings.length; start++) {
    for (let end = start + 1; end <= readings.length; end++) {
      const capture = readings.slice(start, end).sort((left, right) => left - right);
      if (capture[Math.floor((capture.length - 1) / 2)] >= required) total++;
    }
  }
  return total;
}

function countByBalance(readings: number[], required: number) {
  const frequency = new Map([[0, 1]]);
  let balance = 0;
  let below = 0;
  let total = 0;
  for (const reading of readings) {
    if (reading >= required) {
      below += frequency.get(balance) ?? 0;
      balance++;
    } else {
      balance--;
      below -= frequency.get(balance) ?? 0;
    }
    total += below;
    frequency.set(balance, (frequency.get(balance) ?? 0) + 1);
  }
  return total;
}

it("checks lower-median ties and threshold boundaries against sorted captures", () => {
  const smallCases = [...draft.examples, ...draft.tests.filter(test => !test.benchmark)];
  for (const { args, expected } of smallCases) {
    const [readings, required] = args as [number[], number];
    expect(countBySorting(readings, required)).toBe(expected);
    expect(countByBalance(readings, required)).toBe(expected);
  }
});

it("compares the running prefix count with sorting on 2,000 seeded cases", () => {
  const cases = generateSmallCases(draft) as [number[], number][];
  expect(cases).toHaveLength(2_000);
  for (const [readings, required] of cases) {
    expect(countByBalance(readings, required), JSON.stringify([readings, required]))
      .toBe(countBySorting(readings, required));
  }
});

it("verifies full-size benchmarks for rising, falling and revisited balances", () => {
  const size = 100_000;
  const half = size / 2;
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks.map(test => test.args)).toEqual([
    [Array(size).fill(3), 3],
    [Array(size).fill(0), 1],
    [Array.from({ length: size }, (_, index) => 1 - index % 2), 1],
  ]);
  // In alternating input, only odd-length captures starting with 1 qualify.
  expect(benchmarks.map(test => test.expected)).toEqual([
    size * (size + 1) / 2,
    0,
    half * (half + 1) / 2,
  ]);
  for (const { args, expected } of benchmarks) {
    expect(countByBalance(...args as [number[], number])).toBe(expected);
  }
});
