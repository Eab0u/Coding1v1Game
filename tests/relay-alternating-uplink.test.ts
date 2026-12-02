// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const draft = parseProblemDraft(JSON.parse(await readFile(
  new URL("../problems/drafts/relay-alternating-uplink.json", import.meta.url), "utf8",
)));

function enumerateUplinks(readings: number[]) {
  let bestLength = 0;
  let count = 0;
  function visit(start: number, length: number, previous: number) {
    if (length > bestLength) {
      bestLength = length;
      count = 1;
    } else if (length > 0 && length === bestLength) {
      count++;
    }
    for (let index = start; index < readings.length; index++) {
      const reading = readings[index];
      if (length === 0 || (reading > previous && (reading & 1) !== (previous & 1))) {
        visit(index + 1, length + 1, reading);
      }
    }
  }
  visit(0, 0, 0);
  return count;
}

function countByEndpoint(readings: number[]) {
  const lengths = readings.map(() => 1);
  const counts = readings.map(() => 1);
  for (let end = 0; end < readings.length; end++) {
    for (let start = 0; start < end; start++) {
      if (readings[start] >= readings[end] || (readings[start] & 1) === (readings[end] & 1)) continue;
      const length = lengths[start] + 1;
      if (length > lengths[end]) {
        lengths[end] = length;
        counts[end] = counts[start];
      } else if (length === lengths[end]) {
        counts[end] += counts[start];
      }
    }
  }
  const longest = Math.max(...lengths);
  return counts.reduce((total, count, index) => total + (lengths[index] === longest ? count : 0), 0);
}

it("checks signed readings, repeated values and competing endpoints by exhaustive enumeration", () => {
  expect(draft.difficulty).toBe("hard");
  for (const { args, expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [readings] = args as [number[]];
    expect(enumerateUplinks(readings), JSON.stringify(args)).toBe(expected);
  }
});

it("compares endpoint counts with exhaustive enumeration on 2,000 seeded logs", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2_000);
  for (const [readings] of cases) {
    expect(countByEndpoint(readings), JSON.stringify(readings)).toBe(enumerateUplinks(readings));
  }
});

it("checks two full-size benchmarks with independently derived counts", () => {
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const [constant, paired] = benchmarks;
  const size = 100_000;
  expect(constant.args).toEqual([Array(size).fill(-1)]);
  expect(constant.expected).toBe(size);
  // Each increasing pair offers two interchangeable indices of the same parity.
  expect(paired.args).toEqual([Array.from({ length: size }, (_, index) => Math.floor(index / 2) - size / 4)]);
  expect(paired.expected).toBe(Number(BigInt(2) ** BigInt(size / 2) % BigInt(1_000_000_007)));
});
