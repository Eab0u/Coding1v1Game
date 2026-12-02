// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

type Input = [number[], number, number, number];

const raw = await readFile(new URL("../problems/drafts/relay-sync-windows.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function enumerateWindows(corrections: number[], minLength: number, maxLength: number, period: number) {
  let count = 0;
  for (let length = minLength; length <= maxLength; length++) {
    for (let start = 0; start + length <= corrections.length; start++) {
      const sum = corrections.slice(start, start + length).reduce((total, value) => total + value, 0);
      if (sum % period === 0) count++;
    }
  }
  return count;
}

function countByResidue(corrections: number[], minLength: number, maxLength: number, period: number) {
  const residues = [0];
  for (const correction of corrections) {
    const residue = (residues.at(-1)! + correction) % period;
    residues.push(residue < 0 ? residue + period : residue);
  }

  const counts = new Map<number, number>();
  let total = 0;
  for (let end = minLength; end < residues.length; end++) {
    const entering = residues[end - minLength];
    counts.set(entering, (counts.get(entering) ?? 0) + 1);
    const expired = end - maxLength - 1;
    if (expired >= 0) {
      const leaving = residues[expired];
      const remaining = counts.get(leaving)! - 1;
      if (remaining === 0) counts.delete(leaving);
      else counts.set(leaving, remaining);
    }
    total += counts.get(residues[end]) ?? 0;
  }
  return total;
}

it("checks examples and hidden fixtures for inclusive bounds, signed sums and repeated residues", () => {
  expect(draft).toMatchObject({ slug: "relay-sync-windows", difficulty: "medium" });
  for (const fixture of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const args = fixture.args as Input;
    expect(enumerateWindows(...args)).toBe(fixture.expected);
    expect(countByResidue(...args)).toBe(fixture.expected);
  }
});

it("compares the residue window with direct enumeration on 2,000 seeded inputs", () => {
  const cases = generateSmallCases(draft) as Input[];
  expect(cases).toHaveLength(2_000);
  expect(new Set(cases.map(args => JSON.stringify(args))).size).toBe(2_000);
  for (const [corrections, minLength, maxLength, period] of cases) {
    expect(minLength).toBeLessThanOrEqual(maxLength);
    expect(maxLength).toBeLessThanOrEqual(corrections.length);
    expect(countByResidue(corrections, minLength, maxLength, period))
      .toBe(enumerateWindows(corrections, minLength, maxLength, period));
  }
});

it("checks both full-size benchmark answers by counting how many starts each eligible length has", () => {
  const benchmarks = draft.tests.filter(test => test.benchmark);
  const size = 100_000;
  expect(benchmarks.map(test => test.args)).toEqual([
    [Array(size).fill(0), 1, size, 1_000_000],
    [Array.from({ length: size }, (_, index) => index % 2 === 0 ? 1 : -1), 50_000, size, 999_983],
  ]);
  // Every length works for zeros. On the alternating input, only even lengths work.
  const evenLengths = (size - 50_000) / 2 + 1;
  expect(benchmarks.map(test => test.expected)).toEqual([
    size * (size + 1) / 2,
    evenLengths ** 2,
  ]);
  for (const benchmark of benchmarks) {
    expect(countByResidue(...benchmark.args as Input)).toBe(benchmark.expected);
  }
});
