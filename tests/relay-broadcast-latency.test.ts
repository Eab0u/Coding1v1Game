// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generateSmallCases, parseProblemDraft } from "../src/lib/problem-pipeline";

const raw = await readFile(new URL("../problems/drafts/relay-broadcast-latency.json", import.meta.url), "utf8");
const draft = parseProblemDraft(JSON.parse(raw));

function simulateTicks(codes: number[]) {
  const reached = new Set([0]);
  let total = 0;
  for (let tick = 1; reached.size < codes.length; tick++) {
    const next = new Set(reached);
    for (const station of reached) {
      if (station + 1 < codes.length) next.add(station + 1);
      for (const [listener, code] of codes.entries()) {
        if (Math.floor(code / 8) === codes[station] % 8) next.add(listener);
      }
    }
    total += tick * (next.size - reached.size);
    for (const station of next) reached.add(station);
  }
  return total;
}

function sumArrivalTicks(codes: number[]) {
  const listeners = new Map<number, number[]>();
  codes.forEach((code, station) => {
    const receive = Math.floor(code / 8);
    const group = listeners.get(receive) ?? [];
    group.push(station);
    listeners.set(receive, group);
  });

  const arrival = Array<number>(codes.length).fill(-1);
  arrival[0] = 0;
  const queue = [0];
  for (let index = 0; index < queue.length; index++) {
    const station = queue[index];
    const channel = codes[station] % 8;
    const destinations = listeners.get(channel) ?? [];
    listeners.delete(channel);
    if (station + 1 < codes.length) destinations.push(station + 1);
    for (const destination of destinations) {
      if (arrival[destination] !== -1) continue;
      arrival[destination] = arrival[station] + 1;
      queue.push(destination);
    }
  }
  return arrival.reduce((total, tick) => total + tick, 0);
}

it("checks small fixtures against tick-by-tick delivery and grouped BFS", () => {
  for (const { args, expected } of [...draft.examples, ...draft.tests.filter(test => !test.benchmark)]) {
    const [codes] = args as [number[]];
    expect(simulateTicks(codes), JSON.stringify(codes)).toBe(expected);
    expect(sumArrivalTicks(codes), JSON.stringify(codes)).toBe(expected);
  }
});

it("compares grouped BFS with tick-by-tick delivery on 2,000 seeded inputs", () => {
  const cases = generateSmallCases(draft) as [number[]][];
  expect(cases).toHaveLength(2_000);
  for (const [codes] of cases) {
    expect(sumArrivalTicks(codes), JSON.stringify(codes)).toBe(simulateTicks(codes));
  }
});

it("verifies full-size broadcasts and a cable-only total beyond 32 bits", () => {
  const size = 100_000;
  const benchmarks = draft.tests.filter(test => test.benchmark);
  expect(benchmarks).toHaveLength(3);
  const [oneChannel, twoChannels, cableOnly] = benchmarks;
  expect(oneChannel.args).toEqual([Array(size).fill(0)]);
  expect(oneChannel.expected).toBe(size - 1);
  expect(twoChannels.args).toEqual([Array.from({ length: size }, (_, index) => index % 2 ? 8 : 1)]);
  // Odd stations receive at tick 1 and positive even stations receive at tick 2.
  expect(twoChannels.expected).toBe(size / 2 + 2 * (size / 2 - 1));
  expect(cableOnly.args).toEqual([[0, ...Array(size - 1).fill(8)]]);
  // Every transmitter uses channel 0, so stations 1 onward can arrive only by cable.
  expect(cableOnly.expected).toBe(size * (size - 1) / 2);
  for (const { args, expected } of benchmarks) {
    expect(sumArrivalTicks(...args as [number[]])).toBe(expected);
  }
});
