// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const source = new URL("../problems/drafts/relay-packet-consolidation.json", import.meta.url);
const draft = parseProblemDraft(JSON.parse(await readFile(source, "utf8")));
const costs = new Map<string, number>();

function exhaustiveCost(sizes: number[]): number {
  if (sizes.length < 2) return 0;
  const bundles = sizes.toSorted((a, b) => a - b);
  const key = bundles.join(",");
  const cached = costs.get(key);
  if (cached !== undefined) return cached;

  let best = Infinity;
  for (let first = 0; first < bundles.length; first++) {
    for (let second = first + 1; second < bundles.length; second++) {
      const combined = bundles[first] + bundles[second];
      const remaining = bundles.filter((_, index) => index !== first && index !== second);
      best = Math.min(best, combined + exhaustiveCost([...remaining, combined]));
    }
  }
  costs.set(key, best);
  return best;
}

function sortedMergeCost(sizes: number[]) {
  const bundles = sizes.toSorted((a, b) => a - b);
  let cost = 0;
  while (bundles.length > 1) {
    const [first, second] = bundles.splice(0, 2);
    const combined = first + second;
    cost += combined;
    bundles.push(combined);
    bundles.sort((a, b) => a - b);
  }
  return cost;
}

it("checks all small fixtures against every possible merge order", () => {
  expect(draft).toMatchObject({ slug: "relay-packet-consolidation", difficulty: "medium" });
  for (const fixture of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [sizes] = fixture.args as [number[]];
    expect(exhaustiveCost(sizes), JSON.stringify(sizes)).toBe(fixture.expected);
  }
});

it("checks greedy selection against exhaustive search on 2000 seeded inputs", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2000);
  for (const [sizes] of cases) {
    expect(sortedMergeCost(sizes), JSON.stringify(sizes)).toBe(exhaustiveCost(sizes));
  }
});

it("checks full-size tied-weight and zero-weight benchmarks", () => {
  const count = 100_000;
  const size = 2_000;
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const [uniform, mostlyZero] = benchmarks;
  expect(uniform.args).toEqual([Array(count).fill(size)]);
  // Splitting leaves of a depth-16 tree introduces pairs of depth-17 leaves.
  const splits = count - 2 ** 16;
  expect(uniform.expected).toBe(size * (16 * (count - 2 * splits) + 17 * 2 * splits));
  expect(mostlyZero.args).toEqual([[1_000_000, ...Array(count - 1).fill(0)]]);
  expect(mostlyZero.expected).toBe(1_000_000);
});
