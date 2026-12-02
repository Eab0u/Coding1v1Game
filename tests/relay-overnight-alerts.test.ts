// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-overnight-alerts.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function enumerateWaits(levels: number[]) {
  return levels.map((level, start) => {
    const upcoming = [...levels.slice(start + 1), ...levels.slice(0, start)];
    return upcoming.findIndex(candidate => candidate > level) + 1;
  });
}

it("checks all ordinary fixtures against a rotated-schedule oracle", () => {
  expect(draft).toMatchObject({ slug: "relay-overnight-alerts", difficulty: "medium" });
  for (const fixture of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    expect(fixture.expected).toEqual(enumerateWaits(fixture.args[0] as number[]));
  }
});

it("generates deterministic schedules and checks rotation and translation invariants", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2000);
  expect(cases).toEqual(generateSmallCases(draft));
  expect(cases.some(([levels]) => levels.length === 0)).toBe(true);
  expect(cases.some(([levels]) => enumerateWaits(levels).some((wait, index) =>
    wait > 0 && index + wait >= levels.length))).toBe(true);

  for (const [levels] of cases) {
    const waits = enumerateWaits(levels);
    expect(enumerateWaits([...levels.slice(1), ...levels.slice(0, 1)]))
      .toEqual([...waits.slice(1), ...waits.slice(0, 1)]);
    expect(enumerateWaits(levels.map(level => level + 10))).toEqual(waits);
  }
});

it("checks maximum-size benchmark answers and the quadratic scan workload", () => {
  const size = 100_000;
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const [descending, tied] = benchmarks;
  expect(descending.args).toEqual([Array.from({ length: size }, (_, index) => size - index)]);
  // Every tick except the maximum waits until the first tick of the next day.
  expect(descending.expected).toEqual([0, ...Array.from({ length: size - 1 }, (_, index) => size - 1 - index)]);
  expect(tied.args).toEqual([Array(size).fill(-1)]);
  expect(tied.expected).toEqual(Array(size).fill(0));
  expect((size - 1) * (size + 2) / 2).toBeGreaterThan(5_000_000_000);
  expect(size * (size - 1)).toBeGreaterThan(9_000_000_000);
});
