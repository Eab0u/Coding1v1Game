import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { RATING_TIERS } from '../src/lib/profile';
import { DuelSound } from '../src/lib/duel-sound';
import { Results } from '../src/components/results';
import type { DuelResult } from '../src/lib/results';
const players=[{username:'Ada',before:800,after:808,passed:8,total:8,cpu:12.345,submitted:1250},{username:'Bob',before:800,after:792,passed:5,total:8,cpu:42,submitted:2000}];
beforeEach(()=>localStorage.clear());
function scoreCell(metric: string, playerIndex: number) {
 return within(screen.getByRole('row', {name: new RegExp('^' + metric)})).getAllByRole('cell')[playerIndex];
}
it('marks the deciding comparison row only when saved scores support the outcome', () => {
 const [you, opponent] = players;
 const result: DuelResult = { title: 'Saved duel', outcome: 'WIN', players };
 const view = render(<Results result={result} />);
 const table = within(screen.getByRole('table', { name: 'Player comparison' }));
 const marked = () => table.queryByRole('rowheader', { name: /decided the duel/i });
 expect(marked()).toHaveTextContent('Hidden tests passed');
 view.rerender(<Results result={{...result, players: [you, {...opponent, passed: you.passed}]}} />);
 expect(marked()).toHaveTextContent('Benchmark CPU');
 view.rerender(<Results result={{...result, outcome: 'LOSS', players: [{...you, submitted: 1250.004}, {...you, username: opponent.username}]}} />);
 expect(marked()).toHaveTextContent('Submitted after start');
 expect(within(marked()!.closest('tr')!).getAllByText('1.25 s')).toHaveLength(2);
 view.rerender(<Results result={{...result, outcome: 'DRAW', players: [you, {...you, username: opponent.username}]}} />);
 expect(marked()).toBeNull();
 view.rerender(<Results result={{...result, outcome: 'LOSS'}} />);
 expect(marked()).toBeNull();
 view.rerender(<Results result={{...result, players: [you, {...opponent, cpu: null}]}} />);
 expect(marked()).toBeNull();
});
it.each([0,1])('associates saved score guidance with participant %s through score recovery',index=>{
 const result:DuelResult={title:'Saved duel',outcome:'DRAW',players:players.map(p=>({...p}))};
 const view=render(<Results result={result}/>);
 const card=within(screen.getByRole('region',{name:index===0?'Your result':'Opponent result'}));
 const description='Best judged submission at settlement. Later attempts cannot lower this score. CPU time and then submission time break ties; passing every test alone does not confirm a win.';
 for(const passed of [0,3,8]) {
  view.rerender(<Results result={{...result,players:players.map(p=>({...p,passed}))}}/>);
  const bars=screen.getAllByRole('progressbar');
  expect(new Set(bars.map(bar=>bar.getAttribute('aria-describedby'))).size).toBe(2);
  for(const bar of bars) expect(bar).toHaveAccessibleDescription(description);
 }
 for(const invalid of [{passed:-1},{total:null},{submitted:NaN},{submitted:null}]) {
  view.rerender(<Results result={{...result,players:players.map((p,i)=>i===index?{...p,...invalid}:p)}}/>);
  expect(card.queryByRole('progressbar')).toBeNull();
  expect(card.queryByText(description)).toBeNull();
  expect(screen.getByRole('progressbar')).toHaveAccessibleDescription(description);
 }
 view.rerender(<Results result={result}/>);
 expect(card.getByRole('progressbar')).toHaveAccessibleDescription(description);
});
it.each([0,1])('updates zero-pass verdict accents independently for participant %s',index=>{
 const result:DuelResult={title:'Saved duel',outcome:'WIN',players:players.map(p=>({...p}))};
 const view=render(<Results result={result}/>);
 const card=screen.getByRole('region',{name:index===0?'Your result':'Opponent result'});
 const other=screen.getByRole('region',{name:index===0?'Opponent result':'Your result'});
 for(const passed of [0,3,8,0]) {
  view.rerender(<Results result={{...result,players:players.map((p,i)=>i===index?{...p,passed}:p)}}/>);
  expect(within(card).getByRole('progressbar').parentElement).toHaveClass(`result-correctness--${passed===0?'zero':passed===8?'full':'partial'}`);
  expect(other.querySelector('.result-correctness--zero')).toBeNull();
 }
 for(const score of [{passed:0,total:8,submitted:null},{passed:-1,total:8,submitted:1000},{passed:0,total:8,submitted:NaN}]) {
  view.rerender(<Results result={{...result,players:players.map((p,i)=>i===index?{...p,...score}:p)}}/>);
  expect(card.querySelector('.result-correctness--zero')).toBeNull();
  expect(within(card).queryByText('No hidden tests passed')).toBeNull();
 }
});
it.each([0,1])('distinguishes incomplete rating history for participant %s and recovers complete history',index=>{
 const result:DuelResult={title:'Saved duel',outcome:'WIN',players:players.map(p=>({...p}))};
 const view=render(<Results result={result}/>);
 const card=within(screen.getByRole('region',{name:index===0?'Your result':'Opponent result'}));
 const other=within(screen.getByRole('region',{name:index===0?'Opponent result':'Your result'}));
 for(const field of ['before','after'] as const) {
  for(const retained of [0,800.49,1000.1]) {
   const updated=players.map((p,i)=>i===index?{...p,before:retained,after:retained,[field]:null}:{...p});
   view.rerender(<Results result={{...result,players:updated}}/>);
   expect(card.getByText('Rating unavailable')).toBeVisible();
   expect(card.getByText(/saved rating change could not be verified/)).toHaveTextContent('recorded match outcome still applies');
   expect(card.queryByText('Rating not recorded')).toBeNull();
   expect(card.queryByLabelText(/Rating change/)).toBeNull();
   expect(card.queryByText(/Tier unchanged|Tier changed from|Previously/)).toBeNull();
   if (index===0) expect(other.getByLabelText('Rating change -8')).toBeVisible();
   else expect(screen.getByLabelText('Rating change +8')).toBeVisible();
   expect(screen.getByRole('heading',{name:'WIN'})).toBeVisible();
  }
 }
 view.rerender(<Results result={{...result,players:players.map((p,i)=>i===index?{...p,before:null,after:null}:p)}}/>);
 expect(card.getByText('Rating not recorded')).toBeVisible();
 expect(card.queryByText('Rating unavailable')).toBeNull();
 view.rerender(<Results result={result}/>);
 const changeRegion=index===0?within(screen.getByRole('region',{name:'Match outcome'})):card;
 expect(changeRegion.getByLabelText(index===0?'Rating change +8':'Rating change -8')).toBeVisible();
 expect(card.getByText('Tier unchanged')).toBeVisible();
 expect(card.queryByText('Rating unavailable')).toBeNull();
});
it('keeps the explanation consistent with unsafe score cards and recovers corrected history',()=>{
 const result:DuelResult={title:'Saved duel',outcome:'WIN',players:players.map(p=>({...p,total:Number.MAX_SAFE_INTEGER+1,submitted:1000}))};
 const view=render(<Results result={result}/>);
 const explanation=within(screen.getByRole('region',{name:'How this duel was decided'}));
 expect(explanation.getByText(/detailed scoring explanation is unavailable/)).toBeVisible();
 expect(screen.getAllByText('Test score unavailable')).toHaveLength(2);
 expect(screen.queryByRole('progressbar')).toBeNull();
 expect(screen.getByRole('heading',{name:'WIN'})).toBeVisible();
 view.rerender(<Results result={{...result,players:players.map(p=>({...p,submitted:1000}))}}/>);
 expect(explanation.getByText(/^You passed more hidden tests/)).toBeVisible();
 expect(screen.queryByText('Test score unavailable')).toBeNull();
 expect(screen.getAllByRole('progressbar')).toHaveLength(2);
});
it.each(['before','after'] as const)('withholds invalid saved %s ratings and recovers valid history',field=>{
 const result={title:'Sample',outcome:'WIN' as const,players};
 const view=render(<Results result={result}/>);
 for (const value of [-1,NaN,Infinity,-Infinity,undefined]) {
  view.rerender(<Results result={{...result,players:[{...players[0],[field]:value},players[1]]} as DuelResult}/>);
  const yours=within(screen.getByRole('region',{name:'Your result'}));
  expect(yours.getByText('Rating unavailable')).toBeVisible();
  expect(yours.getByText(/saved rating change could not be verified/)).toHaveTextContent('recorded match outcome still applies');
  expect(yours.queryByLabelText(/Rating change/)).not.toBeInTheDocument();
  expect(yours.queryByText(/Tier unchanged|Tier changed from|Previously|MMR/)).not.toBeInTheDocument();
  expect(screen.getByLabelText('Rating change -8')).toBeVisible();
  expect(screen.getByRole('heading',{name:'WIN'})).toBeVisible();
 }
 view.rerender(<Results result={{...result,players:[{...players[0],before:0,after:1000.1},players[1]]}}/>);
 const yours=within(screen.getByRole('region',{name:'Your result'}));
 expect(yours.queryByText('Rating unavailable')).not.toBeInTheDocument();
 expect(within(screen.getByRole('region',{name:'Match outcome'})).getByLabelText('Rating change +1000')).toBeVisible();
 expect(yours.getByText('Tier changed from Bronze to Silver')).toBeVisible();
 view.rerender(<Results result={{...result,players:[{...players[0],before:null,after:null},players[1]]}}/>);
 expect(yours.getByText('Rating not recorded')).toBeVisible();
 expect(yours.queryByLabelText(/Rating change/)).not.toBeInTheDocument();
});
it.each([[0,'No hidden tests passed'],[5,'Some hidden tests passed'],[8,'All hidden tests passed']] as const)('shows saved correctness accessibly for %s passes',(passed,label)=>{
 render(<Results result={{title:'Sample',outcome:'DRAW',players:[{...players[0],passed}]}}/>);
 const meter=screen.getByRole('progressbar',{name:`Ada Hidden-test progress ${passed} / 8 passed`});
 expect(meter).toHaveAttribute('value',String(passed));
 expect(meter).toHaveAttribute('max','8');
 expect(meter).toHaveAttribute('aria-valuetext',`${passed} of 8 hidden tests passed`);
 expect(screen.getByText(label)).toBeVisible();
 expect(screen.getByText(label)).toHaveClass('badge','result-correctness-badge');
 expect(meter.parentElement).toHaveClass(`result-correctness--${passed===8?'full':passed===0?'zero':'partial'}`);
});
it('removes verdict styling for invalid or absent scores and recovers corrected scores',()=>{
 const result={title:'Sample',outcome:'WIN' as const,players:[players[0]]};
 const view=render(<Results result={result}/>);
 for(const score of [{passed:-1,total:8},{passed:9,total:8},{passed:NaN,total:8},{passed:0,total:0},{passed:null,total:null}]) {
  view.rerender(<Results result={{...result,players:[{...players[0],...score}]}}/>);
  expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  expect(view.container.querySelector('.result-correctness-badge')).toBeNull();
  expect(view.container.querySelector('.result-correctness--full, .result-correctness--partial, .result-correctness--zero')).toBeNull();
 }
 view.rerender(<Results result={{...result,players:[{...players[0],passed:0}]}}/>);
 expect(screen.getByText('No hidden tests passed')).toHaveClass('result-correctness-badge');
 expect(screen.getByRole('progressbar').parentElement).toHaveClass('result-correctness--zero');
 view.rerender(<Results result={result}/>);
 expect(screen.getByRole('progressbar').parentElement).toHaveClass('result-correctness--full');
 view.rerender(<Results result={{...result,players:[{...players[0],passed:0,submitted:null}]}}/>);
 expect(screen.getByText('No judged submission')).toBeVisible();
 expect(view.container.querySelector('.result-correctness-badge')).toBeNull();
});
it.each([null,0])('does not invent a correctness meter for unavailable totals %s',total=>{
 render(<Results result={{title:'Legacy',outcome:'DRAW',players:[{...players[0],passed:null,total}]}}/>);
 expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
 expect(screen.queryAllByText('Not recorded')).toHaveLength(total===null?1:0);
 expect(screen.getByText('1.25 s')).toBeVisible();
 expect(screen.queryByText('Test score unavailable')!==null).toBe(total!==null);
});
it('gives both player meters distinct label associations',()=>{
 render(<Results result={{title:'Sample',outcome:'WIN',players:[players[0],{...players[1],submitted:2000}]}}/>);
 const meters=screen.getAllByRole('progressbar');
 expect(meters).toHaveLength(2);
 expect(meters[0].id).not.toBe(meters[1].id);
 expect(meters[1]).toHaveAccessibleName('Bob Hidden-test progress 5 / 8 passed');
});
it('explains best-attempt metrics, units, tie order and display precision',()=>{
 render(<Results result={{title:'Sample',outcome:'WIN',players}}/>);
 const guide=screen.getByRole('region',{name:'Reading the comparison'});
 const disclosure=guide.querySelector('details')!;
 expect(disclosure).not.toHaveAttribute('open');
 expect(guide.querySelector('summary')).toHaveTextContent('Reading the comparison');
 expect(guide.querySelector('summary')).toHaveAttribute('id','metrics-guide-title');
 expect(guide).toHaveAttribute('aria-labelledby','metrics-guide-title');
 expect(guide).toHaveTextContent('best judged submission counts, even if a later attempt was weaker');
 expect(guide).toHaveTextContent('Milliseconds of CPU time on the largest tests, using the median of three runs');
 expect(guide).toHaveTextContent('Lower is better when hidden test counts tie');
 expect(guide).toHaveTextContent('Seconds from the start of the duel to that best submission');
 expect(guide).toHaveTextContent('Earlier wins only when correctness and CPU time tie');
 expect(guide).toHaveTextContent('Displayed times are rounded; scoring uses saved precision');
 expect(guide.querySelectorAll('dt')).toHaveLength(2);
});
it.each([
 [800,808,'+8','gain','MMR gained'],
 [800,792,'-8','loss','MMR lost'],
 [800,800,'+0','unchanged','MMR unchanged'],
 [799.51,800.49,'+1','gain','MMR gained'],
 [800.49,799.51,'-1','loss','MMR lost'],
 [800.1,800.4,'+0','unchanged','MMR unchanged'],
 [800.4,800.1,'+0','unchanged','MMR unchanged'],
 [800.49,800.51,'+0','unchanged','MMR unchanged'],
 [800.51,800.49,'+0','unchanged','MMR unchanged'],
] as const)('styles and labels displayed rating changes %s to %s',(before,after,change,direction,label)=>{
 render(<Results result={{title:'Sample',outcome:'DRAW',players:[{...players[0],before,after}]}}/>);
 const badge=within(screen.getByRole('region',{name:'Match outcome'})).getByLabelText(`Rating change ${change}`);
 expect(badge).toHaveClass(`rating-change--${direction}`);
 expect(badge).toHaveTextContent(label);
 expect(screen.getByText('Rating change is rounded after subtracting the saved MMR totals.')).toBeVisible();
});
it('shows only the viewer rating change in the banner and keeps both rating histories in the comparison',()=>{
 const result:DuelResult={title:'Sample',outcome:'LOSS',players:[{...players[0],after:791},{...players[1],after:809}]};
 const view=render(<Results result={result}/>);
 const banner=within(screen.getByRole('region',{name:'Match outcome'}));
 const yours=within(screen.getByRole('region',{name:'Your result'}));
 const opponent=within(screen.getByRole('region',{name:'Opponent result'}));
 expect(banner.getByRole('heading',{name:'LOSS'})).toBeVisible();
 expect(banner.getByRole('link',{name:'New match'})).toHaveAttribute('href','/');
 expect(banner.getByLabelText('Rating change -9')).toBeVisible();
 expect(yours.getByText('791 MMR')).toBeVisible();
 expect(opponent.getByText('809 MMR')).toBeVisible();
 expect(yours.getByText('Previously 800')).toBeVisible();
 expect(opponent.getByText('Previously 800')).toBeVisible();
 expect(opponent.getByLabelText('Rating change +9')).toBeVisible();
 expect(screen.getAllByLabelText('Rating change -9')).toHaveLength(1);
 for (const [before,after,message] of [
  [null,null,'MMR change not recorded'],
  [800,null,'MMR change unavailable'],
  [800,NaN,'MMR change unavailable'],
 ] as const) {
  view.rerender(<Results result={{...result,players:[{...result.players[0],before,after},result.players[1]]}}/>);
  expect(banner.getByText(message)).toBeVisible();
  expect(banner.queryByLabelText(/Rating change/)).toBeNull();
  expect(opponent.getByLabelText('Rating change +9')).toBeVisible();
 }
});
it('provides a focusable results destination and encoded player profile links',()=>{
 render(<Results result={{title:'Sample',outcome:'WIN',players:[players[0],{...players[1],username:'Rival name/#'}]}}/>);
 expect(screen.getByRole('link',{name:'Skip to results'})).toHaveAttribute('href','#main-content');
 expect(screen.getByRole('main')).toHaveAttribute('id','main-content');
 expect(screen.getByRole('main')).toHaveAttribute('tabindex','-1');
 expect(screen.getByRole('link',{name:'Ada'})).toHaveAttribute('href','/profile/Ada');
 expect(screen.getByRole('link',{name:'Rival name/#'})).toHaveAttribute('href','/profile/Rival%20name%2F%23');
});
afterEach(()=>vi.restoreAllMocks());
it.each([
 ['WIN','win','Victory'],['LOSS','loss','Defeat'],['DRAW','draw','Honors shared'],
] as const)('offers muted visual feedback and opt-in replay for %s',(outcome,cue,label)=>{
 const play=vi.spyOn(DuelSound.prototype,'play').mockImplementation(()=>{});
 const unlock=vi.spyOn(DuelSound.prototype,'unlock').mockImplementation(()=>{});
 localStorage.setItem('codeduel-sound','on');
 const result={title:'Sample',outcome,players};
 const view=render(<Results result={result}/>);
 expect(screen.getByText(label)).toHaveClass(`duel-cue--${cue}`);
 expect(play).not.toHaveBeenCalled();
 expect(unlock).not.toHaveBeenCalled();
 const first=screen.getByText(label);
 view.rerender(<Results result={{...result}}/>);
 expect(screen.getByText(label)).toBe(first);
 fireEvent.click(screen.getByRole('button',{name:'Replay result'}));
 expect(unlock).toHaveBeenCalledOnce();
 expect(play).toHaveBeenLastCalledWith(cue);
 expect(screen.getByText(label)).not.toBe(first);
 fireEvent.click(screen.getByRole('button',{name:'Sound on'}));
 play.mockClear();
 fireEvent.click(screen.getByRole('button',{name:'Replay result'}));
 expect(play).not.toHaveBeenCalled();
 expect(screen.getByText(label)).toBeVisible();
});
it.each(['WIN','LOSS','DRAW'] as const)('shows authoritative %s and side by side final metrics',outcome=>{
 render(<Results result={{title:'Sample',outcome,players}}/>);
 expect(screen.getByRole('heading',{name:outcome})).toBeVisible();
 expect(screen.getByRole('region',{name:'How this duel was decided'})).toHaveTextContent(outcome==='WIN'?'You passed more hidden tests':'A detailed scoring explanation is unavailable');
 expect(screen.getByLabelText('Rating change +8')).toBeVisible();
 expect(screen.getByLabelText('Rating change -8')).toBeVisible();
 expect(screen.getByText('12.35 ms')).toBeVisible();
 expect(screen.getByText('1.25 s')).toBeVisible();
 expect(screen.getByText('2.00 s')).toBeVisible();
 expect(screen.getByRole('link',{name:'New match'})).toHaveAttribute('href','/');
 expect(screen.queryByText('Rematch invitations are not available yet.')).not.toBeInTheDocument();
});
it('does not invent missing historical metrics or rating changes',()=>{
 const p={username:'Ada',before:null,after:null,passed:null,total:null,cpu:null,submitted:null};
 render(<Results result={{title:'Legacy',outcome:'DRAW',players:[p,{...p,username:'Bob'}]} as DuelResult}/>);
 expect(screen.getAllByText('Rating not recorded')).toHaveLength(2);
 expect(screen.getAllByText('Not recorded')).toHaveLength(6);
 expect(screen.queryByText(/Tier unchanged|Tier changed from/)).not.toBeInTheDocument();
});
it.each(RATING_TIERS.slice(1))('shows both directions at the $name threshold without rounding into a tier',({name,minimum})=>{
 const previous=RATING_TIERS[RATING_TIERS.findIndex(t=>t.name===name)-1].name;
 render(<Results result={{title:'Boundary',outcome:'DRAW',players:[
  {...players[0],before:minimum-.1,after:minimum},
  {...players[1],before:minimum,after:minimum-.1},
 ]}}/>);
 expect(screen.getByText(`Tier changed from ${previous} to ${name}`)).toBeVisible();
 expect(screen.getByText(`Tier changed from ${name} to ${previous}`)).toBeVisible();
 expect(screen.getByText(name,{selector:'.badge'})).toBeVisible();
 expect(screen.getByText(previous,{selector:'.badge'})).toBeVisible();
});
it('labels unchanged tiers and explains saved duel precision',()=>{
 render(<Results result={{title:'Sample',outcome:'WIN',players}}/>);
 expect(screen.getAllByText('Tier unchanged')).toHaveLength(2);
 expect(screen.getAllByText('Bronze',{selector:'.badge'})).toHaveLength(2);
 expect(screen.getAllByText('Tier after this duel, based on full-precision MMR before display rounding.')).toHaveLength(2);
});

