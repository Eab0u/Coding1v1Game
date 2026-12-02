// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-single-peak.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function byCaptureEnumeration(strengths: number[]) {
  let total = 0;
  for (let start = 0; start < strengths.length; start++) {
    for (let end = start + 1; end <= strengths.length; end++) {
      const capture = strengths.slice(start, end);
      const peak = Math.max(...capture);
      if (capture.filter(strength => strength === peak).length === 1) total++;
    }
  }
  return total;
}

function byPeakBoundaries(strengths: number[]) {
  const leftChoices: number[] = [];
  const stack: number[] = [];
  for (const [index, strength] of strengths.entries()) {
    while (stack.length && strengths[stack.at(-1)!] < strength) stack.pop();
    leftChoices.push(index - (stack.at(-1) ?? -1));
    stack.push(index);
  }

  stack.length = 0;
  let total = 0;
  for (let index = strengths.length - 1; index >= 0; index--) {
    while (stack.length && strengths[stack.at(-1)!] < strengths[index]) stack.pop();
    total += leftChoices[index] * ((stack.at(-1) ?? strengths.length) - index);
    stack.push(index);
  }
  return total;
}

it("checks authored captures with repeated peaks and repeated lower readings", () => {
  for (const { args, expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const strengths = args[0] as number[];
    expect(byCaptureEnumeration(strengths), JSON.stringify(args)).toBe(expected);
    expect(byPeakBoundaries(strengths), JSON.stringify(args)).toBe(expected);
  }
});

it("matches direct capture enumeration on 2,000 seeded logs", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2_000);
  for (const [strengths] of cases) {
    expect(byPeakBoundaries(strengths), JSON.stringify(strengths)).toBe(byCaptureEnumeration(strengths));
  }
});

it("checks both full-size benchmark answers from the shape of each log", () => {
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const [flat, rising] = benchmarks;
  const size = 100_000;
  expect(flat.args).toEqual([Array(size).fill(-1_000_000)]);
  expect(flat.expected).toBe(size);
  expect(rising.args).toEqual([Array.from({ length: size }, (_, index) => index - size / 2)]);
  expect(rising.expected).toBe(size * (size + 1) / 2);
  for (const { args, expected } of benchmarks) {
    expect(byPeakBoundaries(args[0] as number[])).toBe(expected);
  }
});
