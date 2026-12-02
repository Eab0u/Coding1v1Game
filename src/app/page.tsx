import { Badge, Card } from "../components/ui";
import Link from "next/link";

import { cookies } from "next/headers";
import { auth, database } from "../lib/auth-server";
import { SESSION_COOKIE } from "../lib/auth";
import { RATING_TIERS, ratingTier } from "../lib/profile";
import { loadHome } from "../lib/home";
import { DuelDate } from "../components/duel-date";
import { ProblemExamples } from "../components/problem-examples";
import { ProblemDifficulty } from "../components/problem-difficulty";
import { Play } from "../components/play";

export default async function Home() {
  let user = null;
  let data: Awaited<ReturnType<typeof loadHome>> = { daily: null, recent: [], streak: 0 };
  let unavailable = false;
  try {
    user = await auth.current((await cookies()).get(SESSION_COOKIE)?.value);
    data = await loadHome(database(), user?.id);
  } catch { unavailable = true; }
  const firstDuelGuide = (
    <aside className="arena-guide" aria-labelledby="arena-guide-title">
      <details className="first-duel-guide">
        <summary id="arena-guide-title">Before your first duel</summary>
        <p>Pairing requires a published, validated problem in your rating band. If none is available, try again later.</p>
        <p>Once paired, both players have 60 seconds to click Ready. The duel clock starts when both are ready; an expired reservation does not change ratings.</p>
        <h3>Plan your duel</h3>
        <p id="duel-length-note">Difficulty follows the two players&apos; average rating. Allow time for the full duel after both players are ready.</p>
        <dl className="duel-lengths" aria-label="Duel lengths by difficulty" aria-describedby="duel-length-note">
          <div><dt>Easy</dt><dd><strong>5 minutes</strong><span>Below 1200 MMR</span></dd></div>
          <div><dt>Medium</dt><dd><strong>15 minutes</strong><span>1200 to below 1600 MMR</span></dd></div>
          <div><dt>Hard</dt><dd><strong>30 minutes</strong><span>1600+ MMR</span></dd></div>
        </dl>
      </details>
    </aside>
  );
  const recentDuels = user && (
    <Card className="home-history">
      <h2 id="home-recent-duels-title" tabIndex={-1}>Recent duels</h2>
      {data.recent.length ? (<>
        <p className="home-history-note">Your latest five completed duels. MMR changes are rounded; a displayed zero can include a small gain or loss. Your profile shows up to 20, plus your record and rating journey.</p>
        <ul className="recent-duels" role="list">
          {data.recent.map(match => {
            const outcome = match.winner_id === user.id ? "WIN" : match.winner_id ? "LOSS" : "DRAW";
            const change = match.delta == null ? null : Math.round(match.delta) || 0;
            const direction = change == null || change === 0 ? "flat" : change > 0 ? "gain" : "loss";
            return (
              <li key={match.id}>
                <div className="recent-duel-details">
                  <Link className="recent-duel-result" href={`/match/${encodeURIComponent(match.id)}/results`} aria-label={`View results for ${match.title} against ${match.opponent}`}>{match.title}</Link>
                  <small className="recent-duel-versus">vs <Link className="recent-duel-opponent" href={`/profile/${encodeURIComponent(match.opponent)}`}>{match.opponent}</Link></small>
                  <DuelDate value={match.completed_at} />
                </div>
                <div className="recent-duel-score">
                  <strong className={`history-result history-result--${outcome.toLowerCase()}`}>{outcome}</strong>
                  <span className={`home-rating-change rating-change--${direction}`}>{change == null ? "Rating change unavailable" : `${change > 0 ? "+" : ""}${change} MMR change`}</span>
                </div>
              </li>
            );
          })}
        </ul>
      </>) : (
        <div className="home-history-empty">
          <h3>No completed duels yet</h3>
          <p>After your first completed ranked duel, you’ll find its result and rating change here.</p>
          <a className="button button--secondary" href="#welcome">Back to Play</a>
        </div>
      )}
      <Link className="button button--secondary home-history-link" href={`/profile/${encodeURIComponent(user.username)}`}>View your duel history</Link>
    </Card>
  );
  return (
    <div className="shell">
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="site-header home-header">
        <span className="brand">CodeDuel<span className="accent">.</span></span>
        <nav className="home-nav" aria-label="Site">
          <a href="/leaderboard">Leaderboard</a>
          {user && <a href={`/profile/${user.username}`}>Your profile</a>}
          {user && <Link href="/friends">Friends</Link>}
          <a className="home-nav-account" href="/account">{user ? `Account: ${user.username}` : "Sign in / Create account"}</a>
        </nav>
      </header>
      <main id="main" tabIndex={-1}>
        {unavailable ? <Card className="ladder-recovery home-recovery">
          <div role="alert"><h1>Player dashboard unavailable</h1><p>We could not load your dashboard. Try again to refresh your rating, recent duels and daily challenge.</p></div>
          {/* A full document request rechecks the session and dashboard instead of reusing the client router cache. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="button button--primary" href="/">Retry dashboard</a>
          <a className="button button--secondary" href="/leaderboard">View leaderboard</a>
        </Card> : <section className={user ? "hero hero--signed-in" : "hero"} aria-labelledby="welcome">
          <div>
            {!user && <p className="eyebrow">ONE PROBLEM. TWO PLAYERS.</p>}
            <h1 id="welcome" tabIndex={-1}>{user ? "Ranked duels" : <>Your next rival<br />thinks in code.</>}</h1>
            {!user && <p className="intro">Ranked Python duels. Solve the same algorithm problem, race the clock, and climb the ladder.</p>}
            <Play signedIn={!!user} />
            {!user && firstDuelGuide}
          </div>
          {user ? <Card className="home-ladder">
            <p className="eyebrow">YOUR LADDER</p>
            <div className="home-ladder-stats">
              <div>
                <h2>{Math.round(user.rating)} <small>MMR</small></h2>
                <Badge tone="accent">{ratingTier(user.rating)}</Badge>
              </div>
              <div className="home-streak">
                <dl aria-describedby="home-streak-note">
                  <dt>Current win streak</dt>
                  <dd>{data.streak} consecutive {data.streak === 1 ? "win" : "wins"}</dd>
                </dl>
              </div>
            </div>
            <details className="tier-guide">
              <summary>Explore rating tiers</summary>
              <p className="home-tier-note">Displayed ratings are rounded. Tier boundaries use your full rating, even when the displayed MMR rounds up. New players start in Bronze at 800 MMR.</p>
              <ul aria-label="Rating tier thresholds">{RATING_TIERS.map(tier => <li key={tier.name} className={ratingTier(user.rating) === tier.name ? "tier-guide-current" : undefined}>
                <strong>{tier.name}</strong><span>{tier.minimum}+ MMR</span>{ratingTier(user.rating) === tier.name && <span className="tier-guide-marker">Current tier</span>}
              </li>)}</ul>
              <p>Your tier can rise or fall after completed duels. Refresh this dashboard to check your latest standing.</p>
            </details>
            <p id="home-streak-note">Consecutive wins across your completed duels. A loss or draw resets the count; cancelled reservations do not count.</p>
            {data.streak === 0 && <p className="home-streak-empty">Your next win starts a new streak.</p>}
          </Card> : <Card className="duel-preview">
            <h2>One problem, two solutions</h2>
            <div className="duel-preview-starter">
              <p>Example shared Python starter</p>
              <code><span>def</span> solve(values):<br />{"    "}<span>pass</span></code>
            </div>
            <ul className="duel-preview-players" role="list" aria-label="Separate solutions">
              <li>Your solution</li>
              <li>Rival’s solution</li>
            </ul>
            <div className="duel-preview-judge">
              <strong>Same hidden tests</strong>
              <p>Both submissions are judged independently.</p>
            </div>
          </Card>}
        </section>}
        {!unavailable && user && firstDuelGuide}
        {!unavailable && <div className="dashboard-tools">
          <div className="dashboard-actions">
            {/* A document request reloads both the session and dashboard data. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a className="button button--secondary" href="/" aria-describedby="dashboard-refresh-note">Refresh dashboard</a>
            {((user && data.recent.length > 0) || data.daily) && <nav className="dashboard-shortcuts" aria-label="Dashboard sections">
              {user && data.recent.length > 0 && <a className="button button--ghost home-history-shortcut" href="#home-recent-duels-title" aria-label="Jump to recent duels">Recent duels</a>}
              {data.daily && <a className="button button--ghost home-daily-shortcut" href="#home-daily-challenge-title" aria-label="Jump to daily challenge">Daily challenge</a>}
            </nav>}
          </div>
          <p id="dashboard-refresh-note">Stats and the daily preview reflect when this page loaded. Refresh after a completed duel or a new UTC day.</p>
        </div>}
        {!unavailable && <section className={user ? "dashboard-grid dashboard-grid--signed-in" : "dashboard-grid"} aria-label="Player dashboard">
          {!user && <Card className="home-ladder"><p className="eyebrow">YOUR LADDER</p><h2>800 <small>MMR</small></h2><p>Your starting rating. Sign in to track your climb.</p></Card>}
          {recentDuels}
          <Card className="daily-challenge">
            <p className="eyebrow">DAILY CHALLENGE (UTC)</p>
            {data.daily ? <>
              <div className="problem-heading">
                <h2 id="home-daily-challenge-title" tabIndex={-1}>{data.daily.title}</h2>
                <ProblemDifficulty difficulty={data.daily.difficulty} />
              </div>
              {Array.isArray(data.daily.topics) && data.daily.topics.length > 0 && <div className="daily-topics">
                <p>Practice topics</p>
                <ul aria-label="Daily challenge topics">
                  {data.daily.topics.map((topic: string, index: number) => <li key={index}>{topic}</li>)}
                </ul>
              </div>}
              <p className="daily-preview-note">Practice submissions are not available yet.</p>
              <details className="daily-statement">
                <summary>Read challenge statement</summary>
                <div>{data.daily.statement}</div>
                <h3>Function signature</h3>
                <p id="daily-signature-hint" className="daily-signature-hint">To read long lines, focus the code and use the arrow keys.</p>
                <pre className="daily-signature" role="region" aria-label="Daily challenge function signature" aria-describedby="daily-signature-hint" tabIndex={0}><code>{data.daily.function_signature}</code></pre>
                {data.daily.constraints?.trim() && <section className="daily-constraints" aria-labelledby="daily-constraints-title">
                  <h3 id="daily-constraints-title">Input constraints</h3>
                  <p className="daily-constraints-note">Use the largest allowed inputs to plan your solution.</p>
                  <p className="daily-constraints-text">{data.daily.constraints}</p>
                </section>}
                {Array.isArray(data.daily.examples) && data.daily.examples.length > 0 && <section className="daily-examples" aria-labelledby="daily-examples-title">
                  <h3 id="daily-examples-title">Public examples</h3>
                  <p>These examples illustrate the function contract. Duel submissions are scored against separate hidden tests.</p>
                  <ProblemExamples examples={data.daily.examples} />
                </section>}
              </details>
            </> :
            <section className="daily-empty" aria-labelledby="daily-empty-title">
              <h2 id="daily-empty-title">No daily challenge yet</h2>
              <p>Daily challenges begin when the first validated problems are published.</p>
            </section>
          }</Card>
          {!user && <Card className="home-guest-account">
            <div>
              <h2>What you unlock with an account</h2>
              <p>Queue for ranked Python duels, track your rating and win streak, and revisit completed matches.</p>
            </div>
            <Link className="button button--secondary" href="/account">Sign in or create an account</Link>
          </Card>}
        </section>}
        <section className="principles" aria-labelledby="scoring">
          <h2 id="scoring">What wins a duel?</h2>
          <details className="scoring-guide">
          <summary>Explore the scoring rules</summary>
          <p id="scoring-note" className="scoring-note">Your best judged attempt counts. A weaker later attempt does not replace it.</p>
          <ol className="scoring-rules" aria-label="Duel scoring priority" aria-describedby="scoring-note">
            <li><div><h3>Hidden tests passed</h3><p>Pass the most hidden tests to take the lead.</p></div></li>
            <li><div><h3>Benchmark CPU time</h3><p>If tests passed are tied, the lower CPU time on the largest inputs wins. We use the median of three runs (the middle CPU time).</p></div></li>
            <li><div><h3>Submission time</h3><p>If CPU time is also tied, the earlier submission of the selected attempt wins. An exact tie is a draw.</p></div></li>
          </ol>
          </details>
        </section>
      </main>
      {!unavailable && <footer className="site-footer">
        <a className="button button--secondary" href="#welcome">
          <span aria-hidden="true">↑</span> {user ? "Return to Play" : "Return to sign in"}
        </a>
      </footer>}
    </div>
  );
}