it('shows the saved completion instant in UTC across a date boundary',()=>{
 render(<Results result={{title:'Sample',outcome:'WIN',players,completedAt:'2026-11-07T01:15:00+03:00'}}/>);
 const date=screen.getByText('Nov 6, 2026, 22:15 UTC');
 expect(date).toHaveAttribute('datetime','2026-11-06T22:15:00.000Z');
 expect(screen.getByRole('region',{name:'Match outcome'})).toContainElement(date);
});
it.each([undefined,null,'invalid'])('handles historical completion dates safely (%s)',completedAt=>{
 const {container}=render(<Results result={{title:'Legacy',outcome:'DRAW',players,completedAt}}/>);
 expect(screen.getByText('Completion date unavailable')).toBeVisible();
 expect(container.querySelector('time')).toBeNull();
});

it('links to the completed problem with honest code and submission guidance',()=>{
 render(<Results matchId="duel/#" result={{title:'Sample',outcome:'WIN',players}}/>);
 const review=screen.getByRole('region',{name:'Learn from this duel'});
 expect(review).toHaveTextContent('problem statement and examples');
 expect(review).toHaveTextContent('Submissions are closed');
 expect(review).toHaveTextContent('reopening does not restore your submitted code');
 expect(screen.getByRole('link',{name:'Review problem'})).toHaveAttribute('href','/match/duel%2F%23');
});
it('omits problem review when no match identifier is available',()=>{
 render(<Results result={{title:'Legacy',outcome:'DRAW',players}}/>);
 expect(screen.queryByRole('region',{name:'Learn from this duel'})).not.toBeInTheDocument();
 expect(screen.queryByRole('link',{name:'Review problem'})).not.toBeInTheDocument();
});

