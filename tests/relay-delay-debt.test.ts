// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-delay-debt.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function enumerateDebt(offsets: number[]) {
  let total = 0;
  for (let right = 0; right < offsets.length; right++) {
    for (let left = 0; left < right; left++) {
      total += Math.max(0, offsets[left] - offsets[right]);
    }
  }
  return total;
}

function fenwickDebt(offsets: number[]) {
  const sorted = [...new Set(offsets)].sort((a, b) => a - b);
  const ranks = new Map(sorted.map((value, i) => [value, i + 1]));
  const counts = Array<number>(sorted.length + 1).fill(0);
  const sums = Array<number>(sorted.length + 1).fill(0);
  let total = 0;
  let seenSum = 0;
  for (const [seenCount, value] of offsets.entries()) {
    const rank = ranks.get(value)!;
    let countAtMost = 0;
    let sumAtMost = 0;
    for (let i = rank; i > 0; i -= i & -i) {
      countAtMost += counts[i];
      sumAtMost += sums[i];
    }
    total += seenSum - sumAtMost - (seenCount - countAtMost) * value;
    for (let i = rank; i < counts.length; i += i & -i) {
      counts[i]++;
      sums[i] += value;
    }
    seenSum += value;
  }
  return total;
}

it("verifies examples and small authored fixtures by enumerating packet pairs", () => {
  for (const { args, expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [offsets] = args as [number[]];
    expect(enumerateDebt(offsets)).toBe(expected);
    expect(fenwickDebt(offsets)).toBe(expected);
  }
});

it("compares Fenwick aggregation and pair enumeration on 2,000 seeded inputs", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2_000);
  expect(new Set(cases.map(([offsets]) => offsets.length)).size).toBe(30);
  for (const [offsets] of cases) {
    expect(fenwickDebt(offsets), JSON.stringify(offsets)).toBe(enumerateDebt(offsets));
  }
});

it("verifies full-size benchmark charges using their input patterns", () => {
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const [descending, alternating] = benchmarks;
  const size = 100_000;
  expect(descending.args[0]).toEqual(Array.from({ length: size }, (_, i) => size - i));
  // A pair separated by gap positions contributes exactly gap on this input.
  let total = 0;
  for (let gap = 1; gap < size; gap++) total += gap * (size - gap);
  expect(descending.expected).toBe(total);
  expect(alternating.args[0]).toEqual(Array.from({ length: size }, (_, i) => i % 2 === 0 ? 1_000_000 : -1_000_000));
  total = 0;
  for (let low = 1; low <= size / 2; low++) total += low * 2_000_000;
  expect(alternating.expected).toBe(total);
  for (const benchmark of benchmarks) {
    expect(Number.isSafeInteger(benchmark.expected)).toBe(true);
    expect(fenwickDebt(benchmark.args[0] as number[])).toBe(benchmark.expected);
  }
});
