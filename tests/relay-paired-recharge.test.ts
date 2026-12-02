// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-paired-recharge.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function enumerateBlocks(changes: number[], target: number) {
  let best = Infinity;
  for (let start = 0; start < changes.length; start++) {
    let sum = 0;
    for (let end = start; end < changes.length; end++) {
      sum += changes[end];
      const length = end - start + 1;
      if (length % 2 === 0 && sum >= target) best = Math.min(best, length);
    }
  }
  return Number.isFinite(best) ? best : 0;
}

function scanPrefixes(changes: number[], target: number) {
  const queues = [{ entries: [{ index: 0, sum: 0 }], head: 0 }, { entries: [], head: 0 }];
  let sum = 0;
  let best = Infinity;
  for (let index = 1; index <= changes.length; index++) {
    sum += changes[index - 1];
    const queue = queues[index % 2];
    const { entries } = queue;
    while (queue.head < entries.length && sum - entries[queue.head].sum >= target) {
      best = Math.min(best, index - entries[queue.head].index);
      queue.head++;
    }
    while (queue.head < entries.length && entries[entries.length - 1].sum >= sum) entries.pop();
    entries.push({ index, sum });
  }
  return Number.isFinite(best) ? best : 0;
}

it("checks exact targets, both start parities and blocks that cannot fill an even cycle", () => {
  expect(draft).toMatchObject({ slug: "relay-paired-recharge", difficulty: "hard" });
  for (const fixture of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [changes, target] = fixture.args as [number[], number];
    expect(enumerateBlocks(changes, target)).toBe(fixture.expected);
    expect(scanPrefixes(changes, target)).toBe(fixture.expected);
  }
});

it("matches exhaustive block enumeration on 2,000 seeded inputs", () => {
  const cases = generateSmallCases(draft) as [number[], number][];
  expect(cases).toHaveLength(2_000);
  expect(new Set(cases.map(args => JSON.stringify(args))).size).toBeGreaterThan(1_900);
  for (const [changes, target] of cases) {
    expect(scanPrefixes(changes, target)).toBe(enumerateBlocks(changes, target));
  }
});

it("checks a full-length 10-billion target and a full-size alternating series", () => {
  const size = 100_000;
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks.map(test => test.args)).toEqual([
    [Array(size).fill(100_000), size * 100_000],
    [Array.from({ length: size }, (_, index) => index % 2 === 0 ? 5 : -5), 1],
  ]);
  // Every proper block falls short in the first case. Every even block cancels in the second.
  expect(benchmarks.map(test => test.expected)).toEqual([size, 0]);
  for (const benchmark of benchmarks) {
    const [changes, target] = benchmark.args as [number[], number];
    expect(scanPrefixes(changes, target)).toBe(benchmark.expected);
  }
});