it('distinguishes fallback scores from measured zero-pass attempts and missing history',()=>{
 const view=render(<Results result={{title:'Sample',outcome:'DRAW',players:[{...players[0],passed:0,submitted:null,cpu:1000}]}}/>);
 expect(screen.getByText('No judged submission')).toBeVisible();
 expect(screen.getByText('Fallback benchmark CPU')).toBeVisible();
 expect(screen.getByText(/rather than measured execution time/)).toBeVisible();
 expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
 expect(screen.getByText('1000.00 ms')).toBeVisible();
 view.rerender(<Results result={{title:'Sample',outcome:'DRAW',players:[{...players[0],passed:0,submitted:0}]}}/>);
 expect(screen.queryByText('No judged submission')).not.toBeInTheDocument();
 expect(screen.getByRole('progressbar')).toHaveAttribute('value','0');
 expect(screen.getByText('Median benchmark CPU')).toBeVisible();
 view.rerender(<Results result={{title:'Legacy',outcome:'DRAW',players:[{...players[0],passed:null,submitted:null,cpu:null}]}}/>);
 expect(screen.queryByText('No judged submission')).not.toBeInTheDocument();
 expect(screen.queryByText('Fallback benchmark CPU')).not.toBeInTheDocument();
});

it.each([
 {passed:-1,total:8}, {passed:9,total:8}, {passed:1.5,total:8},
 {passed:0,total:0}, {passed:1,total:null}, {passed:1,total:8.5},
 {passed:NaN,total:8}, {passed:1,total:Infinity},
 {passed:Number.MAX_SAFE_INTEGER+1,total:Number.MAX_SAFE_INTEGER+1},
])('withholds invalid saved correctness and recovers valid results %j',score=>{
 const result: DuelResult={title:'Saved duel',outcome:'WIN',players:[{...players[0],...score}]};
 const {rerender}=render(<Results result={result}/>);
 expect(screen.queryByRole('progressbar')).toBeNull();
 expect(screen.getByText('Test score unavailable')).toBeVisible();
 expect(screen.getByText('Unavailable',{exact:true})).toBeVisible();
 expect(screen.getByRole('heading',{name:'WIN'})).toBeVisible();
 expect(screen.getByText(/recorded match outcome above still applies/)).toBeVisible();
 rerender(<Results result={{...result,players:[{...result.players[0],submitted:null}]}}/>);
 expect(screen.queryByText('No judged submission')).toBeNull();
 expect(screen.queryByText('Fallback benchmark CPU')).toBeNull();
 for (const passed of [0,3,8]) {
  rerender(<Results result={{...result,players:[{...players[0],passed}]}}/>);
  expect(screen.getByRole('progressbar')).toHaveAttribute('value',String(passed));
  expect(screen.queryByText('Test score unavailable')).toBeNull();
  expect(screen.queryByText('Unavailable',{exact:true})).toBeNull();
 }
 rerender(<Results result={{...result,players:[{...players[0],passed:null,total:null}]}}/>);
 expect(screen.queryByRole('progressbar')).toBeNull();
 expect(screen.queryByText('Test score unavailable')).toBeNull();
 expect(screen.getAllByText('Not recorded').length).toBeGreaterThan(0);
});

