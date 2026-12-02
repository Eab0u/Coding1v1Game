// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-charge-batches.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function byEarliestFinish(readings: number[], target: number) {
  let batches = 0;
  let prefix = 0;
  let seen = new Set([0]);
  for (const reading of readings) {
    prefix += reading;
    if (seen.has(prefix - target)) {
      batches++;
      prefix = 0;
      seen = new Set([0]);
    } else {
      seen.add(prefix);
    }
  }
  return batches;
}

function byEnumeratingSpans(readings: number[], target: number) {
  const best = new Array<number>(readings.length + 1).fill(0);
  for (let start = readings.length - 1; start >= 0; start--) {
    best[start] = best[start + 1];
    let sum = 0;
    for (let end = start; end < readings.length; end++) {
      sum += readings[end];
      if (sum === target) best[start] = Math.max(best[start], 1 + best[end + 1]);
    }
  }
  return best[0];
}

it("checks signed targets, zero targets, touching batches and unused readings", () => {
  for (const { args, expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [readings, target] = args as [number[], number];
    expect(byEnumeratingSpans(readings, target), JSON.stringify(args)).toBe(expected);
    expect(byEarliestFinish(readings, target), JSON.stringify(args)).toBe(expected);
  }
});

it("matches earliest finish with exhaustive span choices on 2,000 seeded logs", () => {
  const cases = generateSmallCases(draft) as [number[], number][];
  expect(cases).toHaveLength(2_000);
  for (const [readings, target] of cases) {
    expect(byEarliestFinish(readings, target)).toBe(byEnumeratingSpans(readings, target));
  }
});

it("checks the full-size benchmarks with parity and length bounds", () => {
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const size = 100_000;
  expect(benchmarks[0]).toMatchObject({ args: [Array(size).fill(2), 1], expected: 0 });
  expect(benchmarks[1]).toMatchObject({
    args: [Array.from({ length: size }, (_, index) => index % 2 === 0 ? 100_000 : -100_000), 0],
    expected: size / 2,
  });
  for (const { args, expected } of benchmarks) {
    expect(byEarliestFinish(...args as [number[], number])).toBe(expected);
  }
});
