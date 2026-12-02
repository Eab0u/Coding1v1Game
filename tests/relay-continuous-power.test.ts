// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const fixtureUrl = new URL("../problems/drafts/relay-continuous-power.json", import.meta.url);
const draft = parseProblemDraft(JSON.parse(await readFile(fixtureUrl, "utf8")));

function energyByWindow(readings: number[]) {
  let best = 0;
  for (let start = 0; start < readings.length; start++) {
    let power = readings[start];
    for (let end = start; end < readings.length; end++) {
      power = Math.min(power, readings[end]);
      best = Math.max(best, power * (end - start + 1));
    }
  }
  return best;
}

function energyByPower(readings: number[]) {
  let best = 0;
  for (const power of new Set(readings)) {
    let length = 0;
    for (const reading of readings) {
      length = reading >= power ? length + 1 : 0;
      best = Math.max(best, power * length);
    }
  }
  return best;
}

it("checks the public examples and hidden edge cases", () => {
  expect(draft).toMatchObject({ slug: "relay-continuous-power", difficulty: "medium" });
  for (const fixture of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [readings] = fixture.args as [number[]];
    expect(energyByWindow(readings), JSON.stringify(readings)).toBe(fixture.expected);
    expect(energyByPower(readings)).toBe(fixture.expected);
  }
});

it("compares two data oracles and checks invariants on 2000 seeded inputs", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2000);
  expect(cases).toEqual(generateSmallCases(draft));
  expect(cases.some(([readings]) => readings.length === 0)).toBe(true);
  expect(cases.some(([readings]) => readings.includes(0))).toBe(true);
  for (const [readings] of cases) {
    const best = energyByWindow(readings);
    expect(energyByPower(readings), JSON.stringify(readings)).toBe(best);
    expect(energyByPower([...readings].reverse())).toBe(best);
    expect(energyByPower(readings.map(power => 2 * power))).toBe(2 * best);
  }
});

it("checks the plateau and increasing maximum-size benchmarks", () => {
  const size = 100_000;
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const [plateau, increasing] = benchmarks;
  expect(plateau.args).toEqual([Array(size).fill(1_000_000)]);
  expect(plateau.expected).toBe(size * 1_000_000);
  expect(increasing.args).toEqual([Array.from({ length: size }, (_, index) => index + 1)]);
  // The best window for starting power p is its full suffix, with energy p * (size + 1 - p).
  expect(increasing.expected).toBe(Math.floor((size + 1) / 2) * Math.ceil((size + 1) / 2));
});
