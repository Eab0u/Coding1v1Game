// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-activation-waves.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function simulateSignals(ranges: number[]) {
  const activationRound = [0, ...Array<number>(ranges.length - 1).fill(Infinity)];
  for (let relay = 0; relay < ranges.length; relay++) {
    const end = Math.min(ranges.length - 1, relay + ranges[relay]);
    for (let target = relay + 1; target <= end; target++) {
      activationRound[target] = Math.min(activationRound[target], activationRound[relay] + 1);
    }
  }
  const waves: number[] = [];
  for (const round of activationRound.slice(1)) {
    if (Number.isFinite(round)) waves[round - 1] = (waves[round - 1] ?? 0) + 1;
  }
  return waves;
}

function scanFrontiers(ranges: number[]) {
  const waves: number[] = [];
  let first = 0;
  let last = 0;
  while (last < ranges.length - 1) {
    let nextLast = last;
    for (let relay = first; relay <= last; relay++) {
      nextLast = Math.max(nextLast, Math.min(ranges.length - 1, relay + ranges[relay]));
    }
    if (nextLast === last) break;
    waves.push(nextLast - last);
    first = last + 1;
    last = nextLast;
  }
  return waves;
}

it("checks fixtures for overlapping signals, blocked relays, oversized ranges and multiple rounds", () => {
  expect(draft).toMatchObject({ slug: "relay-activation-waves", difficulty: "medium" });
  for (const fixture of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [ranges] = fixture.args as [number[]];
    expect(simulateSignals(ranges)).toEqual(fixture.expected);
    expect(scanFrontiers(ranges)).toEqual(fixture.expected);
  }
});

it("compares frontier scanning with explicit signal propagation on 2,000 seeded inputs", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2_000);
  expect(new Set(cases.map(args => JSON.stringify(args))).size).toBeGreaterThan(1_500);
  for (const [ranges] of cases) {
    expect(scanFrontiers(ranges)).toEqual(simulateSignals(ranges));
  }
});

it("checks full-size dense and blocked inputs against their known activation rounds", () => {
  const size = 100_000;
  const half = size / 2;
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks.map(test => test.args)).toEqual([
    [Array(size).fill(half)],
    [Array.from({ length: size }, (_, index) => index < half ? half - 1 - index : size)],
  ]);
  // The first input reaches the right half in two waves. In the second,
  // every reachable relay stops sending at the same boundary.
  expect(benchmarks.map(test => test.expected)).toEqual([[half, half - 1], [half - 1]]);
  for (const benchmark of benchmarks) {
    expect(scanFrontiers(benchmark.args[0] as number[])).toEqual(benchmark.expected);
  }
});