it.each([-1, NaN, Infinity, -Infinity, undefined])('withholds invalid saved timing values %s and recovers valid times', value=>{
 const result:DuelResult={title:'Sample',outcome:'WIN',players:[{...players[0],cpu:value as number,submitted:value as number}]};
 const view=render(<Results result={result}/>);
 const panel=within(screen.getByRole('region',{name:'Your result'}));
 expect(scoreCell('Benchmark CPU',0)).toHaveTextContent(/^Unavailable$/);
 expect(scoreCell('Submitted after start',0)).toHaveTextContent('Unavailable');
 expect(panel.queryByRole('progressbar')).toBeNull();
 expect(panel.getByText('Submission history unavailable')).toBeVisible();
 expect(screen.getByRole('heading',{name:'WIN'})).toBeVisible();
 expect(screen.getByRole('region',{name:'Reading the comparison'})).toHaveTextContent('Invalid saved times are shown as unavailable; the recorded match outcome still applies.');
 view.rerender(<Results result={{...result,players:[{...players[0],cpu:0,submitted:0}]}}/>);
 expect(scoreCell('Benchmark CPU',0)).not.toHaveTextContent('Unavailable');
 expect(scoreCell('Submitted after start',0)).not.toHaveTextContent('Unavailable');
 expect(scoreCell('Benchmark CPU',0)).toHaveTextContent('0.00 ms');
 expect(scoreCell('Submitted after start',0)).toHaveTextContent('0.00 s');
 view.rerender(<Results result={{...result,players:[players[0]]}}/>);
 expect(scoreCell('Benchmark CPU',0)).toHaveTextContent('12.35 ms');
 expect(scoreCell('Submitted after start',0)).toHaveTextContent('1.25 s');
 view.rerender(<Results result={{...result,players:[{...players[0],passed:0,cpu:null,submitted:null}]}}/>);
 expect(scoreCell('Benchmark CPU',0)).toHaveTextContent(/^Not recorded$/);
 expect(scoreCell('Submitted after start',0)).toHaveTextContent('No submission');
});

