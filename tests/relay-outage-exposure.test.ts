// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-outage-exposure.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function byEnumeratingCaptures(readings: number[]) {
  let total = 0;
  for (let start = 0; start < readings.length; start++) {
    let outages = 0;
    for (let end = start; end < readings.length; end++) {
      if (readings[end] === 0) outages++;
      if (outages === 1) total += end - start + 1;
    }
  }
  return total;
}

function byEndingPosition(readings: number[]) {
  let previousZero = -1;
  let lastZero = -1;
  let total = 0;
  for (const [end, reading] of readings.entries()) {
    if (reading === 0) {
      previousZero = lastZero;
      lastZero = end;
    }
    const count = lastZero - previousZero;
    const shortest = end - lastZero + 1;
    const longest = end - previousZero;
    total += count * (shortest + longest) / 2;
  }
  return total;
}

it("checks examples and edge cases against explicit capture enumeration", () => {
  for (const { args, expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [readings] = args as [number[]];
    expect(byEnumeratingCaptures(readings), JSON.stringify(readings)).toBe(expected);
    expect(byEndingPosition(readings), JSON.stringify(readings)).toBe(expected);
  }
});

it("matches explicit enumeration on 2,000 seeded logs", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2_000);
  for (const [readings] of cases) {
    expect(byEndingPosition(readings), JSON.stringify(readings)).toBe(byEnumeratingCaptures(readings));
  }
});

it("checks full-size logs with a central or trailing outage", () => {
  const size = 100_000;
  const benchmarks = draft.tests.filter(test => test.benchmark);
  const outageIndices = [49_999, 99_999];
  expect(benchmarks).toHaveLength(outageIndices.length);
  for (const [index, outageIndex] of outageIndices.entries()) {
    const { args, expected } = benchmarks[index];
    const [readings] = args as [number[]];
    expect(readings).toEqual(Array.from({ length: size }, (_, i) => i === outageIndex ? 0 : 1));
    // Pair each possible start with each possible end. Their average length is (size + 1) / 2.
    expect(expected).toBe((outageIndex + 1) * (size - outageIndex) * (size + 1) / 2);
    expect(byEndingPosition(readings)).toBe(expected);
  }
});
