// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-network-split.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function splitBySubtreeSize(offsets: number[]) {
  const size = offsets.length + 1;
  const counts = Array<number>(size).fill(1);
  let best = 0;
  for (let station = size - 1; station > 0; station--) {
    const parent = station - 1 - offsets[station - 1] % station;
    best = Math.max(best, Math.min(counts[station], size - counts[station]));
    counts[parent] += counts[station];
  }
  return best;
}

function splitByRemovingEdges(offsets: number[]) {
  const edges = offsets.map((offset, index) => [index + 1, index - offset % (index + 1)]);
  const size = offsets.length + 1;
  let best = 0;
  for (let cut = 0; cut < edges.length; cut++) {
    const neighbors = Array.from({ length: size }, () => [] as number[]);
    for (const [index, [a, b]] of edges.entries()) {
      if (index === cut) continue;
      neighbors[a].push(b);
      neighbors[b].push(a);
    }
    const seen = new Set([0]);
    const pending = [0];
    for (const station of pending) {
      for (const neighbor of neighbors[station]) {
        if (seen.has(neighbor)) continue;
        seen.add(neighbor);
        pending.push(neighbor);
      }
    }
    best = Math.max(best, Math.min(seen.size, size - seen.size));
  }
  return best;
}

it("checks chains, stars, mixed branches and wrapped offsets", () => {
  for (const { args, expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [offsets] = args as [number[]];
    expect(splitByRemovingEdges(offsets)).toBe(expected);
    expect(splitBySubtreeSize(offsets)).toBe(expected);
  }
});

it("agrees with explicit edge removal on 2,000 seeded networks", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2_000);
  for (const [offsets] of cases) {
    expect(splitBySubtreeSize(offsets), JSON.stringify(offsets)).toBe(splitByRemovingEdges(offsets));
  }
});

it("checks the topology and optimal cut of each 100,000-station benchmark", () => {
  const size = 100_000;
  const benchmarks = draft.tests.filter(test => test.benchmark);
  const hubs = [size - 1, 24_999, size / 2];
  expect(benchmarks).toHaveLength(hubs.length);
  for (const [index, { args, expected }] of benchmarks.entries()) {
    const [offsets] = args as [number[]];
    const hub = hubs[index];
    expect(offsets).toEqual(Array.from({ length: size - 1 }, (_, i) => Math.max(0, i - hub)));
    // On the trunk the root side grows to hub stations, while every leaf cut isolates one.
    expect(expected).toBe(Math.min(hub, size / 2));
    expect(splitBySubtreeSize(offsets)).toBe(expected);
  }
});