it.each(['before','after'] as const)('reports corrupt %s ratings even when the other rating is missing',field=>{
 const other=field==='before'?'after':'before';
 const result={title:'Legacy',outcome:'DRAW' as const,players:[players[0]]};
 const view=render(<Results result={result}/>);
 for(const value of [-1,NaN,Infinity,-Infinity,undefined]) {
  view.rerender(<Results result={{...result,players:[{...players[0],[field]:value,[other]:null}]} as DuelResult}/>);
  expect(screen.getByText('Rating unavailable')).toBeVisible();
  expect(screen.queryByText('Rating not recorded')).not.toBeInTheDocument();
  expect(screen.queryByLabelText(/Rating change/)).not.toBeInTheDocument();
  expect(screen.queryByText(/Tier unchanged|Tier changed from/)).not.toBeInTheDocument();
  expect(screen.getByRole('heading',{name:'DRAW'})).toBeVisible();
 }
 view.rerender(<Results result={{...result,players:[{...players[0],[field]:0,[other]:null}]}}/>);
 expect(screen.getByText('Rating unavailable')).toBeVisible();
 expect(screen.queryByText('Rating not recorded')).not.toBeInTheDocument();
 view.rerender(<Results result={result}/>);
 expect(screen.getByLabelText('Rating change +8')).toBeVisible();
 expect(screen.queryByText('Rating not recorded')).not.toBeInTheDocument();
});

