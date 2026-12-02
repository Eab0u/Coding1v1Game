// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-channel-return.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

// Exercise the fixture data without running draft Python on the host.
function enumerateSpans(channels: number[], gains: number[]) {
  let best: number | null = null;
  for (let start = 0; start < channels.length; start++) {
    for (let end = start + 1; end < channels.length; end++) {
      if (channels[start] !== channels[end]) continue;
      const sum = gains.slice(start, end + 1).reduce((total, gain) => total + gain, 0);
      best = best === null ? sum : Math.max(best, sum);
    }
  }
  return best;
}

function strongestSpan(channels: number[], gains: number[]) {
  const lowestStartSum = new Map<number, number>();
  let prefix = 0;
  let best: number | null = null;
  for (const [index, channel] of channels.entries()) {
    const previous = lowestStartSum.get(channel);
    const endSum = prefix + gains[index];
    if (previous !== undefined) {
      const candidate = endSum - previous;
      best = best === null ? candidate : Math.max(best, candidate);
    }
    lowestStartSum.set(channel, Math.min(previous ?? prefix, prefix));
    prefix = endSum;
  }
  return best;
}

it("checks authored examples and hidden edge cases through the publication parser", () => {
  expect(draft).toMatchObject({ slug: "relay-channel-return", difficulty: "medium", functionName: "strongest_channel_span" });
  expect(Buffer.byteLength(raw)).toBeLessThan(4_000_000);
  expect(draft.referenceSolution).not.toBe(draft.bruteForceSolution);
  const fixtures = [...draft.examples, ...draft.tests.filter(test => !test.benchmark)];
  expect(fixtures.map(fixture => fixture.expected)).toEqual(expect.arrayContaining([null, 0, -6, 9]));
  for (const fixture of fixtures) {
    const [channels, gains] = fixture.args as [number[], number[]];
    expect(channels).toHaveLength(gains.length);
    expect(enumerateSpans(channels, gains)).toBe(fixture.expected);
    expect(strongestSpan(channels, gains)).toBe(fixture.expected);
  }
});

it("compares prefix minima with direct enumeration on 2,000 deterministic paired inputs", () => {
  const cases = generateSmallCases(draft) as [number[], number[]][];
  expect(cases).toHaveLength(2000);
  expect(cases).toEqual(generateSmallCases(draft));
  expect(new Set(cases.map(args => JSON.stringify(args))).size).toBe(2000);
  for (const [channels, gains] of cases) {
    expect(channels).toHaveLength(16);
    expect(gains).toHaveLength(16);
    expect(channels.every(channel => Number.isInteger(channel) && Math.abs(channel) <= 8)).toBe(true);
    expect(gains.every(gain => Number.isInteger(gain) && Math.abs(gain) <= 20)).toBe(true);
    expect(strongestSpan(channels, gains)).toBe(enumerateSpans(channels, gains));
  }
});

it("certifies full-size positive, no-match and negative benchmarks", () => {
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks.map(test => test.expected)).toEqual([100_000_000_000, null, -2_000_000]);
  const size = 100_000;
  expect(benchmarks.map(test => test.args)).toEqual([
    [Array(size).fill(0), Array(size).fill(1_000_000)],
    [Array.from({ length: size }, (_, index) => index), Array(size).fill(1)],
    [Array(size).fill(-3), Array(size).fill(-1_000_000)],
  ]);
  for (const test of benchmarks) {
    const [channels, gains] = test.args as [number[], number[]];
    expect(strongestSpan(channels, gains)).toBe(test.expected);
    expect(channels.length * (channels.length - 1) / 2).toBe(4_999_950_000);
  }
});
