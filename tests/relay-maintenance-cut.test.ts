// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const source = new URL("../problems/drafts/relay-maintenance-cut.json", import.meta.url);
const draft = parseProblemDraft(JSON.parse(await readFile(source, "utf8")));

function enumerateCuts(readings: number[], length: number) {
  let best = Infinity;
  for (let start = 0; start <= readings.length - length; start++) {
    const kept = readings.slice(0, start).concat(readings.slice(start + length));
    const gaps = kept.slice(1).map((value, index) => Math.abs(value - kept[index]));
    best = Math.min(best, Math.max(...gaps));
  }
  return best;
}

function minimumJump(readings: number[], length: number) {
  const gaps = readings.slice(1).map((value, index) => Math.abs(value - readings[index]));
  const suffix = Array(readings.length + 1).fill(0);
  for (let index = gaps.length - 1; index >= 0; index--) {
    suffix[index] = Math.max(suffix[index + 1], gaps[index]);
  }
  let prefix = 0;
  let best = suffix[length];
  for (let start = 1; start <= readings.length - length; start++) {
    prefix = Math.max(prefix, gaps[start - 2] ?? 0);
    const end = start + length;
    const bridge = end < readings.length ? Math.abs(readings[end] - readings[start - 1]) : 0;
    best = Math.min(best, Math.max(prefix, bridge, suffix[end]));
  }
  return best;
}

it("verifies every example and ordinary hidden case, including cuts at either end", () => {
  for (const { args, expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [readings, length] = args as [number[], number];
    expect(enumerateCuts(readings, length)).toBe(expected);
    expect(minimumJump(readings, length)).toBe(expected);
  }
});

it("compares the linear approach to enumeration on 2000 legal seeded cases", () => {
  const cases = generateSmallCases(draft) as [number[], number][];
  expect(cases).toHaveLength(2000);
  expect(new Set(cases.map(([, length]) => length)).size).toBe(14);
  for (const [readings, length] of cases) {
    expect(readings).toHaveLength(16);
    expect(length).toBeGreaterThanOrEqual(1);
    expect(length).toBeLessThanOrEqual(readings.length - 2);
    expect(minimumJump(readings, length)).toBe(enumerateCuts(readings, length));
  }
});

it("verifies full-size benchmarks with independently known optima", () => {
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const [ramp, spike] = benchmarks;
  expect(ramp.args).toEqual([Array.from({ length: 100_000 }, (_, index) => index), 50_000]);
  // Every retained pair differs by at least one, and cutting an end attains one.
  expect(ramp.expected).toBe(1);
  expect(spike.args).toEqual([
    Array.from({ length: 100_000 }, (_, index) => index === 50_000 ? -1_000_000 : 1_000_000),
    1,
  ]);
  // Removing the unique spike leaves a constant log.
  expect(spike.expected).toBe(0);
  for (const { args, expected } of benchmarks) {
    const [readings, length] = args as [number[], number];
    expect(minimumJump(readings, length)).toBe(expected);
    const cuts = readings.length - length + 1;
    const retainedGaps = readings.length - length - 1;
    expect(cuts * retainedGaps).toBeGreaterThan(2_000_000_000);
  }
});
