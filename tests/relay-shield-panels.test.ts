// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-shield-panels.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function enumeratePanels(widths: number[], heights: number[]) {
  let best = 0;
  for (let start = 0; start < widths.length; start++) {
    let width = 0;
    let height = Infinity;
    for (let end = start; end < widths.length; end++) {
      width += widths[end];
      height = Math.min(height, heights[end]);
      best = Math.max(best, width * height);
    }
  }
  return best;
}

// Model the stack in TypeScript so fixture checks require no local Python.
function largestPanel(widths: number[], heights: number[]) {
  const stack: { start: number; height: number }[] = [];
  let offset = 0;
  let best = 0;
  for (let index = 0; index <= heights.length; index++) {
    const height = heights[index] ?? -1;
    let start = offset;
    while (stack.length && stack.at(-1)!.height > height) {
      const previous = stack.pop()!;
      start = previous.start;
      best = Math.max(best, (offset - start) * previous.height);
    }
    if (index === heights.length) break;
    if (stack.at(-1)?.height !== height) stack.push({ start, height });
    offset += widths[index];
  }
  return best;
}

it("checks published-facing examples and hidden edge fixtures through the draft parser", () => {
  expect(draft).toMatchObject({ slug: "relay-shield-panels", difficulty: "hard" });
  for (const fixture of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [widths, heights] = fixture.args as [number[], number[]];
    expect(widths).toHaveLength(heights.length);
    expect(enumeratePanels(widths, heights)).toBe(fixture.expected);
    expect(largestPanel(widths, heights)).toBe(fixture.expected);
  }
});

it("checks the stack against direct enumeration on 2,000 seeded walls", () => {
  const cases = generateSmallCases(draft) as [number[], number[]][];
  expect(cases).toHaveLength(2_000);
  expect(new Set(cases.map(args => JSON.stringify(args))).size).toBe(2_000);
  for (const [widths, heights] of cases) {
    expect(widths).toHaveLength(heights.length);
    const expected = enumeratePanels(widths, heights);
    expect(largestPanel(widths, heights)).toBe(expected);
    expect(largestPanel([...widths].reverse(), [...heights].reverse())).toBe(expected);
  }
});

it("verifies full-size plateau and rising benchmarks against closed-form answers", () => {
  const benchmarks = draft.tests.filter(test => test.benchmark);
  const size = 100_000;
  expect(benchmarks.map(test => test.args)).toEqual([
    [Array(size).fill(10_000), Array(size).fill(1_000_000)],
    [Array(size).fill(1), Array.from({ length: size }, (_, index) => index + 1)],
  ]);
  // On the rising wall, height h permits the suffix of length n - h + 1.
  const middle = size / 2;
  expect(benchmarks.map(test => test.expected)).toEqual([
    size * 10_000 * 1_000_000,
    middle * (middle + 1),
  ]);
  for (const benchmark of benchmarks) {
    const [widths, heights] = benchmark.args as [number[], number[]];
    expect(largestPanel(widths, heights)).toBe(benchmark.expected);
  }
});
