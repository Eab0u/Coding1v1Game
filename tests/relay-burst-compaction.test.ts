// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const source = new URL("../problems/drafts/relay-burst-compaction.json", import.meta.url);
const draft = parseProblemDraft(JSON.parse(await readFile(source, "utf8")));

function enumerateStarts(slots: number[]) {
  const positions = slots.flatMap((bit, index) => bit ? [index] : []);
  let best = Infinity;
  for (let start = 0; start <= slots.length - positions.length; start++) {
    const moves = positions.reduce((sum, position, rank) => sum + Math.abs(position - start - rank), 0);
    best = Math.min(best, moves);
  }
  return best;
}

function medianCost(slots: number[]) {
  const offsets: number[] = [];
  slots.forEach((bit, index) => {
    if (bit) offsets.push(index - offsets.length);
  });
  if (offsets.length === 0) return 0;
  const median = offsets[Math.floor(offsets.length / 2)];
  return offsets.reduce((sum, offset) => sum + Math.abs(offset - median), 0);
}

it("verifies examples and small hidden fixtures by enumerating every destination", () => {
  expect(draft).toMatchObject({ slug: "relay-burst-compaction", difficulty: "medium" });
  for (const fixture of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [slots] = fixture.args as [number[]];
    expect(enumerateStarts(slots), JSON.stringify(slots)).toBe(fixture.expected);
  }
});

it("compares the median approach with exhaustive destination search on 2000 seeded records", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2000);
  for (const [slots] of cases) {
    expect(medianCost(slots), JSON.stringify(slots)).toBe(enumerateStarts(slots));
  }
});

it("verifies alternating and widely separated full-size benchmarks", () => {
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const [alternating, separated] = benchmarks;
  const half = 25_000;
  expect(alternating.args).toEqual([Array.from({ length: 4 * half }, (_, index) => 1 - index % 2)]);
  // Adjusted positions range from 0 to 49,999, so median distances sum to half squared.
  expect(alternating.expected).toBe(half ** 2);
  expect(separated.args).toEqual([[...Array(half).fill(1), ...Array(2 * half).fill(0), ...Array(half).fill(1)]]);
  // Each pair of opposing 1s has adjusted positions separated by the full gap.
  expect(separated.expected).toBe(2 * half ** 2);
  for (const { args, expected } of benchmarks) {
    expect(medianCost(args[0] as number[])).toBe(expected);
  }
});
