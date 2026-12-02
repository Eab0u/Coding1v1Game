// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-interval-minima.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function enumerateIntervals(readings: number[]) {
  let total = 0;
  for (let start = 0; start < readings.length; start++) {
    let minimum = readings[start];
    for (let end = start; end < readings.length; end++) {
      minimum = Math.min(minimum, readings[end]);
      total += minimum;
    }
  }
  return total;
}

function sumSuffixMinima(readings: number[]) {
  const groups: { minimum: number; count: number }[] = [];
  let suffixSum = 0;
  let total = 0;
  for (const reading of readings) {
    let count = 1;
    while (groups.length && groups[groups.length - 1].minimum >= reading) {
      const previous = groups.pop()!;
      suffixSum -= previous.minimum * previous.count;
      count += previous.count;
    }
    groups.push({ minimum: reading, count });
    suffixSum += reading * count;
    total += suffixSum;
  }
  return total;
}

it("verifies the examples and ordinary fixtures", () => {
  for (const { args, expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [readings] = args as [number[]];
    expect(enumerateIntervals(readings), JSON.stringify(readings)).toBe(expected);
    expect(sumSuffixMinima(readings)).toBe(expected);
  }
});

it("matches direct enumeration on 2,000 seeded inputs", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2_000);
  for (const [readings] of cases) {
    expect(sumSuffixMinima(readings), JSON.stringify(readings)).toBe(enumerateIntervals(readings));
  }
});

it("checks both 100,000-reading benchmarks from independent formulas", () => {
  const size = 100_000;
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const [equal, increasing] = benchmarks;
  expect(equal.args).toEqual([Array(size).fill(-1_000_000)]);
  expect(equal.expected).toBe(-1_000_000 * size * (size + 1) / 2);
  expect(increasing.args).toEqual([Array.from({ length: size }, (_, index) => index + 1)]);
  // In increasing order each start contributes its reading once per possible endpoint.
  expect(increasing.expected).toBe(size * (size + 1) * (size + 2) / 6);
  for (const { args, expected } of benchmarks) {
    expect(sumSuffixMinima(...args as [number[]])).toBe(expected);
  }
});
