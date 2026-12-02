// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-volatility-budget.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function enumerateReviews(readings: number[]) {
  let total = 0;
  for (let start = 0; start < readings.length; start++) {
    let low = readings[start];
    let high = readings[start];
    for (let end = start + 1; end < readings.length; end++) {
      low = Math.min(low, readings[end]);
      high = Math.max(high, readings[end]);
      total += (end - start + 1) * (high - low);
    }
  }
  return total;
}

function sumWeightedExtrema(readings: number[], direction: number) {
  let total = 0;
  const stack: number[] = [];
  for (let right = 0; right <= readings.length; right++) {
    while (
      stack.length &&
      (right === readings.length || direction * readings[stack.at(-1)!] <= direction * readings[right])
    ) {
      const index = stack.pop()!;
      const starts = index - (stack.at(-1) ?? -1);
      const ends = right - index;
      total += readings[index] * (starts * ends * (starts + ends) / 2);
    }
    stack.push(right);
  }
  return total;
}

function scanReviews(readings: number[]) {
  return sumWeightedExtrema(readings, 1) - sumWeightedExtrema(readings, -1);
}

it("checks singleton, duplicate, negative and extreme readings", () => {
  for (const fixture of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [readings] = fixture.args as [number[]];
    expect(enumerateReviews(readings)).toBe(fixture.expected);
    expect(scanReviews(readings)).toBe(fixture.expected);
  }
});

it("matches exhaustive review enumeration for 2,000 seeded inputs", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2_000);
  expect(new Set(cases.map(args => JSON.stringify(args))).size).toBeGreaterThan(1_900);
  for (const [readings] of cases) {
    expect(scanReviews(readings)).toBe(enumerateReviews(readings));
  }
});

it("verifies full-size constant and alternating benchmark totals", () => {
  const size = 100_000;
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks.map(test => test.args)).toEqual([
    [Array(size).fill(-20)],
    [Array.from({ length: size }, (_, index) => index % 2 === 0 ? -20 : 20)],
  ]);

  // Alternation gives every review of length two or more a spread of 40.
  let alternatingTotal = 0;
  for (let length = 2; length <= size; length++) {
    alternatingTotal += 40 * length * (size - length + 1);
  }
  expect(benchmarks.map(test => test.expected)).toEqual([0, alternatingTotal]);
  for (const benchmark of benchmarks) {
    const [readings] = benchmark.args as [number[]];
    expect(scanReviews(readings)).toBe(benchmark.expected);
  }
});
