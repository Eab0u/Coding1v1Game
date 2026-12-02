import Link from "next/link";
import { cookies } from "next/headers";
import { SESSION_COOKIE } from "../../lib/auth";
import { RATING_TIERS, ratingTier } from "../../lib/profile";
import { Badge, Card } from "../../components/ui";
import { auth, database } from "../../lib/auth-server";
import { loadLeaderboard, type LeaderboardEntry } from "../../lib/leaderboard";

export const metadata = { title: "Leaderboard | CodeDuel" };

export const dynamic = "force-dynamic";

function WeeklyWindow({ snapshot }: { snapshot: Date }) {
  const start = new Date(snapshot);
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 7);
  const label = (date: Date) => date.toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
  return <p className="weekly-window"><strong>Current UTC week</strong><span>From <time dateTime={start.toISOString()}>{label(start)}</time> at 00:00 UTC until <time dateTime={end.toISOString()}>{label(end)}</time> at 00:00 UTC (exclusive). Refresh after the boundary to see the new week.</span></p>;
}

function WeeklyChange({ score }: { score: number }) {
  const rounded = Math.round(score) || 0;
  const direction = rounded > 0 ? "gain" : rounded < 0 ? "loss" : "unchanged";
  return <td role="cell" className={`standings-change standings-change--${direction}`}>
    <span className="standings-mobile-label" aria-hidden="true">Weekly gain</span>
    <span>{rounded > 0 ? "+" : ""}{rounded} MMR</span>
    <small>{rounded > 0 ? "Rounded gain" : rounded < 0 ? "Rounded loss" : "No rounded change"}</small>
  </td>;
}

