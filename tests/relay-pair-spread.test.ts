// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-pair-spread.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function spreadByPairs(offsets: number[]) {
  let spread = 0;
  for (let left = 0; left < offsets.length; left++) {
    for (let right = left + 1; right < offsets.length; right++) {
      spread += Math.abs(offsets[left] - offsets[right]);
    }
  }
  return spread;
}

function spreadBySortedGaps(offsets: number[]) {
  const sorted = [...offsets].sort((left, right) => left - right);
  let spread = 0;
  for (let index = 1; index < sorted.length; index++) {
    const gap = sorted[index] - sorted[index - 1];
    spread += gap * index * (sorted.length - index);
  }
  return spread;
}

it("checks examples and edge cases by enumerating every unordered pair", () => {
  for (const { args, expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    expect(spreadByPairs(args[0] as number[]), JSON.stringify(args)).toBe(expected);
  }
});

it("matches pair enumeration with the sorted-gap formula on 2,000 seeded logs", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2_000);
  for (const [offsets] of cases) {
    expect(spreadBySortedGaps(offsets)).toBe(spreadByPairs(offsets));
  }
});

it("checks both full-size benchmarks with independent closed forms", () => {
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const size = 100_000;
  const boundary = 1_000_000;
  const half = size / 2;
  const [extremes, descending] = benchmarks;
  expect(extremes.args).toEqual([Array.from({ length: size }, (_, index) =>
    index % 2 === 0 ? -boundary : boundary)]);
  expect(extremes.expected).toBe(half * half * 2 * boundary);
  expect(descending.args).toEqual([Array.from({ length: size }, (_, index) => half - 1 - index)]);
  expect(descending.expected).toBe(size * (size * size - 1) / 6);
  for (const { args, expected } of benchmarks) {
    expect(spreadBySortedGaps(args[0] as number[])).toBe(expected);
  }
});
