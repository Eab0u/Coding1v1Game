// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-neutral-signals.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function enumerateIntervals(masks: number[]) {
  let total = 0;
  for (let left = 0; left < masks.length; left++) {
    let combined = 0;
    for (let right = left; right < masks.length; right++) {
      combined ^= masks[right];
      if (combined === 0) total++;
    }
  }
  return total;
}

function countEqualPrefixes(masks: number[]) {
  const frequency = Array<number>(1024).fill(0);
  frequency[0] = 1;
  let prefix = 0;
  let total = 0;
  for (const mask of masks) {
    prefix ^= mask;
    total += frequency[prefix];
    frequency[prefix]++;
  }
  return total;
}

it("counts the examples and ordinary fixtures by enumerating their intervals", () => {
  expect(draft).toMatchObject({ slug: "relay-neutral-signals", difficulty: "medium" });
  for (const { args, expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [masks] = args as [number[]];
    expect(enumerateIntervals(masks)).toBe(expected);
    expect(countEqualPrefixes(masks)).toBe(expected);
  }
});

it("compares prefix counts with enumeration on 2,000 deterministic inputs", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2_000);
  expect(new Set(cases.map(([masks]) => masks.length)).size).toBe(30);
  for (const [masks] of cases) {
    expect(countEqualPrefixes(masks), JSON.stringify(masks)).toBe(enumerateIntervals(masks));
  }
});

it("verifies large benchmark answers by counting admissible interval lengths", () => {
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const [zeros, alternating] = benchmarks;
  const n = 100_000;
  expect(zeros.args[0]).toEqual(Array(n).fill(0));
  expect(zeros.expected).toBe(n * (n + 1) / 2);
  expect(alternating.args[0]).toEqual(Array.from({ length: n }, (_, i) => i % 2 === 0 ? 1023 : 512));
  // Both masks occur an even number of times precisely for lengths divisible by four.
  let expected = 0;
  for (let length = 4; length <= n; length += 4) {
    expected += n - length + 1;
  }
  expect(alternating.expected).toBe(expected);
  for (const benchmark of benchmarks) {
    expect(countEqualPrefixes(benchmark.args[0] as number[])).toBe(benchmark.expected);
  }
});
