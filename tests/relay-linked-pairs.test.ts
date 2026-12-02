// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-linked-pairs.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function byTransitiveClosure(offsets: number[]) {
  const reachable = offsets.map(() => offsets.map(() => false));
  for (const [relay, offset] of offsets.entries()) {
    const other = relay + offset;
    if (other >= 0 && other < offsets.length) {
      reachable[relay][other] = true;
      reachable[other][relay] = true;
    }
  }
  for (let via = 0; via < offsets.length; via++) {
    for (let from = 0; from < offsets.length; from++) {
      for (let to = 0; to < offsets.length; to++) {
        reachable[from][to] ||= reachable[from][via] && reachable[via][to];
      }
    }
  }
  return reachable.reduce((pairs, row, relay) => pairs + row.slice(relay + 1).filter(Boolean).length, 0);
}

function byComponentMerges(offsets: number[]) {
  const parents = offsets.map((_, relay) => relay);
  const sizes = offsets.map(() => 1);

  function root(relay: number) {
    while (parents[relay] !== relay) {
      parents[relay] = parents[parents[relay]];
      relay = parents[relay];
    }
    return relay;
  }

  let pairs = 0;
  for (const [relay, offset] of offsets.entries()) {
    const other = relay + offset;
    if (other < 0 || other >= offsets.length) continue;
    const left = root(relay);
    const right = root(other);
    if (left === right) continue;
    pairs += sizes[left] * sizes[right];
    parents[right] = left;
    sizes[left] += sizes[right];
  }
  return pairs;
}

it("checks pairs for cycles, duplicate proposals, reverse links and isolated relays", () => {
  const cases = [...draft.examples, ...draft.tests.filter(test => !test.benchmark)];
  for (const { args, expected } of cases) {
    const [offsets] = args as [number[]];
    expect(byTransitiveClosure(offsets), JSON.stringify(offsets)).toBe(expected);
    expect(byComponentMerges(offsets), JSON.stringify(offsets)).toBe(expected);
  }
});

it("matches independent reachability and component counts on 2,000 seeded networks", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2_000);
  for (const [offsets] of cases) {
    expect(byComponentMerges(offsets), JSON.stringify(offsets)).toBe(byTransitiveClosure(offsets));
  }
});

it("checks two full-size path fixtures and pair counts beyond signed 32-bit range", () => {
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  for (const [index, offset] of [1, -2].entries()) {
    const { args, expected } = benchmarks[index];
    const [offsets] = args as [number[]];
    const groups = Math.abs(offset);
    const size = 100_000 / groups;
    expect(offsets).toHaveLength(100_000);
    expect(offsets.every(value => value === offset)).toBe(true);
    expect(expected).toBe(groups * size * (size - 1) / 2);
    expect(expected).toBeGreaterThan(2 ** 31 - 1);
    expect(byComponentMerges(offsets)).toBe(expected);
  }
});