export default async function Leaderboard({ searchParams }: { searchParams: Promise<{ period?: string; scope?: string }> }) {
  const scope = (await searchParams).scope === "friends";
  let needsLogin = false;
  const period = (await searchParams).period === "weekly" ? "weekly" : "global";
  const snapshot = period === "weekly" ? new Date() : undefined;
  const retryHref = `/leaderboard?period=${period}${scope ? "&scope=friends" : ""}`;
  let entries: LeaderboardEntry[] = [];
  let unavailable = false;
  let viewer: Awaited<ReturnType<typeof auth.current>> = null;
  try {
    const session = (await cookies()).get(SESSION_COOKIE)?.value;
    if (scope || session) viewer = await auth.current(session).catch(error => {
      if (scope) throw error;
      return null;
    });
    if (scope && !viewer) needsLogin = true;
    else entries = await loadLeaderboard(database(), period, scope ? viewer?.id : undefined, snapshot);
  } catch { unavailable = true; }
  const ownEntry = viewer && entries.find(entry => entry.username === viewer.username);
  return <div className="shell">
    <a className="skip-link" href="#main">Skip to content</a>
    <header className="site-header"><Link className="brand" href="/">CodeDuel<span className="accent">.</span></Link><a href="/account">Your account</a></header>
    <main id="main" tabIndex={-1} className="ladder">
      <h1>The ladder.</h1>
      <div className="ladder-filter-bar">
        <nav className="ladder-filters" aria-label="Leaderboard period">
          <span aria-hidden="true">Period</span>
          <a href={scope ? "/leaderboard?scope=friends" : "/leaderboard"} aria-current={period === "global" ? "page" : undefined}>Global rating</a>
          <a href={scope ? "/leaderboard?period=weekly&scope=friends" : "/leaderboard?period=weekly"} aria-current={period === "weekly" ? "page" : undefined}>Weekly climb</a>
        </nav>
        <nav className="ladder-filters" aria-label="Leaderboard players">
          <span aria-hidden="true">Players</span>
          <Link href={`/leaderboard?period=${period}`} aria-current={!scope ? "page" : undefined}>Everyone</Link>
          <Link href={`/leaderboard?period=${period}&scope=friends`} aria-current={scope ? "page" : undefined}>Friends</Link>
        </nav>
      </div>
      <Card className="ladder-card">
        {needsLogin ? <section className="ladder-empty" aria-labelledby="friends-login-title">
          <p className="eyebrow">YOUR CIRCLE</p><h2 id="friends-login-title">Climb with familiar rivals.</h2>
          <p>Sign in to compare your rating with accepted friends. Pending invitations stay out of the standings.</p>
          <div className="ladder-empty-actions"><Link className="button button--primary" href="/account">Sign in to see friends standings</Link><Link className="button button--secondary" href={`/leaderboard?period=${period}`}>See everyone</Link></div>
        </section> : unavailable ? <div className="ladder-recovery">
          <div role="alert"><h2>Standings unavailable</h2><p>We couldn’t load this ladder. Try again to refresh your selected standings.</p></div>
          <a className="button button--primary" href={retryHref}>Retry standings</a>
          <Link className="button button--secondary" href="/">Back to arena</Link>
        </div> : entries.length ?
          <><section className="standings-summary" aria-labelledby="standings-summary-title">
            <div><p className="eyebrow">{scope ? "YOUR CIRCLE" : "EVERYONE"}</p><h2 id="standings-summary-title">{period === "weekly" ? "Weekly climb" : "Global rating"}</h2></div>
            <div className="standings-summary-actions">
              <p className="standings-count">{entries.length} {entries.length === 1 ? "player shown" : "players shown"}</p>
              {ownEntry && <a className="standings-jump" href="#your-standing">Your rank #{ownEntry.rank}</a>}
            </div>
          </section><table className="ladder-table" role="table" aria-describedby="ranking-rules">
            <caption className="sr-only">{period === "weekly" ? "Weekly climb" : "Global rating"} standings</caption>
            <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Rank</th><th scope="col" role="columnheader">Player</th><th scope="col" role="columnheader">Rating</th>{period === "weekly" && <th scope="col" role="columnheader">Weekly gain</th>}</tr></thead>
            <tbody role="rowgroup">{entries.map(entry => <tr role="row" key={entry.username} id={entry === ownEntry ? "your-standing" : undefined} tabIndex={entry === ownEntry ? -1 : undefined}>
              <td role="cell" className="standings-place"><span className="ladder-rank" data-medal={entry.rank <= 3 ? entry.rank : undefined}>#{entry.rank}</span></td>
              <th scope="row" role="rowheader"><Link className="standings-player" href={`/profile/${encodeURIComponent(entry.username)}`}>{entry.username}</Link>{entry === ownEntry && <> <span className="standings-you">You</span></>}</th>
              <td role="cell" className="standings-current">
                <span className="standings-mobile-label" aria-hidden="true">Current rating</span>
                <div className="standings-rating"><span>{Math.round(entry.rating)} MMR</span><Badge tone="accent">{ratingTier(entry.rating)}</Badge></div>
              </td>
              {period === "weekly" && <WeeklyChange score={entry.score} />}
            </tr>)}</tbody>
          </table></> : scope ? <section className="ladder-empty" aria-labelledby="friends-empty-title">
            <p className="eyebrow">YOUR CIRCLE</p><h2 id="friends-empty-title">{period === "weekly" ? "Your circle’s next climb starts here." : "Bring your rivals to the ladder."}</h2>
            <p>{period === "weekly" ? "Neither you nor your accepted friends have completed a rated duel this week. Finish a rated duel to join the weekly climb; wins, losses and draws all count." : "No standings are available for your circle yet. Invite a rival or return to the arena to start a duel."}</p>
            <div className="ladder-empty-actions"><Link className="button button--primary" href="/">Find a duel</Link><Link className="button button--secondary" href="/friends">Invite friends</Link></div>
          </section> : <section className="ladder-empty ladder-empty--public" aria-labelledby="public-empty-title">
            <h2 id="public-empty-title">{period === "weekly" ? "A new week. An open ladder." : "The first rivals are on their way."}</h2>
            <p>{period === "weekly" ? "Complete a rated duel this week to join. Wins, losses and draws all count." : "New accounts start at 800 MMR and appear in the global standings."}</p>
            <div className="ladder-empty-actions"><Link className="button button--primary" href="/">Find a duel</Link><Link className="button button--secondary" href="/account">Sign in or create an account</Link></div>
          </section>}
      </Card>
      <section className="ladder-help" aria-label="Standings tools and guidance">
        {entries.length > 0 && <p className="standings-summary-note">{entries.length === 100 ? "Showing the top 100 players. More players may qualify for this ladder." : "Showing all qualifying players in this ladder."} {scope ? "Includes you and your accepted friends." : "Includes players across CodeDuel."}</p>}
        {!unavailable && !needsLogin && <section className="standings-refresh" aria-labelledby="standings-refresh-title">
            <div><h2 id="standings-refresh-title">Check the latest standings</h2><p id="standings-refresh-note">Rankings, ratings and weekly gains reflect when this page loaded. Refresh to see completed duels and changes to your friends circle. Your selected filters stay in place.</p></div>
            <a className="button button--secondary" href={retryHref} aria-describedby="standings-refresh-note">Refresh standings</a>
          </section>}
        <p><Link href="/friends">Manage friends</Link></p>
        <p id="ranking-rules" className="availability">{period === "weekly" ? "Ranked by net rating gained in completed duels since Monday 00:00 UTC. Players with no completed rated duels this week are excluded." : "Ranked by current rating, including new players. Equal ratings share a rank."} Tier badges follow current MMR, using full precision even when the displayed rating rounds up. Rankings use full precision; displayed values are rounded. Ties share a rank.</p>
        {snapshot && !unavailable && !needsLogin && <WeeklyWindow snapshot={snapshot} />}
        <details className="tier-guide">
          <summary>Explore leaderboard rating tiers</summary>
          <p>Badges show current rating tiers on both ladders. Weekly gains determine weekly rank, but do not determine your tier.</p>
          <ul aria-label="Leaderboard rating tier thresholds">{RATING_TIERS.map(tier => <li key={tier.name}><strong>{tier.name}</strong><span>{tier.minimum}+ MMR</span></li>)}</ul>
          <p>Each tier starts at its listed minimum and ends where the next begins. Master has no upper limit. Boundaries use full precision: 999.75 MMR is Bronze even though it displays as 1000 MMR.</p>
        </details>
        {!unavailable && !needsLogin && entries.length > 0 && <details className="rank-guide">
          <summary>How ranks and ties work</summary>
          <dl>
            <div><dt>Shared places</dt><dd>Equal scores share a rank. Two players tied at #1 are followed by #3 because two players are ahead.</dd></div>
            <div><dt>Full precision</dt><dd>{period === "weekly" ? "Weekly gains" : "Current ratings"} determine rank before rounding. Matching displayed numbers can still have different ranks.</dd></div>
            <div><dt>The 100-player limit</dt><dd>At most 100 players appear. Tied players are ordered alphabetically by username, including at the cutoff; a shared rank does not guarantee a place in the displayed standings.</dd></div>
          </dl>
        </details>}
        {period === "weekly" && !unavailable && !needsLogin && <details className="weekly-guide">
          <summary>How the weekly climb works</summary>
          <dl>
            <div><dt>Weekly gain</dt><dd>Your rating changes from completed rated duels since Monday 00:00 UTC, added together. For example, +12 and -7 give a weekly gain of +5 MMR.</dd></div>
            <div><dt>Every rated result counts</dt><dd>Wins, losses and draws all qualify. Zero or negative weekly gains stay on the ladder; higher gains rank first.</dd></div>
            <div><dt>Current rating</dt><dd>The Rating column shows your current MMR. Weekly rank uses Weekly gain, so the highest current rating may not lead this ladder.</dd></div>
          </dl>
        </details>}
      </section>
    </main>
  </div>;
}

