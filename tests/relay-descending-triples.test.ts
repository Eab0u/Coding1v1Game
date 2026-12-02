// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-descending-triples.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function enumerateTriples(strengths: number[]) {
  let count = 0;
  for (let first = 0; first < strengths.length; first++) {
    for (let middle = first + 1; middle < strengths.length; middle++) {
      if (strengths[first] <= strengths[middle]) continue;
      for (let last = middle + 1; last < strengths.length; last++) {
        if (strengths[middle] > strengths[last]) count++;
      }
    }
  }
  return count;
}

function countWithFenwickTrees(strengths: number[]) {
  const values = [...new Set(strengths)].sort((a, b) => b - a);
  const ranks = new Map(values.map((value, index) => [value, index + 1]));
  const singles = Array<number>(values.length + 1).fill(0);
  const pairs = Array<number>(values.length + 1).fill(0);

  function prefix(tree: number[], index: number) {
    let sum = 0;
    for (; index > 0; index -= index & -index) sum += tree[index];
    return sum;
  }

  function add(tree: number[], index: number, amount: number) {
    for (; index < tree.length; index += index & -index) tree[index] += amount;
  }

  let triples = 0;
  for (const strength of strengths) {
    const rank = ranks.get(strength)!;
    triples += prefix(pairs, rank - 1);
    add(pairs, rank, prefix(singles, rank - 1));
    add(singles, rank, 1);
  }
  return triples;
}

it("checks authored examples and ordinary cases against exhaustive enumeration", () => {
  for (const { args, expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [strengths] = args as [number[]];
    expect(enumerateTriples(strengths)).toBe(expected);
    expect(countWithFenwickTrees(strengths)).toBe(expected);
  }
});

it("agrees with exhaustive enumeration on 2,000 seeded inputs", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2_000);
  for (const [strengths] of cases) {
    expect(countWithFenwickTrees(strengths), JSON.stringify(strengths)).toBe(enumerateTriples(strengths));
  }
});

it("checks full-size descending groups and increasing distinct values", () => {
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const [descending, ascending] = benchmarks;
  expect(descending.args).toEqual([Array.from({ length: 100_000 }, (_, index) => 100 - Math.floor(index / 1_000))]);
  // Choose three different groups, then choose one reading from each.
  expect(descending.expected).toBe((100 * 99 * 98 / 6) * 1_000 ** 3);
  expect(ascending.args).toEqual([Array.from({ length: 100_000 }, (_, index) => index - 50_000)]);
  expect(ascending.expected).toBe(0);
  for (const { args, expected } of benchmarks) {
    expect(countWithFenwickTrees(...args as [number[]])).toBe(expected);
  }
});
