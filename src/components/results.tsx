"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { DuelFeedback, useDuelFeedback } from "./duel-feedback";
import { Rematch } from "./rematch";
import type { DuelResult } from "../lib/results";
import { describeResult, type DecidingMetric } from "../lib/result-explanation";
import { ratingTier } from "../lib/profile";
import { Badge } from "./ui";
import { DuelDate } from "./duel-date";
import { hasSubmissionScore } from "../lib/submission-score";

function validTime(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function validRating(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function ScoreComparison({players, metric}: {players: DuelResult["players"]; metric?: DecidingMetric}) {
  const scores = players.map(player => {
    const countsMissing = player.passed === null && player.total === null;
    const countsValid = hasSubmissionScore(player);
    const fallback = countsValid && player.passed === 0 && player.submitted === null;
    return {
      username: player.username,
      tests: countsMissing ? "Not recorded" : countsValid ? `${player.passed} / ${player.total}` : "Unavailable",
      cpu: player.cpu === null ? "Not recorded" : validTime(player.cpu) ? `${player.cpu.toFixed(2)} ms` : "Unavailable",
      submitted: validTime(player.submitted)
        ? `${(player.submitted / 1000).toFixed(2)} s`
        : player.submitted === null && countsMissing ? "Not recorded" : fallback ? "No submission" : "Unavailable",
      cpuLabel: validTime(player.cpu) ? (fallback ? "Fallback benchmark CPU" : "Median benchmark CPU") : null,
    };
  });
  const rows = [
    { key: "tests", label: "Hidden tests passed" },
    { key: "cpu", label: "Benchmark CPU" },
    { key: "submitted", label: "Submitted after start" },
  ] as const;
  return <table className="card result-score-table" aria-labelledby="player-comparison">
    <thead><tr><th scope="col">Scoring metric</th>{scores.map(({username}, index) =>
      <th scope="col" key={username}><small>{index === 0 ? "You" : "Opponent"}</small>{username}</th>
    )}</tr></thead>
    <tbody>
      {rows.map(({key, label}) => <tr key={key} className={key === metric ? "result-score-deciding" : undefined}>
        <th scope="row">{label}{key === metric && <small>Decided the duel</small>}</th>
        {scores.map(score => <td key={score.username}>
          {score[key]}{key === "cpu" && score.cpuLabel && <small>{score.cpuLabel}</small>}
        </td>)}
      </tr>)}
    </tbody>
  </table>;
}

function RatingChange({before,after}:{before:number;after:number}) {
  const change = Math.round(after - before);
  const signedChange = `${change >= 0 ? "+" : ""}${change}`;
  const direction=change>0?"gain":change<0?"loss":"unchanged";
  return <span className={`rating-change rating-change--${direction}`} aria-label={`Rating change ${signedChange}`}>
    {signedChange}<small>{direction==="gain"?"MMR gained":direction==="loss"?"MMR lost":"MMR unchanged"}</small>
  </span>;
}
export function Results({result,matchId}:{result:DuelResult;matchId?:string}) {
  const viewer = result.players[0];
  const decision = describeResult(result);
  const feedback=useDuelFeedback();
  const {notify}=feedback;
  const cue=result.outcome==="WIN" ? "win" : result.outcome==="LOSS" ? "loss" : "draw";
  const seen=useRef<string|null>(null);
  useEffect(()=> {
    const key=`${matchId ?? "result"}:${cue}`;
    if (seen.current===key) return;
    seen.current=key;
    notify(cue);
  },[matchId,cue,notify]);
  return <div className="shell results"><a className="skip-link" href="#main-content">Skip to results</a><header className="site-header"><Link className="brand" href="/">Code<span className="accent">Duel</span></Link><span>Duel results</span><DuelFeedback feedback={feedback}/></header>
    <main id="main-content" tabIndex={-1}><section className={`card result-banner result-banner--${result.outcome.toLowerCase()}`} aria-label="Match outcome">
      <p className="eyebrow">{result.title}</p>
      <div className="result-banner-summary">
        <h1>{result.outcome}</h1>
        {viewer && (validRating(viewer.before) && validRating(viewer.after)
          ? <RatingChange before={viewer.before} after={viewer.after}/>
          : <p className="muted">{viewer.before === null && viewer.after === null
            ? "MMR change not recorded" : "MMR change unavailable"}</p>)}
      </div>
      <DuelDate value={result.completedAt}/>
      <div className="result-banner-actions">
        <Link href="/" className="button button--primary">New match</Link>
        {result.players.length>0 && <a className="button button--secondary" href="#player-comparison">Compare players</a>}
      </div>
    </section>
    {matchId && <Rematch id={matchId}/>}
    <section className="card result-explanation" aria-labelledby="scoring-explanation"><h2 id="scoring-explanation">How this duel was decided</h2><p>{decision.text}</p></section>
    <section className="card result-metrics-guide" aria-labelledby="metrics-guide-title"><details className="result-metrics-details"><summary id="metrics-guide-title">Reading the comparison</summary><p>Each player’s best judged submission counts, even if a later attempt was weaker.</p><dl><div><dt>Benchmark CPU</dt><dd>Milliseconds of CPU time on the largest tests, using the median of three runs. Lower is better when hidden test counts tie.</dd></div><div><dt>Submission time</dt><dd>Seconds from the start of the duel to that best submission. Earlier wins only when correctness and CPU time tie.</dd></div></dl><p>Displayed times are rounded; scoring uses saved precision. Missing historical metrics are shown as not recorded. Invalid saved times are shown as unavailable; the recorded match outcome still applies.</p></details></section>
    {result.players.length > 0 && <>
      <h2 id="player-comparison" tabIndex={-1}>Player comparison</h2>
      <ScoreComparison players={result.players} metric={decision.metric} />
    </>}
    <div className="result-players">{result.players.map((p,i)=><section className="card result-player" key={p.username} aria-label={i===0?"Your result":"Opponent result"}><p className="eyebrow">{i===0?"YOU":"OPPONENT"}</p><h2 id={`result-player-${i}`}><Link href={`/profile/${encodeURIComponent(p.username)}`}>{p.username}</Link></h2>
      {validRating(p.before) && validRating(p.after) ? <div className="result-rating"><strong>{Math.round(p.after)} MMR</strong>{i!==0 && <RatingChange before={p.before} after={p.after}/>}<p>Previously {Math.round(p.before)}</p><small>Rating change is rounded after subtracting the saved MMR totals.</small></div>:p.before===null && p.after===null?<p>Rating not recorded</p>:<div className="result-rating"><strong>Rating unavailable</strong><p>The saved rating change could not be verified. The recorded match outcome still applies.</p></div>}
      {validRating(p.before) && validRating(p.after) && <div className="result-tier"><Badge tone="accent">{ratingTier(p.after)}</Badge><p>{ratingTier(p.before)===ratingTier(p.after)?"Tier unchanged":`Tier changed from ${ratingTier(p.before)} to ${ratingTier(p.after)}`}</p><small>Tier after this duel, based on full-precision MMR before display rounding.</small></div>}
      {hasSubmissionScore(p) && p.passed===0 && p.submitted===null && <div className="result-no-submission"><strong>No judged submission</strong><p>No judged attempt was available at settlement. The saved score uses zero passed tests and the full CPU limit for each benchmark test, rather than measured execution time.</p></div>}
      {hasSubmissionScore(p) && validTime(p.submitted) && <div className={`result-correctness result-correctness--${p.passed===p.total?"full":p.passed===0?"zero":"partial"}`}><label id={`result-tests-label-${i}`} htmlFor={`result-tests-${i}`}>Hidden-test progress <span>{p.passed} / {p.total} passed</span></label><progress id={`result-tests-${i}`} aria-labelledby={`result-player-${i} result-tests-label-${i}`} aria-describedby={`result-tests-help-${i}`} value={p.passed} max={p.total} aria-valuetext={`${p.passed} of ${p.total} hidden tests passed`}/><Badge className="result-correctness-badge">{p.passed===p.total?"All hidden tests passed":p.passed===0?"No hidden tests passed":"Some hidden tests passed"}</Badge><p className="muted" id={`result-tests-help-${i}`}>Best judged submission at settlement. Later attempts cannot lower this score. CPU time and then submission time break ties; passing every test alone does not confirm a win.</p></div>}
      {hasSubmissionScore(p) && p.passed>0 && p.submitted===null && <div className="result-no-submission"><strong>Submission history unavailable</strong><p>The saved score includes passed tests but has no submission time. The recorded match outcome still applies.</p></div>}
      {p.submitted!==null && !validTime(p.submitted) && <div className="result-no-submission"><strong>Submission history unavailable</strong><p>The saved submission time could not be verified. The recorded match outcome still applies.</p></div>}
      {(p.passed!==null || p.total!==null) && !hasSubmissionScore(p) && <div className="result-correctness"><strong>Test score unavailable</strong><p>The saved test counts could not be verified. The recorded match outcome above still applies.</p></div>}
      {p.cpu!==null && !validTime(p.cpu) && <div className="result-no-submission"><strong>Benchmark CPU unavailable</strong><p>The saved CPU time could not be verified. It cannot be used to compare execution speed. The recorded match outcome still applies.</p></div>}
    </section>)}</div><p>Correctness first, then median CPU time across three benchmark runs, then earlier submission.</p>
    {matchId && <section className="card result-review" aria-labelledby="review-duel-title"><div><h2 id="review-duel-title">Learn from this duel</h2><p>Revisit the problem statement and examples in the completed arena. Submissions are closed; reopening does not restore your submitted code.</p></div><Link className="button button--secondary" href={`/match/${encodeURIComponent(matchId)}`}>Review problem</Link></section>}
    <div className="result-actions"><button className="button button--secondary" onClick={()=>{feedback.unlock();notify(cue);}}>Replay result</button></div><p>Replay animates your result. Turn sound on to hear it.</p>
    </main></div>;
}
