// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-capture-charge.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function enumerateCaptures(changes: number[], minimum: number) {
  let best = -Infinity;
  for (let start = 0; start <= changes.length - minimum; start++) {
    for (let length = minimum; length <= 2 * minimum && start + length <= changes.length; length++) {
      const charge = changes.slice(start, start + length).reduce((sum, change) => sum + change, 0);
      best = Math.max(best, charge);
    }
  }
  return best;
}

function byPrefixMinimum(changes: number[], minimum: number) {
  const prefix = [0];
  for (const change of changes) prefix.push(prefix.at(-1)! + change);

  const candidates: number[] = [];
  let front = 0;
  let best = -Infinity;
  for (let end = minimum; end < prefix.length; end++) {
    while (front < candidates.length && candidates[front] < end - 2 * minimum) front++;
    const entering = end - minimum;
    while (front < candidates.length && prefix[candidates.at(-1)!] >= prefix[entering]) {
      candidates.pop();
    }
    candidates.push(entering);
    best = Math.max(best, prefix[end] - prefix[candidates[front]]);
  }
  return best;
}

it("checks authored fixtures for negative totals, repeated prefix sums and capture length limits", () => {
  for (const { args, expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [changes, minimum] = args as [number[], number];
    expect(enumerateCaptures(changes, minimum), JSON.stringify(args)).toBe(expected);
    expect(byPrefixMinimum(changes, minimum), JSON.stringify(args)).toBe(expected);
  }
});

it("matches direct enumeration on 2,000 seeded logs", () => {
  const cases = generateSmallCases(draft) as [number[], number][];
  expect(cases).toHaveLength(2_000);
  for (const [changes, minimum] of cases) {
    expect(minimum).toBeLessThanOrEqual(changes.length);
    expect(byPrefixMinimum(changes, minimum)).toBe(enumerateCaptures(changes, minimum));
  }
});

it("checks independent answers for both full-size benchmarks", () => {
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const [positive, alternating] = benchmarks;
  const size = 100_000;
  const magnitude = 1_000_000;

  // Every additional positive reading helps until the length ceiling.
  expect(positive.args).toEqual([Array(size).fill(magnitude), 25_000]);
  expect(positive.expected).toBe(50_000 * magnitude);

  // Even captures cancel. An allowed odd capture starting on a positive reading keeps one charge.
  expect(alternating.args).toEqual([Array.from({ length: size }, (_, index) => index % 2 ? -magnitude : magnitude), 40_000]);
  expect(alternating.expected).toBe(magnitude);

  for (const { args, expected } of benchmarks) {
    const [changes, minimum] = args as [number[], number];
    expect(byPrefixMinimum(changes, minimum)).toBe(expected);
  }
});
