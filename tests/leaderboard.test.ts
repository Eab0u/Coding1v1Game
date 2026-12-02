// @vitest-environment node
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import type { Pool } from "pg";
import { expect, it } from "vitest";
import { loadLeaderboard } from "../src/lib/leaderboard";

it("ranks public ratings with shared ranks, stable ties and a top-100 bound", async () => {
  const db = new PGlite();
  try {
    await db.exec(await readFile(new URL("../db/migrations/001_initial.sql", import.meta.url), "utf8"));
    expect(await loadLeaderboard(db as unknown as Pool, "global")).toEqual([]);
    await db.exec(`INSERT INTO users (username,rating,password_hash) VALUES ('Zed',1000.4,'SECRET'),('Ada',1000.4,'SECRET'),('Bob',1000.3,'SECRET');
      INSERT INTO users (username) SELECT 'player_' || n FROM generate_series(1,105) AS n;`);
    const rows = await loadLeaderboard(db as unknown as Pool, "global");
    expect(rows).toHaveLength(100);
    expect(rows.slice(0,3)).toEqual([
      { username: "Ada", rating: 1000.4, score: 1000.4, rank: 1 },
      { username: "Zed", rating: 1000.4, score: 1000.4, rank: 1 },
      { username: "Bob", rating: 1000.3, score: 1000.3, rank: 3 },
    ]);
    expect(JSON.stringify(rows)).not.toContain("SECRET");
    const snapshot = new Date("2026-11-08T23:59:59.999Z");
    expect(await loadLeaderboard(db as unknown as Pool, "weekly", undefined, snapshot)).toEqual([]);
    await db.exec(`INSERT INTO problems (slug,title,statement,function_signature,difficulty,constraints,reference_solution,brute_force_solution,test_generator,hidden_tests,cpu_limit_ms,memory_limit_kb)
      VALUES ('test','Test','test','def solve():','easy','test','secret','secret','secret','[]',1000,65536);`);
    // Boundary at Monday UTC is inclusive; prior week, future and cancelled matches do not count.
    for (const [time, status, gain] of [
      ["2026-11-02T00:00:00Z", "completed", 10],
      [snapshot.toISOString(), "completed", -3],
      ["2026-11-01T23:59:59.999999Z", "completed", 900],
      ["2026-11-09T00:00:00Z", "completed", 900],
      [snapshot.toISOString(), "cancelled", 900],
    ] as const) {
      const match = await db.query<{id:string}>(`INSERT INTO matches (problem_id,player_one_id,player_two_id,status,completed_at)
        SELECT p.id,a.id,b.id,$1,$2 FROM problems p,users a,users b WHERE a.username='Ada' AND b.username='Bob' RETURNING id`, [status,time]);
      await db.query(`INSERT INTO rating_history (user_id,match_id,rating_before,rating_after)
        SELECT id,$1,800,800+$2 FROM users WHERE username='Ada'`, [match.rows[0].id,gain]);
    }
    await db.exec(`INSERT INTO rating_history (user_id,match_id,rating_before,rating_after)
      SELECT u.id,m.id,800,950 FROM users u, matches m WHERE u.username='Zed' AND m.status='completed'`);
    expect(await loadLeaderboard(db as unknown as Pool, "weekly", undefined, snapshot)).toEqual([{username:"Ada",rating:1000.4,score:7,rank:1}]);
    await db.exec(await readFile(new URL("../db/migrations/003_friends.sql", import.meta.url), "utf8"));
    const bob = (await db.query<{id:string}>("SELECT id FROM users WHERE username='Bob'")).rows[0].id;
    expect(await loadLeaderboard(db as unknown as Pool, "weekly", bob, snapshot)).toEqual([]);
    await db.exec(`INSERT INTO friendships (requester_id,recipient_id,status) SELECT a.id,b.id,'accepted' FROM users a,users b WHERE a.username='Ada' AND b.username='Bob'`);
    expect(await loadLeaderboard(db as unknown as Pool, "weekly", bob, snapshot)).toEqual([{username:"Ada",rating:1000.4,score:7,rank:1}]);
    expect(await loadLeaderboard(db as unknown as Pool, "weekly", bob, new Date("2026-11-09T00:00:00Z"))).toEqual([
      {username:"Ada",rating:1000.4,score:900,rank:1},
    ]);
  } finally { await db.close(); }
}, 30000);
