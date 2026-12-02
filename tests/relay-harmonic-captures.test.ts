// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-harmonic-captures.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function gcd(left: number, right: number): number {
  while (right !== 0) {
    [left, right] = [right, left % right];
  }
  return left;
}

function byEnumeration(pulses: number[], target: number) {
  let total = 0;
  for (let start = 0; start < pulses.length; start++) {
    let divisor = 0;
    for (let end = start; end < pulses.length; end++) {
      divisor = gcd(divisor, pulses[end]);
      if (divisor === target) total++;
    }
  }
  return total;
}

function byGroupedSuffixes(pulses: number[], target: number) {
  let suffixes = new Map<number, number>();
  let total = 0;
  for (const pulse of pulses) {
    const extended = new Map([[pulse, 1]]);
    for (const [divisor, count] of suffixes) {
      const harmonic = gcd(divisor, pulse);
      extended.set(harmonic, (extended.get(harmonic) ?? 0) + count);
    }
    total += extended.get(target) ?? 0;
    suffixes = extended;
  }
  return total;
}

it("checks positional counting, exact equality, singletons and merged suffixes", () => {
  for (const { args, expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [pulses, target] = args as [number[], number];
    expect(byEnumeration(pulses, target), JSON.stringify(args)).toBe(expected);
    expect(byGroupedSuffixes(pulses, target), JSON.stringify(args)).toBe(expected);
  }
});

it("matches direct enumeration on 2,000 seeded logs", () => {
  const cases = generateSmallCases(draft) as [number[], number][];
  expect(cases).toHaveLength(2_000);
  for (const [pulses, target] of cases) {
    expect(byGroupedSuffixes(pulses, target)).toBe(byEnumeration(pulses, target));
  }
});

it("checks two full-size logs with closed-form counts above 32-bit range", () => {
  const size = 100_000;
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  expect(benchmarks[0].args).toEqual([Array(size).fill(1_000_000), 1_000_000]);
  expect(benchmarks[1].args).toEqual([Array.from({ length: size }, (_, index) => index % 2 ? 10 : 6), 2]);
  expect(benchmarks.map(test => test.expected)).toEqual([size * (size + 1) / 2, size * (size - 1) / 2]);
  for (const { args, expected } of benchmarks) {
    const [pulses, target] = args as [number[], number];
    expect(byGroupedSuffixes(pulses, target)).toBe(expected);
  }
});
