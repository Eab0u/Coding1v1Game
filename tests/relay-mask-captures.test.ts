// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-mask-captures.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function enumerateCaptures(readings: number[], target: number) {
  let total = 0;
  for (let start = 0; start < readings.length; start++) {
    let mask = 0;
    for (let end = start; end < readings.length; end++) {
      mask |= readings[end];
      if (mask === target) total++;
    }
  }
  return total;
}

function countSuffixMasks(readings: number[], target: number) {
  let suffixCounts = new Map<number, number>();
  let total = 0;
  for (const reading of readings) {
    if (reading & ~target) {
      suffixCounts.clear();
      continue;
    }
    const nextCounts = new Map([[reading, 1]]);
    for (const [mask, count] of suffixCounts) {
      const combined = mask | reading;
      nextCounts.set(combined, (nextCounts.get(combined) ?? 0) + count);
    }
    suffixCounts = nextCounts;
    total += suffixCounts.get(target) ?? 0;
  }
  return total;
}

it("verifies the examples and ordinary fixtures", () => {
  for (const { args, expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [readings, target] = args as [number[], number];
    expect(enumerateCaptures(readings, target), JSON.stringify(args)).toBe(expected);
    expect(countSuffixMasks(readings, target)).toBe(expected);
  }
});

it("matches exhaustive enumeration on 2,000 seeded inputs", () => {
  const cases = generateSmallCases(draft) as [number[], number][];
  expect(cases).toHaveLength(2_000);
  for (const [readings, target] of cases) {
    expect(countSuffixMasks(readings, target), JSON.stringify([readings, target])).toBe(
      enumerateCaptures(readings, target),
    );
  }
});

it("verifies both 100,000-reading benchmarks independently", () => {
  const size = 100_000;
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const [zero, alternating] = benchmarks;
  expect(zero.args).toEqual([Array(size).fill(0), 0]);
  expect(zero.expected).toBe(size * (size + 1) / 2);
  expect(alternating.args).toEqual([Array.from({ length: size }, (_, index) => 1 + index % 2), 3]);
  // Every interval of length two or more contains both flags.
  expect(alternating.expected).toBe(size * (size - 1) / 2);
  for (const { args, expected } of benchmarks) {
    expect(countSuffixMasks(...args as [number[], number])).toBe(expected);
  }
});
