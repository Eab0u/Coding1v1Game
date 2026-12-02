// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const source = new URL("../problems/drafts/relay-sustained-recovery.json", import.meta.url);
const draft = parseProblemDraft(JSON.parse(await readFile(source, "utf8")));

function longestByLength(adjustments: number[], requiredGain: number) {
  for (let length = adjustments.length; length > 0; length--) {
    let gain = adjustments.slice(0, length).reduce((sum, value) => sum + value, 0);
    if (gain >= requiredGain) return length;
    for (let right = length; right < adjustments.length; right++) {
      gain += adjustments[right] - adjustments[right - length];
      if (gain >= requiredGain) return length;
    }
  }
  return 0;
}

function longestByPrefixMinima(adjustments: number[], requiredGain: number) {
  const minima = [{ index: 0, sum: 0 }];
  let sum = 0;
  let longest = 0;
  for (const [index, change] of adjustments.entries()) {
    sum += change;
    const end = index + 1;
    const threshold = sum - requiredGain;
    let low = 0;
    let high = minima.length;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (minima[middle].sum <= threshold) high = middle;
      else low = middle + 1;
    }
    if (low < minima.length) longest = Math.max(longest, end - minima[low].index);
    if (sum < minima[minima.length - 1].sum) minima.push({ index: end, sum });
  }
  return longest;
}

it("checks every public and hidden small fixture", () => {
  expect(draft).toMatchObject({ slug: "relay-sustained-recovery", difficulty: "medium" });
  for (const fixture of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [adjustments, gain] = fixture.args as [number[], number];
    expect(longestByLength(adjustments, gain), JSON.stringify(fixture.args)).toBe(fixture.expected);
    expect(longestByPrefixMinima(adjustments, gain)).toBe(fixture.expected);
  }
});

it("compares a window oracle and prefix-minimum search on 2000 seeded cases", () => {
  const cases = generateSmallCases(draft) as [number[], number][];
  expect(cases).toHaveLength(2000);
  expect(cases).toEqual(generateSmallCases(draft));
  for (const [adjustments, gain] of cases) {
    const expected = longestByLength(adjustments, gain);
    expect(longestByPrefixMinima(adjustments, gain), JSON.stringify([adjustments, gain])).toBe(expected);
    expect(longestByLength([...adjustments].reverse(), gain)).toBe(expected);
    expect(longestByLength(adjustments, gain + 1)).toBeLessThanOrEqual(expected);
  }
});

it("checks two full-size benchmarks with distinct prefix patterns", () => {
  const size = 100_000;
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const [drain, alternating] = benchmarks;
  expect(drain.args).toEqual([Array(size).fill(-1_000_000), 1]);
  expect(drain.expected).toBe(0);
  expect(alternating.args).toEqual([Array.from({ length: size }, (_, index) => index % 2 === 0 ? 1 : -1), 1]);
  // The entire log cancels. Dropping its final negative tick gives a net gain of one.
  expect(alternating.expected).toBe(size - 1);
  for (const fixture of benchmarks) {
    const [adjustments, gain] = fixture.args as [number[], number];
    expect(longestByPrefixMinima(adjustments, gain)).toBe(fixture.expected);
  }
});
