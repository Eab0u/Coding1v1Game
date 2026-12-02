// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-upgrade-wait.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function scanWaits(readings: number[]) {
  return readings.reduce((total, reading, start) => {
    for (let distance = 1; distance < readings.length; distance++) {
      if (readings[(start + distance) % readings.length] > reading) return total + distance;
    }
    return total;
  }, 0);
}

function stackWaits(readings: number[]) {
  const pending: number[] = [];
  let total = 0;
  for (let position = 0; position < 2 * readings.length; position++) {
    const reading = readings[position % readings.length];
    while (pending.length && readings[pending[pending.length - 1]] < reading) {
      total += position - pending.pop()!;
    }
    if (position < readings.length) pending.push(position);
  }
  return total;
}

it("verifies examples and ordinary fixtures with clockwise scans", () => {
  for (const { args, expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [readings] = args as [number[]];
    expect(scanWaits(readings)).toBe(expected);
    expect(stackWaits(readings)).toBe(expected);
  }
});

it("compares the stack with direct scans on 2,000 seeded cases", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2_000);
  expect(new Set(cases.map(([readings]) => readings.length)).size).toBe(40);
  for (const [readings] of cases) {
    expect(stackWaits(readings), JSON.stringify(readings)).toBe(scanWaits(readings));
  }
});

it("verifies full-size constant and descending benchmarks", () => {
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const [constant, descending] = benchmarks;
  const size = 100_000;
  expect(constant.args[0]).toEqual(Array(size).fill(-1));
  expect(constant.expected).toBe(0);
  expect(descending.args[0]).toEqual(Array.from({ length: size }, (_, index) => size - index));
  // Every relay after index zero waits until it wraps to the maximum at index zero.
  expect(descending.expected).toBe(size * (size - 1) / 2);
  expect(descending.expected).toBeGreaterThan(2 ** 31 - 1);
  for (const { args, expected } of benchmarks) {
    expect(stackWaits(args[0] as number[])).toBe(expected);
  }
});
