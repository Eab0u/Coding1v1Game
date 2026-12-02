import type { Account } from "./auth";

export type Difficulty = "easy" | "medium" | "hard";
export const DIFFICULTIES: readonly Difficulty[] = ["easy", "medium", "hard"];
export const MATCH_DURATION_SECONDS: Record<Difficulty, number> = { easy: 300, medium: 900, hard: 1800 };
export const difficultyFor = (rating: number): Difficulty => rating < 1200 ? "easy" : rating < 1600 ? "medium" : "hard";
export const ratingBand = (waitMs: number) => Math.min(800, 100 + Math.floor(Math.max(0, waitMs) / 10_000) * 50);
export type MatchTicket = { id: string; difficulty: Difficulty };
export type WaitEstimate = { lowSeconds: number; highSeconds: number };
export type QueueEvent =
  | { type: "queued"; waitedSeconds: number; ratingBand: number; waitEstimate?: WaitEstimate }
  | { type: "left" }
  | { type: "matching" }
  | { type: "matched"; match: MatchTicket; opponent: Account }
  | { type: "error"; message: string };
export interface QueuePeer { user: Account; send(event: QueueEvent): void; connected(): boolean }
type Entry = { peer: QueuePeer; joined: number; reserved: boolean };
type QueueWait = { rating: number; elapsed: number };
const WAIT_HISTORY_MS = 30 * 60_000;
const WAIT_HISTORY_LIMIT = 256;

/** One authoritative process owns this queue. All identities/ratings come from Postgres. */
export class MatchmakingQueue {
  private entries = new Map<string, Entry>();
  private recentPairings: { at: number; waits: QueueWait[] }[] = [];
  private running = false;
  constructor(private createMatch: (one: Account, two: Account, difficulty: Difficulty) => Promise<MatchTicket>, private now = Date.now, private capacity = 1000, private createMatchTimeoutMs = 15_000) {}

  join(peer: QueuePeer) {
    const existing = this.entries.get(peer.user.id);
    if (existing) {
      if (existing.peer !== peer) peer.send({ type: "error", message: "Already queued in another connection." });
      else this.status(existing);
      return;
    }
    if (this.entries.size >= this.capacity) {
      peer.send({ type: "error", message: "Queue is full. Try again shortly." });
      return;
    }
    const entry = { peer, joined: this.now(), reserved: false };
    this.entries.set(peer.user.id, entry);
    this.status(entry);
  }

  leave(peer: QueuePeer) {
    const entry = this.entries.get(peer.user.id);
    if (entry?.peer === peer) {
      if (entry.reserved) { peer.send({ type: "matching" }); return; }
      this.entries.delete(peer.user.id);
    }
    peer.send({ type: "left" });
  }

  disconnect(peer: QueuePeer) {
    const entry = this.entries.get(peer.user.id);
    if (entry?.peer === peer && !entry.reserved) this.entries.delete(peer.user.id);
  }

  private estimate(rating: number, now: number): WaitEstimate | undefined {
    const samples: number[] = [];
    for (const { at, waits } of this.recentPairings) {
      if (at > now || now - at >= WAIT_HISTORY_MS) continue;
      const nearby = waits.filter(wait => Math.abs(wait.rating - rating) <= ratingBand(0));
      // Give each pairing equal weight even when both players are in range.
      if (nearby.length) samples.push(nearby.reduce((sum, wait) => sum + wait.elapsed, 0) / nearby.length);
    }
    if (samples.length < 5) return;
    samples.sort((a, b) => a - b);
    const last = samples.length - 1;
    const lowSeconds = Math.floor(samples[Math.floor(last / 4)] / 5000) * 5;
    const highSeconds = Math.ceil(samples[Math.ceil(last * 3 / 4)] / 5000) * 5;
    return { lowSeconds, highSeconds: Math.max(lowSeconds + 5, highSeconds) };
  }

  private status(entry: Entry) {
    if (entry.reserved) { entry.peer.send({ type: "matching" }); return; }
    const now = this.now();
    const waited = Math.max(0, now - entry.joined);
    const waitEstimate = this.estimate(entry.peer.user.rating, now);
    entry.peer.send({ type: "queued", waitedSeconds: Math.floor(waited / 1000), ratingBand: ratingBand(waited), ...(waitEstimate && { waitEstimate }) });
  }

  async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const entries = [...this.entries.values()];
      for (const one of entries) {
        if (this.entries.get(one.peer.user.id) !== one) continue;
        if (!one.peer.connected()) { this.entries.delete(one.peer.user.id); continue; }
        // FIFO priority; both players must accept the rating distance.
        const two = entries.find(candidate => candidate !== one && this.entries.get(candidate.peer.user.id) === candidate && candidate.peer.connected()
          && Math.abs(one.peer.user.rating - candidate.peer.user.rating) <= Math.min(ratingBand(this.now() - one.joined), ratingBand(this.now() - candidate.joined)));
        if (!two) { this.status(one); continue; }
        const pairedAt = this.now();
        one.reserved = two.reserved = true;
        this.status(one); this.status(two);
        try {
          // A stalled createMatch must not block pairing every other queued player; an eventual
          // late success leaves an unnotified pending match, which the lifecycle worker auto-cancels.
          const match = await Promise.race([
            this.createMatch(one.peer.user, two.peer.user, difficultyFor((one.peer.user.rating + two.peer.user.rating) / 2)),
            new Promise<never>((_, reject) => setTimeout(() => reject(new Error("createMatch timed out")), this.createMatchTimeoutMs)),
          ]);
          if (one.peer.connected() && two.peer.connected()) {
            this.recentPairings.push({
              at: this.now(),
              waits: [one, two].map(entry => ({ rating: entry.peer.user.rating, elapsed: Math.max(0, pairedAt - entry.joined) })),
            });
            if (this.recentPairings.length > WAIT_HISTORY_LIMIT) this.recentPairings.shift();
          }
          one.peer.send({ type: "matched", match, opponent: two.peer.user });
          two.peer.send({ type: "matched", match, opponent: one.peer.user });
        } catch {
          for (const entry of [one, two]) entry.peer.send({ type: "error", message: "Matchmaking unavailable. Please join again shortly." });
        } finally {
          this.entries.delete(one.peer.user.id); this.entries.delete(two.peer.user.id);
        }
      }
    } finally { this.running = false; }
  }
}
