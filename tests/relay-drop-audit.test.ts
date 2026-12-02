// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-drop-audit.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));
type AuditArgs = [readings: number[], reach: number, drop: number];

function countByEnumeration(readings: number[], reach: number, drop: number) {
  let count = 0;
  for (let left = 0; left < readings.length; left++) {
    for (let right = left + 1; right < readings.length; right++) {
      if (right - left <= reach && readings[left] - readings[right] >= drop) count++;
    }
  }
  return count;
}

function countByWindow(readings: number[], reach: number, drop: number) {
  const levels = [...new Set(readings)].sort((a, b) => a - b);
  const ranks = new Map(levels.map((level, index) => [level, index + 1]));
  const counts = Array<number>(levels.length + 1).fill(0);

  function update(level: number, delta: number) {
    for (let index = ranks.get(level)!; index < counts.length; index += index & -index) {
      counts[index] += delta;
    }
  }

  let total = 0;
  for (const [right, level] of readings.entries()) {
    const expired = right - reach - 1;
    if (expired >= 0) update(readings[expired], -1);

    let low = 0;
    let high = levels.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (levels[mid] < level + drop) low = mid + 1;
      else high = mid;
    }

    let belowThreshold = 0;
    for (let index = low; index > 0; index -= index & -index) {
      belowThreshold += counts[index];
    }
    total += Math.min(reach, right) - belowThreshold;
    update(level, 1);
  }
  return total;
}

it("checks distance boundaries, inclusive drops, duplicates and extreme readings", () => {
  for (const { args, expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    expect(countByEnumeration(...args as AuditArgs)).toBe(expected);
    expect(countByWindow(...args as AuditArgs)).toBe(expected);
  }
});

it("agrees with exhaustive pair enumeration on 2,000 seeded audits", () => {
  const cases = generateSmallCases(draft) as AuditArgs[];
  expect(cases).toHaveLength(2_000);
  for (const args of cases) {
    expect(countByWindow(...args), JSON.stringify(args)).toBe(countByEnumeration(...args));
  }
});

it("verifies three full-size benchmarks with closed-form counts", () => {
  const n = 100_000;
  const half = n / 2;
  const quarter = n / 4;
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks.map(({ args: [, reach, drop] }) => [reach, drop])).toEqual([
    [n, 1], [n, 1], [half, 2],
  ]);
  expect(benchmarks[0].args[0]).toEqual(Array.from({ length: n }, (_, i) => n - i));
  expect(benchmarks[1].args[0]).toEqual(Array.from({ length: n }, (_, i) => Number(i < half)));
  expect(benchmarks[2].args[0]).toEqual(Array.from({ length: n }, (_, i) => 1 - 2 * (i % 2)));

  // Every descending pair counts, then every cross-block pair counts.
  // For alternating readings, each low reading sees 1..quarter earlier highs, then quarter each.
  expect(benchmarks.map(test => test.expected)).toEqual([
    n * (n - 1) / 2, half ** 2, quarter * (quarter + 1) / 2 + quarter ** 2,
  ]);
  for (const { args, expected } of benchmarks) {
    expect(countByWindow(...args as AuditArgs)).toBe(expected);
  }
});