it.each([0,1])('withholds false no-submission guidance for player %s and recovers',index=>{
 const result:DuelResult={title:'Saved duel',outcome:'DRAW',players:players.map(p=>({...p,passed:8,cpu:10,submitted:1000}))};
 result.players[index].submitted=null;
 const view=render(<Results result={result}/>);
 const panel=within(screen.getByRole('region',{name:index===0?'Your result':'Opponent result'}));
 expect(panel.getByText('Submission history unavailable')).toBeVisible();
 expect(panel.queryByText('No judged submission')).toBeNull();
 expect(scoreCell('Submitted after start',index)).not.toHaveTextContent('No submission');
 expect(scoreCell('Benchmark CPU',index)).not.toHaveTextContent('Fallback benchmark CPU');
 expect(scoreCell('Submitted after start',index)).toHaveTextContent('Unavailable');
 expect(screen.getByRole('region',{name:'How this duel was decided'})).toHaveTextContent('explanation is unavailable');
 expect(screen.getByRole('heading',{name:'DRAW'})).toBeVisible();
 result.players[index].submitted=1000;
 view.rerender(<Results result={{...result}}/>);
 expect(panel.queryByText('Submission history unavailable')).toBeNull();
 expect(panel.getByText('All hidden tests passed')).toBeVisible();
 expect(screen.getByRole('region',{name:'How this duel was decided'})).toHaveTextContent('were all tied');
 result.players[index].submitted=null;
 result.players[index].passed=0;
 view.rerender(<Results result={{...result}}/>);
 expect(panel.getByText('No judged submission')).toBeVisible();
 expect(scoreCell('Benchmark CPU',index)).toHaveTextContent('Fallback benchmark CPU');
});

