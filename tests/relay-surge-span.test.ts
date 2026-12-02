// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-surge-span.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function enumerateSpans(changes: number[], threshold: number) {
  for (let length = 2; length <= changes.length; length++) {
    for (let start = 0; start + length <= changes.length; start++) {
      const end = start + length;
      const total = changes.slice(start, end).reduce((sum, change) => sum + change, 0);
      if (total >= threshold) return [start, end];
    }
  }
  return [];
}

function findSpan(changes: number[], threshold: number) {
  const prefix = [0];
  for (const change of changes) prefix.push(prefix.at(-1)! + change);

  const candidates: number[] = [];
  let head = 0;
  let bestLength = Infinity;
  let best: number[] = [];
  for (let end = 2; end < prefix.length; end++) {
    const eligible = end - 2;
    while (candidates.length > head && prefix[candidates.at(-1)!] >= prefix[eligible]) {
      candidates.pop();
    }
    candidates.push(eligible);
    while (head < candidates.length && prefix[end] - prefix[candidates[head]] >= threshold) {
      const start = candidates[head++];
      if (end - start < bestLength) {
        bestLength = end - start;
        best = [start, end];
      }
    }
  }
  return best;
}

it("verifies authored examples and ordinary cases against exhaustive spans", () => {
  for (const { args, expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [changes, threshold] = args as [number[], number];
    expect(enumerateSpans(changes, threshold)).toEqual(expected);
    expect(findSpan(changes, threshold)).toEqual(expected);
  }
});

it("compares the deque with exhaustive spans on 2,000 seeded inputs", () => {
  const cases = generateSmallCases(draft) as [number[], number][];
  expect(cases).toHaveLength(2_000);
  for (const [changes, threshold] of cases) {
    expect(findSpan(changes, threshold), JSON.stringify([changes, threshold]))
      .toEqual(enumerateSpans(changes, threshold));
  }
});

it("verifies the full-size alternating and wide-prefix benchmark fixtures", () => {
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const [alternating, uniform] = benchmarks;
  expect(alternating.args).toEqual([Array.from({ length: 100_000 }, (_, index) => index % 2 ? -1_000_000 : 1_000_000), 1_000_000]);
  // Every length-two span sums to zero. The first length-three span reaches the threshold.
  expect(alternating.expected).toEqual([0, 3]);
  expect(uniform.args).toEqual([Array(100_000).fill(1_000_000), 100_000_000_000]);
  // Only the entire uniform array reaches the threshold.
  expect(uniform.expected).toEqual([0, 100_000]);
  for (const { args, expected } of benchmarks) {
    expect(findSpan(...args as [number[], number])).toEqual(expected);
  }
});
