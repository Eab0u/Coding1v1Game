// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-shared-channels.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function byPairEnumeration(masks: number[]) {
  let best = 0;
  for (let left = 0; left < masks.length - 1; left++) {
    for (let right = left + 1; right < masks.length; right++) {
      best = Math.max(best, masks[left] & masks[right]);
    }
  }
  return best;
}

function byFeasibleBits(masks: number[]) {
  let best = 0;
  for (let bit = 19; bit >= 0; bit--) {
    const candidate = best | (1 << bit);
    let matches = 0;
    for (const mask of masks) {
      if ((mask & candidate) !== candidate) continue;
      matches++;
      if (matches === 2) {
        best = candidate;
        break;
      }
    }
  }
  return best;
}

it("checks duplicate masks, disjoint channels, and a high bit held by only one relay", () => {
  for (const { args, expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const masks = args[0] as number[];
    expect(byPairEnumeration(masks), JSON.stringify(args)).toBe(expected);
    expect(byFeasibleBits(masks), JSON.stringify(args)).toBe(expected);
  }
});

it("matches pair enumeration on 2,000 seeded inputs", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2_000);
  for (const [masks] of cases) {
    expect(byFeasibleBits(masks), JSON.stringify(masks)).toBe(byPairEnumeration(masks));
  }
});

it("checks independent answers for both 100,000-relay benchmarks", () => {
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const [rarePair, singleChannels] = benchmarks;
  const size = 100_000;

  // Only the first and last masks share bit 19.
  expect(rarePair.args).toEqual([[0xfffff, ...Array(size - 2).fill(0x3ffff), 0xbffff]]);
  expect(rarePair.expected).toBe(0xfffff & 0xbffff);

  // No pair can share more than one bit, and bit 19 occurs repeatedly.
  expect(singleChannels.args).toEqual([Array.from({ length: size }, (_, index) => 1 << (index % 20))]);
  expect(singleChannels.expected).toBe(1 << 19);

  for (const { args, expected } of benchmarks) {
    expect(byFeasibleBits(args[0] as number[])).toBe(expected);
  }
});
