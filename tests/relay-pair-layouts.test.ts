// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-pair-layouts.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));
const modulus = 1_000_000_007;

function enumerateLayouts(rewards: number[]) {
  let best = -Infinity;
  let count = 0;
  function visit(index: number, score: number) {
    if (index >= rewards.length) {
      if (score > best) {
        best = score;
        count = 0;
      }
      if (score === best) count++;
      return;
    }
    visit(index + 1, score);
    visit(index + 2, score + rewards[index]);
  }
  visit(0, 0);
  return count % modulus;
}

function countOptimalLayouts(rewards: number[]) {
  let older = { score: 0, count: 1 };
  let best = older;
  for (const reward of rewards) {
    const take = older.score + reward;
    const previous = best;
    if (take > best.score) best = { score: take, count: older.count };
    else if (take === best.score) best = { score: take, count: (best.count + older.count) % modulus };
    older = previous;
  }
  return best.count;
}

it("verifies public examples and ordinary hidden cases by enumerating layouts", () => {
  for (const { args, expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [rewards] = args as [number[]];
    expect(enumerateLayouts(rewards)).toBe(expected);
    expect(countOptimalLayouts(rewards)).toBe(expected);
  }
});

it("compares the linear recurrence against all legal layouts on 2,000 seeded inputs", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2_000);
  for (const [rewards] of cases) {
    expect(countOptimalLayouts(rewards), JSON.stringify(rewards)).toBe(enumerateLayouts(rewards));
  }
});

it("verifies the full-size tie-heavy and large-reward benchmarks", () => {
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const [zeros, positive] = benchmarks;
  expect(zeros.args[0]).toEqual(Array(100_000).fill(0));
  // Every legal layout ties on zeros. The number of layouts is Fibonacci(100002).
  expect(zeros.expected).toBe(879053727);
  expect(positive.args[0]).toEqual(Array(100_000).fill(1_000_000));
  // A maximum layout chooses 50,000 links, with one extra gap placed in 50,001 ways.
  expect(positive.expected).toBe(50_001);
  for (const { args, expected } of benchmarks) {
    expect(countOptimalLayouts(args[0] as number[])).toBe(expected);
  }
});
