// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-noise-threshold.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function enumerateCaptures(readings: number[], limit: number) {
  let total = 0;
  for (let start = 0; start < readings.length; start++) {
    let noise = 0;
    for (let end = start; end < readings.length; end++) {
      noise ^= readings[end];
      if (noise < limit) total++;
    }
  }
  return total;
}

type TrieNode = { count: number; children: [TrieNode?, TrieNode?] };

function countWithPrefixTrie(readings: number[], limit: number) {
  if (limit === 1024) return readings.length * (readings.length + 1) / 2;
  const root: TrieNode = { count: 0, children: [] };

  function insert(value: number) {
    let node = root;
    for (let bit = 9; bit >= 0; bit--) {
      const branch = (value >> bit) & 1;
      node = node.children[branch] ??= { count: 0, children: [] };
      node.count++;
    }
  }

  let prefix = 0;
  let total = 0;
  insert(0);
  for (const reading of readings) {
    prefix ^= reading;
    let node: TrieNode | undefined = root;
    for (let bit = 9; bit >= 0 && node; bit--) {
      const branch = (prefix >> bit) & 1;
      if ((limit >> bit) & 1) {
        total += node.children[branch]?.count ?? 0;
        node = node.children[branch ^ 1];
      } else {
        node = node.children[branch];
      }
    }
    insert(prefix);
  }
  return total;
}

it("verifies examples and edge cases, including strict equality at the limit", () => {
  for (const { args, expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [readings, limit] = args as [number[], number];
    expect(enumerateCaptures(readings, limit), JSON.stringify(args)).toBe(expected);
    expect(countWithPrefixTrie(readings, limit), JSON.stringify(args)).toBe(expected);
  }
});

it("compares the prefix trie with exhaustive enumeration on 2,000 seeded cases", () => {
  const cases = generateSmallCases(draft) as [number[], number][];
  expect(cases).toHaveLength(2_000);
  for (const [readings, limit] of cases) {
    expect(countWithPrefixTrie(readings, limit), JSON.stringify([readings, limit])).toBe(
      enumerateCaptures(readings, limit),
    );
  }
});

it("verifies both full-size benchmarks using pair counts", () => {
  const size = 100_000;
  const pairs = (count: number) => count * (count - 1) / 2;
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const [zeros, cycling] = benchmarks;
  expect(zeros.args).toEqual([Array(size).fill(0), 1]);
  expect(zeros.expected).toBe(pairs(size + 1));
  expect(cycling.args).toEqual([
    Array.from({ length: size }, (_, index) => (index % 1024) ^ ((index + 1) % 1024)),
    512,
  ]);

  // Prefix masks cycle through 0-1023. A pair qualifies iff its high bits match.
  const fullCycles = Math.floor((size + 1) / 1024);
  const remainder = (size + 1) % 1024;
  const low = fullCycles * 512 + Math.min(remainder, 512);
  const high = size + 1 - low;
  expect(cycling.expected).toBe(pairs(low) + pairs(high));

  for (const { args, expected } of benchmarks) {
    expect(countWithPrefixTrie(...args as [number[], number])).toBe(expected);
  }
});
