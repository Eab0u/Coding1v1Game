// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-spectrum-airtime.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function byEnumeratingRecordings(channels: number[], target: number) {
  let duration = 0;
  for (let start = 0; start < channels.length; start++) {
    const distinct = new Set<number>();
    for (let end = start; end < channels.length; end++) {
      distinct.add(channels[end]);
      if (distinct.size === target) duration += end - start + 1;
    }
  }
  return duration;
}

function byWindowDurations(channels: number[], target: number) {
  function atMost(limit: number) {
    const counts = new Map<number, number>();
    let left = 0;
    let duration = 0;
    for (const [right, channel] of channels.entries()) {
      counts.set(channel, (counts.get(channel) ?? 0) + 1);
      while (counts.size > limit) {
        const expired = channels[left++];
        const count = counts.get(expired)! - 1;
        if (count === 0) counts.delete(expired);
        else counts.set(expired, count);
      }
      const width = right - left + 1;
      duration += width * (width + 1) / 2;
    }
    return duration;
  }

  return atMost(target) - atMost(target - 1);
}

it("checks examples, repeated channels and unreachable targets", () => {
  const cases = [...draft.examples, ...draft.tests.filter(test => !test.benchmark)];
  for (const { args, expected } of cases) {
    const [channels, target] = args as [number[], number];
    expect(byEnumeratingRecordings(channels, target), JSON.stringify(args)).toBe(expected);
    expect(byWindowDurations(channels, target), JSON.stringify(args)).toBe(expected);
  }
});

it("matches window durations with explicit enumeration on 2,000 seeded logs", () => {
  const cases = generateSmallCases(draft) as [number[], number][];
  expect(cases).toHaveLength(2_000);
  for (const [channels, target] of cases) {
    expect(byWindowDurations(channels, target)).toBe(byEnumeratingRecordings(channels, target));
  }
});

it("checks the two full-size benchmarks against closed-form durations", () => {
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(2);
  const size = 100_000;
  const total = size * (size + 1) * (size + 2) / 6;
  for (const [index, { args, expected }] of benchmarks.entries()) {
    const [channels, target] = args as [number[], number];
    expect(channels).toHaveLength(size);
    expect(target).toBe(index + 1);
    expect(channels.every((channel, position) => channel === (index === 0 ? 100_000 : position % 2))).toBe(true);
    expect(expected).toBe(index === 0 ? total : total - size);
    expect(byWindowDurations(channels, target)).toBe(expected);
  }
});
