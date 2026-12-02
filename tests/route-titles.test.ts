import { expect, it, vi } from "vitest";
import { metadata as account } from "../src/app/account/page";
import { metadata as friends } from "../src/app/friends/page";
import { metadata as leaderboard } from "../src/app/leaderboard/page";
import { metadata as profile } from "../src/app/profile/[username]/page";
import { metadata as arena } from "../src/app/match/[id]/page";
import { metadata as results } from "../src/app/match/[id]/results/page";

vi.mock("../src/lib/auth-server", () => ({ auth: {}, database: vi.fn() }));

it.each([
  ["Account", account],
  ["Friends", friends],
  ["Leaderboard", leaderboard],
  ["Player profile", profile],
  ["Duel arena", arena],
  ["Duel results", results],
])("identifies %s in the browser title", (label, metadata) => {
  expect(metadata.title).toBe(`${label} | CodeDuel`);
});