it.each([0,1])('withholds verdict cues for invalid submission history for player %s and recovers', index=>{
 const result:DuelResult={title:'Saved duel',outcome:'WIN',players:players.map(p=>({...p}))};
 const view=render(<Results result={result}/>);
 for (const submitted of [-1,NaN,Infinity,-Infinity,undefined,'1000']) {
  const corrupted={...result,players:result.players.map((p,i)=>i===index?{...p,submitted}:p)} as DuelResult;
  view.rerender(<Results result={corrupted}/>);
  const card=within(screen.getByRole('region',{name:index===0?'Your result':'Opponent result'}));
  expect(card.getByText('Submission history unavailable')).toBeVisible();
  expect(card.getByText(/saved submission time could not be verified/)).toBeVisible();
  expect(card.queryByRole('progressbar')).toBeNull();
  expect(card.queryByText(/^(All|Some|No) hidden tests passed$/)).toBeNull();
  expect(scoreCell('Hidden tests passed',index)).toHaveTextContent(`${players[index].passed} / 8`);
  expect(screen.getByText(/detailed scoring explanation is unavailable/)).toBeVisible();
  expect(screen.getByRole('heading',{name:'WIN'})).toBeVisible();
 }
 view.rerender(<Results result={result}/>);
 expect(screen.queryByText('Submission history unavailable')).toBeNull();
 expect(screen.getAllByRole('progressbar')).toHaveLength(2);
 expect(screen.getByText(/^You passed more hidden tests/)).toBeVisible();
});

it('links directly to a focusable comparison and hides the shortcut without players',()=>{
 const result:DuelResult={title:'Saved duel',outcome:'WIN',players};
 const view=render(<Results result={result}/>);
 expect(screen.getByRole('link',{name:'Compare players'})).toHaveAttribute('href','#player-comparison');
 expect(screen.getByRole('heading',{name:'Player comparison'})).toHaveAttribute('tabindex','-1');
 expect(screen.getByRole('heading',{name:'Player comparison'})).toHaveAttribute('id','player-comparison');
 view.rerender(<Results result={{...result,players:[]}}/>);
 expect(screen.queryByRole('link',{name:'Compare players'})).toBeNull();
 expect(screen.queryByRole('heading',{name:'Player comparison'})).toBeNull();
});

it.each([0,1])('distinguishes incomplete saved test pairs for participant %s and recovers',index=>{
 const result:DuelResult={title:'Saved duel',outcome:'WIN',players:players.map(p=>({...p}))};
 const view=render(<Results result={result}/>);
 const card=()=>within(screen.getByRole('region',{name:index===0?'Your result':'Opponent result'}));
 for(const total of [0,8,-1,NaN,Infinity,Number.MAX_SAFE_INTEGER+1,undefined,'8']) {
  const updated=result.players.map((p,i)=>i===index?{...p,passed:null,total}:p);
  view.rerender(<Results result={{...result,players:updated} as DuelResult}/>);
  expect(card().getByText('Test score unavailable')).toBeVisible();
  expect(scoreCell('Hidden tests passed',index)).toHaveTextContent('Unavailable');
  expect(card().queryByRole('progressbar')).toBeNull();
  expect(screen.getByRole('heading',{name:'WIN'})).toBeVisible();
  expect(screen.getByText(/detailed scoring explanation is unavailable/)).toBeVisible();
 }
 view.rerender(<Results result={{...result,players:result.players.map((p,i)=>i===index?{...p,passed:null,total:null}:p)}}/>);
 expect(card().queryByText('Test score unavailable')).toBeNull();
 expect(scoreCell('Hidden tests passed',index)).toHaveTextContent('Not recorded');
 expect(scoreCell('Submitted after start',index)).toHaveTextContent(index===0?'1.25 s':'2.00 s');
 view.rerender(<Results result={result}/>);
 expect(card().queryByText('Test score unavailable')).toBeNull();
 expect(card().getByRole('progressbar')).toBeVisible();
 expect(screen.getByText(/^You passed more hidden tests/)).toBeVisible();
});

