// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-stable-captures.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));
type CaptureInput = [levels: number[], tolerance: number, minimum: number];

// Evaluate fixture data without executing either sandbox solution.
function countByLength(levels: number[], tolerance: number, minimum: number) {
  let answer = 0;
  for (let length = minimum; length <= levels.length; length++) {
    for (let start = 0; start + length <= levels.length; start++) {
      const capture = levels.slice(start, start + length);
      if (Math.max(...capture) - Math.min(...capture) <= tolerance) answer++;
    }
  }
  return answer;
}

it("checks the examples and ordinary cases against interval enumeration", () => {
  expect(draft).toMatchObject({
    slug: "relay-stable-captures",
    difficulty: "medium",
    functionName: "relay_stable_captures",
  });
  for (const fixture of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    expect(countByLength(...fixture.args as CaptureInput)).toBe(fixture.expected);
  }
});

it("checks seeded inputs against reversal, translation and unconstrained spread", () => {
  const cases = generateSmallCases(draft) as CaptureInput[];
  expect(cases).toHaveLength(2000);
  expect(cases).toEqual(generateSmallCases(draft));
  expect(cases.some(([levels, , minimum]) => minimum > levels.length)).toBe(true);
  expect(cases.some(args => countByLength(...args) > 0)).toBe(true);
  for (const [levels, tolerance, minimum] of cases) {
    const count = countByLength(levels, tolerance, minimum);
    expect(countByLength([...levels].reverse(), tolerance, minimum)).toBe(count);
    expect(countByLength(levels.map(level => level + 40), tolerance, minimum)).toBe(count);
    expect(countByLength(levels, tolerance, minimum + 1)).toBeLessThanOrEqual(count);
    const eligibleLengths = Math.max(0, levels.length - minimum + 1);
    expect(countByLength(levels, 16, minimum)).toBe(eligibleLengths * (eligibleLengths + 1) / 2);
  }
});

it("certifies both maximum-size benchmarks and their quadratic baseline workload", () => {
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  expect(benchmarks[0].args).toEqual([
    Array.from({ length: 100000 }, (_, index) => index % 2 ? -1000000 : 1000000),
    2000000,
    3,
  ]);
  expect(benchmarks[0].expected).toBe(99998 * 99999 / 2);
  expect(benchmarks[1].args).toEqual([
    [...Array<number>(50000).fill(0), ...Array<number>(50000).fill(1)],
    0,
    2,
  ]);
  expect(benchmarks[1].expected).toBe(2 * (49999 * 50000 / 2));
  expect(100000 * 100001 / 2).toBeGreaterThan(5_000_000_000);
  expect(2 * (50000 * 50001 / 2)).toBeGreaterThan(2_500_000_000);
});
