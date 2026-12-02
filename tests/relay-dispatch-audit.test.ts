// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-dispatch-audit.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function byEnumeratingHops(reach: number[]) {
  const distances = Array<number>(reach.length).fill(Infinity);
  distances[0] = 0;
  for (let station = 0; station < reach.length; station++) {
    const lastDestination = Math.min(reach.length - 1, station + reach[station]);
    for (let destination = station + 1; destination <= lastDestination; destination++) {
      distances[destination] = Math.min(distances[destination], distances[station] + 1);
    }
  }
  return distances.filter(Number.isFinite).reduce((total, hops) => total + hops, 0);
}

function byLayers(reach: number[]) {
  let layerEnd = 0;
  let furthest = 0;
  let hops = 0;
  let total = 0;
  for (const [station, limit] of reach.entries()) {
    furthest = Math.max(furthest, Math.min(reach.length - 1, station + limit));
    if (station !== layerEnd) continue;
    if (furthest === layerEnd) break;
    hops++;
    total += hops * (furthest - layerEnd);
    layerEnd = furthest;
  }
  return total;
}

it("checks shortest routes, clipped jumps, and unreachable transmitters", () => {
  for (const { args, expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [reach] = args as [number[]];
    expect(byEnumeratingHops(reach), JSON.stringify(args)).toBe(expected);
    expect(byLayers(reach), JSON.stringify(args)).toBe(expected);
  }
});

it("matches explicit hop enumeration on 2,000 seeded networks", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2_000);
  for (const [reach] of cases) {
    expect(byLayers(reach), JSON.stringify(reach)).toBe(byEnumeratingHops(reach));
  }
});

it("checks full-size chains, direct routes, and a blocked suffix", () => {
  const size = 100_000;
  const reachable = size / 2;
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks.map(({ args }) => args)).toEqual([
    [Array(size).fill(1)],
    [Array(size).fill(size)],
    [[...Array(reachable).fill(1), 0, ...Array(size - reachable - 1).fill(size)]],
  ]);
  expect(benchmarks.map(({ expected }) => expected)).toEqual([
    size * (size - 1) / 2,
    size - 1,
    reachable * (reachable + 1) / 2,
  ]);
  for (const { args, expected } of benchmarks) {
    expect(byLayers(args[0] as number[])).toBe(expected);
  }
});