it.each([0,1])('renders saved timing independently of missing test counts for participant %s',index=>{
 const result:DuelResult={title:'Saved duel',outcome:'WIN',players:players.map(p=>({...p}))};
 const view=render(<Results result={result}/>);
 const timing=()=>scoreCell('Submitted after start',index);
 for(const counts of [{passed:null,total:null},{passed:null,total:8},{passed:2,total:null},{passed:-1,total:8}]) {
  for(const [submitted,label] of [[0,'0.00 s'],[1250,'1.25 s'],[-1,'Unavailable'],[NaN,'Unavailable'],[undefined,'Unavailable'],['1250','Unavailable'],[null,counts.passed===null && counts.total===null?'Not recorded':'Unavailable']] as const) {
   view.rerender(<Results result={{...result,players:result.players.map((p,i)=>i===index?{...p,...counts,submitted}:p)} as DuelResult}/>);
   expect(timing()).toHaveTextContent(label);
   expect(screen.getByRole('heading',{name:'WIN'})).toBeVisible();
  }
 }
 view.rerender(<Results result={result}/>);
 expect(timing()).toHaveTextContent(index===0?'1.25 s':'2.00 s');
 expect(screen.getAllByRole('progressbar')).toHaveLength(2);
});

it.each([0,1])('explains invalid saved CPU for participant %s and recovers corrected history',index=>{
 const result:DuelResult={title:'Saved duel',outcome:'WIN',players:players.map(p=>({...p}))};
 const view=render(<Results result={result}/>);
 const card=within(screen.getByRole('region',{name:index===0?'Your result':'Opponent result'}));
 const other=within(screen.getByRole('region',{name:index===0?'Opponent result':'Your result'}));
 for(const cpu of [-1,NaN,Infinity,-Infinity,undefined,'12']) {
  view.rerender(<Results result={{...result,players:result.players.map((p,i)=>i===index?{...p,cpu}:p)} as DuelResult}/>);
  expect(card.getByText('Benchmark CPU unavailable')).toBeVisible();
  expect(card.getByText(/saved CPU time could not be verified/)).toHaveTextContent('cannot be used to compare execution speed');
  expect(card.getByText(/saved CPU time could not be verified/)).toHaveTextContent('recorded match outcome still applies');
  expect(other.queryByText('Benchmark CPU unavailable')).toBeNull();
  expect(card.getByRole('progressbar')).toBeVisible();
  expect(screen.getByRole('heading',{name:'WIN'})).toBeVisible();
 }
 for(const cpu of [null,0,12.345]) {
  view.rerender(<Results result={{...result,players:result.players.map((p,i)=>i===index?{...p,cpu}:p)}}/>);
  expect(card.queryByText('Benchmark CPU unavailable')).toBeNull();
  expect(scoreCell('Benchmark CPU',index)).toHaveTextContent(cpu===null?'Not recorded':`${cpu.toFixed(2)} ms`);
 }
});

it.each([0,1])('names saved progress by player through score recovery for participant %s',index=>{
 const result:DuelResult={title:'Saved duel',outcome:'DRAW',players:players.map(p=>({...p,passed:3}))};
 const view=render(<Results result={result}/>);
 for(const passed of [0,3,8]) {
  view.rerender(<Results result={{...result,players:result.players.map(p=>({...p,passed}))}}/>);
  for(const p of players) {
   const bar=screen.getByRole('progressbar',{name:`${p.username} Hidden-test progress ${passed} / 8 passed`});
   expect(bar).toHaveAttribute('aria-valuetext',`${passed} of 8 hidden tests passed`);
   expect(bar).toHaveAttribute('value',String(passed));
  }
 }
 for(const invalid of [{passed:-1},{total:0},{submitted:NaN},{submitted:null}]) {
  view.rerender(<Results result={{...result,players:result.players.map((p,i)=>i===index?{...p,...invalid}:p)}}/>);
  expect(within(screen.getByRole('region',{name:index===0?'Your result':'Opponent result'})).queryByRole('progressbar')).toBeNull();
  expect(screen.getByRole('progressbar',{name:`${players[1-index].username} Hidden-test progress 3 / 8 passed`})).toBeVisible();
 }
 view.rerender(<Results result={{...result,players:result.players.map(p=>({...p,username:p.username+' Updated'}))}}/>);
 for(const p of players) expect(screen.getByRole('progressbar',{name:`${p.username} Updated Hidden-test progress 3 / 8 passed`})).toBeVisible();
});
