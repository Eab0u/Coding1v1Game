// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-ring-sampling.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function enumerateSelections(readings: number[]) {
  let best = 0;
  function visit(index: number, chosen: number[], total: number) {
    if (index === readings.length) {
      best = Math.max(best, total);
      return;
    }
    visit(index + 1, chosen, total);
    if (chosen.every(previous => index - previous >= 3 && readings.length - (index - previous) >= 3)) {
      visit(index + 1, [...chosen, index], total + readings[index]);
    }
  }
  visit(0, [], 0);
  return best;
}

// These helpers check the recurrence and fixture data without executing draft Python.
function solveByFirstTwoStations(readings: number[]) {
  const n = readings.length;
  if (n < 6) return Math.max(0, ...readings);

  function bestLine(start: number, stop: number) {
    let threeBack = 0;
    let twoBack = 0;
    let previous = 0;
    for (let i = start; i < stop; i++) {
      const best = Math.max(previous, readings[i] + threeBack);
      threeBack = twoBack;
      twoBack = previous;
      previous = best;
    }
    return previous;
  }

  return Math.max(
    bestLine(2, n),
    readings[0] + bestLine(3, n - 2),
    readings[1] + bestLine(4, n - 1),
  );
}

it("checks every example and ordinary fixture against exhaustive ring selections", () => {
  expect(draft).toMatchObject({ slug: "relay-ring-sampling", difficulty: "medium" });
  for (const fixture of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [readings] = fixture.args as [number[]];
    expect(enumerateSelections(readings), JSON.stringify(readings)).toBe(fixture.expected);
    expect(solveByFirstTwoStations(readings), JSON.stringify(readings)).toBe(fixture.expected);
  }
});

it("compares the linear recurrence against exhaustive selections on 2,000 seeded inputs", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2_000);
  expect(new Set(cases.map(([readings]) => readings.length)).size).toBe(11);
  for (const [readings] of cases) {
    expect(solveByFirstTwoStations(readings), JSON.stringify(readings)).toBe(enumerateSelections(readings));
  }
});

it("checks the two full-size benchmarks against independent upper bounds that can be attained", () => {
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const [uniform, signed] = benchmarks;
  const n = 100_000;
  expect(uniform.args[0]).toEqual(Array(n).fill(1_000_000));
  // Each selected station needs three slots including its following gap.
  expect(uniform.expected).toBe(Math.floor(n / 3) * 1_000_000);
  expect(signed.args[0]).toEqual(Array.from({ length: n }, (_, i) => i % 4 === 0 ? 9 : -7));
  // Every positive reading can be selected, including across the ring boundary.
  expect(signed.expected).toBe(n / 4 * 9);
  for (const { args, expected } of benchmarks) {
    expect(solveByFirstTwoStations(args[0] as number[])).toBe(expected);
  }
});
