import { readFileSync } from 'node:fs';
import { chromium, type Browser } from '@playwright/test';
import { act, render, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

const username = 'abcdefghijklmnopqrstuvwx';
const leaderboardSession = vi.hoisted(() => ({ active: false }));
const state = vi.hoisted(() => ({ signedIn: true, accountUnavailable: false, leaderboardUnavailable: false, leaderboardEmpty: false, leaderboardFull: false, profileUnavailable: false, profileEmpty: false, friendsUnavailable: false, friendsEmpty: false, homeUnavailable: false, homeOutcomes: false, homeHistoryEmpty: false, dailyEmpty: false }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => leaderboardSession.active ? { value: 'session' } : undefined }) }));
vi.mock('../src/lib/auth-server', () => ({ database: () => ({}), auth: { current: async () => { if (state.accountUnavailable) throw new Error('private'); return state.signedIn ? ({ id: '1', username: 'abcdefghijklmnopqrstuvwx', rating: 800 }) : null; } } }));
vi.mock('../src/lib/home', () => ({ loadHome: async () => { if (state.homeUnavailable) throw new Error('private'); return ({ streak: 0, daily: state.dailyEmpty ? null : { title: 'A'.repeat(120), topics: ['arrays', 'dynamic programming', 'T'.repeat(200)], examples: [{ args: ['X'.repeat(300)], expected: 1, explanation: 'Read the signal.' }], statement: 'B'.repeat(200), constraints: '1 <= n <= 100000\n' + 'C'.repeat(200), function_signature: `def solve_${'long_name_'.repeat(20)}(values: list[int]) -> list[int]:`, difficulty: 'easy' }, recent: state.homeHistoryEmpty ? [] : [...(state.homeOutcomes ? [{ id: 'loss', title: 'Lost duel', opponent: 'another_long_player_name', winner_id: '2' }, { id: 'draw', title: 'Drawn duel', opponent: 'another_long_player_name', winner_id: null }] : []), { id: '1', delta: 12.6, completed_at: new Date('2026-11-06T23:05:00Z'), title: 'C'.repeat(120), opponent: 'abcdefghijklmnopqrstuvwx', winner_id: '1' }] }); } }));
vi.mock('../src/lib/leaderboard', () => ({ loadLeaderboard: async () => {
  if (state.leaderboardUnavailable) throw new Error('unavailable');
  if (state.leaderboardEmpty) return [];
  const leader = { username: 'abcdefghijklmnopqrstuvwx', rating: 1234, score: 123, rank: 1 };
  if (!state.leaderboardFull) return [leader];
  const entries = [leader, ...Array.from({ length: 99 }, (_, index) => ({
    username: `Player${index + 2}`, rating: 1233 - index, score: 122 - index, rank: index + 2,
  }))];
  if (leaderboardSession.active) {
    entries[0].username = 'Rival';
    entries[49].username = username;
  }
  return entries;
} }));
vi.mock('../src/lib/profile', async importOriginal => ({ ...await importOriginal<typeof import('../src/lib/profile')>(), loadProfile: async () => { if (state.profileUnavailable) throw new Error('private'); if (state.profileEmpty) return {username, rating:800, peakRating:null, record:{wins:0,losses:0,draws:0},ratings:[],history:[]}; return ({ username: 'abcdefghijklmnopqrstuvwx', rating: 800, peakRating: 1632, record: { wins: 99999, losses: 99999, draws: 99999 }, ratings: [{ rating_before: 800, rating_after: 1234, completed_at: new Date('2026-11-01Z') }], history: [{ id: '1', opponent: 'abcdefghijklmnopqrstuvwx', title: 'D'.repeat(120), result: 'WIN', delta: 12, completed_at: new Date('2026-11-01Z') }] }); } }));
import { Arena } from '../src/components/arena';
import { Results } from '../src/components/results';
vi.mock('../src/lib/friends', () => ({ loadFriends: async () => { if (state.friendsUnavailable) throw new Error('private'); if (state.friendsEmpty) return []; return [{ username: 'abcdefghijklmnopqrstuvwx', rating: 999.75, status: 'pending', incoming: true }, { username: 'another_long_player_name', rating: 999.75, status: 'accepted', incoming: false }, { username: 'outgoing_long_player_name', rating: 999.75, status: 'pending', incoming: false }]; } }));
import Friends from '../src/app/friends/page';
import NotFound from '../src/app/not-found';
import Loading from '../src/app/loading';
import { Play } from '../src/components/play';

it.each([320, 1280])('distinguishes loading, delayed and offline marks with motion preferences at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 600 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(<Loading />)}`);
    const mark = page.locator('.page-loading-mark');
    expect(await mark.evaluate(el => getComputedStyle(el).animationName)).toBe('page-loading-spin');
    await page.getByRole('status').evaluate(el => el.setAttribute('data-loading-state', 'delayed'));
    expect(await mark.evaluate(el => getComputedStyle(el).borderTopColor)).toBe('rgb(255, 210, 138)');
    expect(await mark.evaluate(el => getComputedStyle(el).animationName)).toBe('page-loading-spin');
    await page.getByRole('status').evaluate(el => el.setAttribute('data-loading-state', 'offline'));
    expect(await mark.evaluate(el => getComputedStyle(el).animationName)).toBe('none');
    expect(await mark.evaluate(el => getComputedStyle(el).borderRadius)).toBe('4px');
    expect(await mark.evaluate(el => getComputedStyle(el, '::after').content)).toBe('""');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const state of ['loading', 'delayed', 'offline']) {
      await page.getByRole('status').evaluate((el, state) => el.setAttribute('data-loading-state', state), state);
      expect(await mark.evaluate(el => getComputedStyle(el).animationName)).toBe('none');
    }
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('keeps loading feedback and recovery keyboard accessible at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 600 }, reducedMotion: 'reduce' });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(<Loading />)}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await page.getByRole('status').innerText()).toContain('Loading page content');
    expect(await page.locator('.page-loading-mark').evaluate(el => getComputedStyle(el).animationName)).toBe('none');
    await page.keyboard.press('Tab');
    expect(await page.getByRole('link', { name: 'Skip to loading status' }).evaluate(el => document.activeElement === el)).toBe(true);
    await page.keyboard.press('Enter');
    expect(await page.getByRole('main').evaluate(el => document.activeElement === el)).toBe(true);
    await page.keyboard.press('Tab');
    const action = page.getByRole('link', { name: 'Back to arena' });
    expect(await action.evaluate(el => document.activeElement === el)).toBe(true);
    const bounds = (await action.boundingBox())!;
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
  } finally { await page.close(); }
});
import ErrorRecovery from '../src/app/error';
import GlobalError from '../src/app/global-error';
import Home from '../src/app/page';
import Profile from '../src/app/profile/[username]/page';
import Leaderboard from '../src/app/leaderboard/page';
import Account from '../src/app/account/page';
import ArenaPage from '../src/app/match/[id]/page';
vi.mock('../src/lib/arena', () => ({ loadArena: async () => { throw new Error('private'); } }));
import ResultsPage from '../src/app/match/[id]/results/page';
vi.mock('../src/lib/results', () => ({ loadResult: async () => { throw new Error('private'); } }));

let browser: Browser;
beforeAll(async () => { browser = await chromium.launch(); });
afterAll(async () => { await browser?.close(); });

it.each([375, 1280])('keeps estimated and elapsed waits distinct with and without history at %spx', async width => {
  const height = width === 1280 ? 800 : 667;
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
  class SearchSocket {
    static latest: SearchSocket;
    constructor() { SearchSocket.latest = this; }
    close() {}
    onmessage!: (event: { data: string }) => void;
  }
  vi.stubGlobal('WebSocket', SearchSocket);
  const view = render(<Play signedIn />);
  try {
    act(() => within(view.container).getByRole('button', { name: 'Play a duel' }).click());
    for (const waitEstimate of [undefined, { lowSeconds: 15, highSeconds: 35 }]) {
      act(() => SearchSocket.latest.onmessage({ data: JSON.stringify({
        type: 'queued', waitedSeconds: 8, ratingBand: 100, waitEstimate,
      }) }));
      await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style><main class="shell">${view.container.innerHTML}</main>`);
      const details = page.locator('.queue-stats');
      const elapsed = details.getByText('8s elapsed', { exact: true });
      const estimate = details.getByText(waitEstimate ? '15 seconds to 35 seconds' : 'Wait estimate unavailable', { exact: true });
      expect(await details.getByText('Estimated total wait').isVisible()).toBe(true);
      const elapsedBounds = (await elapsed.boundingBox())!;
      const estimateBounds = (await estimate.boundingBox())!;
      expect(estimateBounds.y).toBeGreaterThan(elapsedBounds.y + elapsedBounds.height);
      expect(estimateBounds.y + estimateBounds.height).toBeLessThanOrEqual(height);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.keyboard.press('Tab');
      expect(await page.getByRole('button', { name: 'Cancel search' }).evaluate(el => document.activeElement === el)).toBe(true);
    }
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
    await page.close();
  }
});

it.each([320, 1280])('shows hover and press feedback on recovery links at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 700 }, reducedMotion: 'reduce' });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(<NotFound />)}`);
    for (const [name, color] of [['Back to arena', 'rgb(152, 202, 101)'], ['Explore standings', 'rgb(61, 57, 53)']]) {
      const link = page.getByRole('link', { name });
      await link.hover();
      expect(await link.evaluate(el => getComputedStyle(el).backgroundColor)).toBe(color);
      await page.mouse.down();
      expect(await link.evaluate(el => getComputedStyle(el).transform)).toBe('matrix(1, 0, 0, 1, 0, 2)');
      await page.mouse.move(0, 0);
      await page.mouse.up();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { await page.close(); }
});

it.each([320, 375, 1280].flatMap(width => [false, true].map(root => ({ width, root }))))('keeps all recovery actions visible with connection guidance at $width px (root=$root)', async ({ width, root }) => {
  const height = width === 1280 ? 800 : 667;
  const page = await browser.newPage({ viewport: { width, height } });
  try {
    const view = root ? <GlobalError error={new Error('private')} retry={() => {}} /> : <ErrorRecovery error={new Error('private')} retry={() => {}} />;
    await page.setContent(`${root ? '' : `<style>${readFileSync('src/app/globals.css', 'utf8')}</style>`}${renderToStaticMarkup(view)}`);
    const status = page.getByRole('status');
    await status.evaluate(el => { el.innerHTML = '<p class="recovery-guidance"><strong></strong> <span></span></p>'; });
    const notice = status.locator('p');
    const retry = page.getByRole('button', { name: 'Try this page again' });
    const actions = [retry, page.getByRole('button', { name: 'Reload full page' }), page.getByRole('link', { name: 'Back to arena' }), page.getByRole('link', { name: 'Explore standings' })];
    await retry.focus();
    for (const state of ['offline', 'reconnected', 'offline']) {
      await status.evaluate((el, state) => {
        el.setAttribute('data-connection-state', state);
        const offline = state === 'offline';
        el.querySelector('strong')!.textContent = offline ? 'Browser offline.' : 'Browser back online.';
        el.querySelector('span')!.textContent = offline
          ? 'Reconnect before trying this page again. A live duel server clock continues while you are offline.'
          : 'Server availability is not yet confirmed. Try this page again when you are ready; reconnecting does not retry automatically.';
      }, state);
      const expected = state === 'offline' ? 'rgb(255, 210, 138)' : 'rgb(164, 210, 117)';
      expect(await notice.locator('strong').evaluate(el => getComputedStyle(el).color)).toBe(expected);
      expect(await notice.evaluate(el => getComputedStyle(el).borderLeftColor)).toBe(state === 'offline' ? expected : 'rgb(129, 182, 76)');
      expect(await retry.evaluate(el => document.activeElement === el)).toBe(true);
      expect(await page.evaluate(() => scrollY)).toBe(0);
      for (const action of actions) {
        const bounds = (await action.boundingBox())!;
        expect(bounds.y).toBeGreaterThanOrEqual(0);
        expect(bounds.height).toBeGreaterThanOrEqual(44);
        expect(bounds.y + bounds.height).toBeLessThanOrEqual(height);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    for (const action of actions.slice(1)) {
      await page.keyboard.press('Tab');
      expect(await action.evaluate(el => document.activeElement === el)).toBe(true);
    }
  } finally { await page.close(); }
});

const ladderViewports = [{ width: 320, height: 667 }, { width: 375, height: 667 }, { width: 1280, height: 800 }];
it.each(ladderViewports.flatMap(viewport => ["global", "weekly"].flatMap(period =>
  ["everyone", "friends"].map(scope => ({ ...viewport, period, scope }))
)))('shows the first ranked player on initial load at $width x $height ($period, $scope)', async ({ width, height, period, scope }) => {
  const page = await browser.newPage({ viewport: { width, height } });
  state.leaderboardFull = true;
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Leaderboard({ searchParams: Promise.resolve({ period, scope }) }))}`);
    const player = page.getByRole('link', { name: username, exact: true });
    const rank = page.getByRole('cell', { name: '#1', exact: true });
    expect(await page.evaluate(() => scrollY)).toBe(0);
    for (const target of [rank, player]) {
      const bounds = (await target.boundingBox())!;
      expect(bounds.y).toBeGreaterThanOrEqual(0);
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(height);
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    }
    expect(await page.getByRole('link', { name: period === 'weekly' ? 'Weekly climb' : 'Global rating' }).getAttribute('aria-current')).toBe('page');
    const scopeFilter = page.getByRole('link', { name: scope === 'friends' ? 'Friends' : 'Everyone', exact: true });
    expect(await scopeFilter.getAttribute('aria-current')).toBe('page');
    const periodGroup = page.getByRole('navigation', { name: 'Leaderboard period' });
    const playersGroup = page.getByRole('navigation', { name: 'Leaderboard players' });
    expect(await periodGroup.getByText('Period', { exact: true }).isVisible()).toBe(true);
    expect(await playersGroup.getByText('Players', { exact: true }).isVisible()).toBe(true);
    const periodBounds = (await periodGroup.boundingBox())!;
    const playersBounds = (await playersGroup.boundingBox())!;
    if (width === 1280) {
      expect(playersBounds.y).toBe(periodBounds.y);
      expect(playersBounds.x).toBeGreaterThan(periodBounds.x + periodBounds.width);
    } else {
      expect(playersBounds.y).toBeGreaterThan(periodBounds.y + periodBounds.height);
      expect(playersBounds.width).toBe(periodBounds.width);
    }
    await periodGroup.getByRole('link', { name: 'Global rating' }).focus();
    const filters = await periodGroup.getByRole('link').all();
    filters.push(...await playersGroup.getByRole('link').all());
    for (const [index, filter] of filters.entries()) {
      if (index > 0) await page.keyboard.press('Tab');
      expect(await filter.evaluate(el => document.activeElement === el)).toBe(true);
      expect((await filter.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await page.keyboard.press('Tab');
    if (scope === 'friends') {
      expect(await page.getByRole('link', { name: 'Your rank #1' }).evaluate(el => document.activeElement === el)).toBe(true);
      await page.keyboard.press('Tab');
    }
    expect(await player.evaluate(el => document.activeElement === el)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { state.leaderboardFull = false; await page.close(); }
});

it.each([375, 1280])('jumps to the signed-in player below the fold at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 667 } });
  leaderboardSession.active = true;
  state.leaderboardFull = true;
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Leaderboard({ searchParams: Promise.resolve({ period: 'weekly' }) }))}`);
    const jump = page.getByRole('link', { name: 'Your rank #50' });
    expect((await jump.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await jump.focus();
    await page.keyboard.press('Enter');
    const row = page.getByRole('row', { name: /#50/ });
    expect(await row.evaluate(el => el === document.activeElement)).toBe(true);
    expect(await row.getByText('You', { exact: true }).isVisible()).toBe(true);
    const bounds = (await row.boundingBox())!;
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(667);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally {
    leaderboardSession.active = false;
    state.leaderboardFull = false;
    await page.close();
  }
});

it.each([320, 375, 1280])('keeps root-layout recovery usable without app styles at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 600 } });
  try {
    await page.setContent(renderToStaticMarkup(<GlobalError error={new Error('private')} retry={() => {}} />));
    expect(await page.title()).toBe('Page recovery | CodeDuel');
    const retryBounds = (await page.getByRole('button', { name: 'Try this page again' }).boundingBox())!;
    expect(retryBounds.y).toBeGreaterThanOrEqual(0);
    expect(retryBounds.y + retryBounds.height).toBeLessThanOrEqual(600);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(38, 36, 33)');
    await page.keyboard.press('Tab');
    expect(await page.getByRole('link', {name: 'Skip to page recovery'}).evaluate(el => document.activeElement === el)).toBe(true);
    await page.keyboard.press('Enter');
    expect(await page.getByRole('main').evaluate(el => document.activeElement === el)).toBe(true);
    for (const action of [page.getByRole('button', {name: 'Try this page again'}), page.getByRole('button', {name: 'Reload full page'}), page.getByRole('link', {name: 'Back to arena'}), page.getByRole('link', {name: 'Explore standings'})]) {
      await page.keyboard.press('Tab');
      expect(await action.evaluate(el => document.activeElement === el)).toBe(true);
      const bounds = (await action.boundingBox())!;
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    }
  } finally { await page.close(); }
});

it.each([320, 375, 1280].flatMap(width => [ {width, interrupted: false}, {width, interrupted: true} ]))('keeps page recovery usable at $width px (interrupted: $interrupted)', async ({width, interrupted}) => {
  const page = await browser.newPage({ viewport: { width, height: 600 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(interrupted ? <ErrorRecovery error={new Error("private")} retry={() => {}} /> : <NotFound />)}`);
    if (interrupted) {
      const retryBounds = (await page.getByRole('button', { name: 'Try this page again' }).boundingBox())!;
      expect(retryBounds.y).toBeGreaterThanOrEqual(0);
      expect(retryBounds.y + retryBounds.height).toBeLessThanOrEqual(600);
    } else {
      const viewportHeight = width === 1280 ? 800 : 667;
      await page.setViewportSize({ width, height: viewportHeight });
      const guidance = page.locator('#unavailable-match-guidance');
      expect(await guidance.isVisible()).toBe(true);
      expect(await page.getByRole('link', {name: 'Back to arena'}).getAttribute('aria-describedby')).toBe(await guidance.getAttribute('id'));
      const bounds = (await guidance.boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
      for (const name of ['Back to arena', 'Explore standings']) {
        const action = (await page.getByRole('link', { name }).boundingBox())!;
        expect(action.y).toBeGreaterThanOrEqual(0);
        expect(action.y + action.height).toBeLessThanOrEqual(Math.min(viewportHeight, bounds.y));
      }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.getByRole('link', {name:'Skip to page recovery'}).evaluate(el => document.activeElement === el)).toBe(true);
    await page.keyboard.press('Enter');
    expect(await page.getByRole('main').evaluate(el => document.activeElement === el)).toBe(true);
    if (interrupted) {
      await page.keyboard.press('Tab');
      const retry = page.getByRole('button', {name:'Try this page again'});
      expect(await retry.evaluate(el => document.activeElement === el)).toBe(true);
      expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await page.keyboard.press('Tab');
      const reload = page.getByRole('button', {name:'Reload full page'});
      expect(await reload.evaluate(el => document.activeElement === el)).toBe(true);
      const bounds = (await reload.boundingBox())!;
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
      expect(await reload.getAttribute('aria-describedby')).toBeTruthy();
    }
    for (const name of ['Back to arena', 'Explore standings']) {
      await page.keyboard.press('Tab');
      const link = page.getByRole('link', {name});
      expect(await link.evaluate(el => document.activeElement === el)).toBe(true);
      const bounds = (await link.boundingBox())!;
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    }
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('jumps to friend sections with native keyboard focus at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 600 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Friends({searchParams:Promise.resolve({})}))}`);
    const ratings = page.locator('.friend-rating');
    expect(await ratings.count()).toBe(3);
    for (const rating of await ratings.all()) {
      expect(await rating.textContent()).toBe('1000 MMRBronze');
      expect(await rating.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect(await rating.evaluate(el => getComputedStyle(el).display)).toBe('flex');
    }
    const navigation = page.getByRole('navigation', {name:'Friend sections'});
    const invite = navigation.getByRole('link', {name:'Invite a player'});
    const inviteBounds = (await invite.boundingBox())!;
    expect(inviteBounds.height).toBeGreaterThanOrEqual(44);
    expect(inviteBounds.x + inviteBounds.width).toBeLessThanOrEqual(width);
    await invite.focus();
    await page.keyboard.press('Enter');
    expect(await page.getByRole('heading', {name:'Invite a player'}).evaluate(el => document.activeElement === el)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.getByRole('textbox', {name:'Player username'}).evaluate(el => document.activeElement === el)).toBe(true);
    const comparisons = page.locator('.friend-standings');
    expect(await comparisons.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    for (const link of await comparisons.getByRole('link').all()) {
      const bounds = (await link.boundingBox())!;
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    }
    const guide = page.locator('.friend-guide');
    expect(await guide.getByRole('heading', {name:'How your circle works'}).isVisible()).toBe(true);
    expect(await guide.locator('dt').count()).toBe(3);
    expect(await guide.evaluate(el => getComputedStyle(el).borderLeftWidth)).toBe('4px');
    expect(await guide.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    const columns = await guide.locator('dl').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').filter(track => parseFloat(track) > 0).length);
    expect(columns).toBe(width < 400 ? 1 : 3);
    for (const title of ['Incoming requests', 'Your friends', 'Sent requests']) {
      const link = navigation.getByRole('link', {name:`${title} 1`});
      const bounds = (await link.boundingBox())!;
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
      await link.focus();
      expect(await link.evaluate(el => getComputedStyle(el).outlineStyle)).not.toBe('none');
      await page.keyboard.press('Enter');
      const section = page.getByRole('region', {name:`${title} 1`});
      expect(await section.evaluate(el => document.activeElement === el)).toBe(true);
      expect(await section.evaluate(el => el.matches(':target'))).toBe(true);
      expect(await section.evaluate(el => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(0);
      await page.keyboard.press('Tab');
      expect(await section.getByRole('link').first().evaluate(el => document.activeElement === el)).toBe(true);
      if (title === 'Your friends') {
        expect(await section.getByRole('link', {name:'Compare friends ratings'}).evaluate(el => document.activeElement === el)).toBe(true);
        await page.keyboard.press('Tab');
        expect(await section.getByRole('link', {name:'Compare friends this week'}).evaluate(el => document.activeElement === el)).toBe(true);
      }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('exposes home friends navigation to keyboards and touch at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Home())}`);
    const friends = page.getByRole('link', { name: 'Friends', exact: true });
    expect(await friends.getAttribute('href')).toBe('/friends');
    const bounds = (await friends.boundingBox())!;
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    await page.getByRole('link', { name: 'Your profile', exact: true }).focus();
    await page.keyboard.press('Tab');
    expect(await friends.evaluate(el => el === document.activeElement)).toBe(true);
    expect(await friends.evaluate(el => getComputedStyle(el).outlineStyle)).not.toBe('none');
    await page.keyboard.press('Tab');
    expect(await page.getByRole('link', { name: `Account: ${username}` }).evaluate(el => el === document.activeElement)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('opens the rating tier guide with the keyboard at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Profile({params:Promise.resolve({username})}))}`);
    const summary = page.locator('.tier-guide summary');
    const list = page.getByRole('list', {name:'Rating tier thresholds'});
    expect(await list.isVisible()).toBe(false);
    expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await summary.focus();
    await page.keyboard.press('Enter');
    expect(await list.isVisible()).toBe(true);
    expect(await list.locator('li').count()).toBe(6);
    expect(await list.locator('.tier-guide-current').textContent()).toBe('Bronze0+ MMRCurrent tier');
    for (const row of await list.locator('li').all()) {
      const bounds = (await row.boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.keyboard.press('Space');
    expect(await list.isVisible()).toBe(false);
    await page.keyboard.press('Tab');
    expect(await page.locator('.profile-duels a').evaluate(el => el === document.activeElement)).toBe(true);
  } finally { await page.close(); }
});

it.each([320, 375, 767, 768, 1280])('fits friend ratings and keyboard actions beside each profile at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Friends({ searchParams: Promise.resolve({}) }))}`);
    const links = page.locator('.friend-list h3 a');
    expect(await links.count()).toBe(3);
    const expectedActions = [['Accept', 'Decline'], ['Remove friend'], ['Cancel request']];
    for (const [index, row] of (await page.locator('.friend-row').all()).entries()) {
      const link = row.getByRole('link');
      const rating = row.locator('.friend-rating');
      const actions = row.getByRole('form');
      expect(await rating.innerText()).toMatch(/1000 MMR\s+Bronze/);
      const [profileBounds, ratingBounds, actionBounds] = await Promise.all([link.boundingBox(), rating.boundingBox(), actions.boundingBox()]);
      if (width < 768) {
        expect(ratingBounds!.y).toBeGreaterThanOrEqual(profileBounds!.y + profileBounds!.height);
        expect(actionBounds!.y).toBeGreaterThanOrEqual(ratingBounds!.y + ratingBounds!.height);
      } else {
        expect(ratingBounds!.x).toBeGreaterThanOrEqual(profileBounds!.x + profileBounds!.width);
        expect(actionBounds!.x).toBeGreaterThanOrEqual(ratingBounds!.x + ratingBounds!.width);
        expect(actionBounds!.y + actionBounds!.height / 2).toBeCloseTo(profileBounds!.y + profileBounds!.height / 2, 0);
      }
      expect(await link.getAttribute('aria-label')).toBe(`View ${await link.textContent()}'s profile`);
      expect(await link.getAttribute('href')).toBe(`/profile/${await link.textContent()}`);
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(await link.evaluate(el => getComputedStyle(el).textDecorationLine)).toContain('underline');
      await link.focus();
      expect(await link.evaluate(el => el === document.activeElement)).toBe(true);
      for (const label of expectedActions[index]) {
        const button = actions.getByRole('button', { name: `${label}: ${await link.textContent()}`, exact: true });
        const bounds = (await button.boundingBox())!;
        expect(bounds.height).toBeGreaterThanOrEqual(44);
        expect(bounds.x).toBeGreaterThanOrEqual(0);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
        await page.keyboard.press('Tab');
        expect(await button.evaluate(el => el === document.activeElement)).toBe(true);
      }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { await page.close(); }
});

it.each([320, 375, 600, 601, 1280])('fits weekly rank, player, rating and gain in each row at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Leaderboard({ searchParams: Promise.resolve({ period: 'weekly' }) }))}`);
    const table = page.getByRole('table', { name: 'Weekly climb standings' });
    expect(await table.getByRole('columnheader', { name: 'Weekly gain' }).count()).toBe(1);
    expect(await table.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    const change = page.getByRole('cell', { name: '+123 MMR Rounded gain', exact: true });
    expect(await change.isVisible()).toBe(true);
    expect(await change.evaluate(el => getComputedStyle(el).color)).toBe('rgb(164, 210, 117)');
    expect(await change.locator('small').evaluate(el => getComputedStyle(el).display)).toBe('block');
    const row = table.getByRole('row').filter({ hasText: username });
    const medal = row.getByText('#1', { exact: true });
    expect(await medal.evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(73, 56, 31)');
    const rating = row.getByRole('cell').filter({ hasText: '1234 MMR' });
    expect(await rating.count()).toBe(1);
    const header = row.getByRole('rowheader', { name: username, exact: true });
    for (const target of [row.getByRole('cell', { name: '#1' }), header, rating, change]) {
      const bounds = (await target.boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    }
    expect(await rating.getByText('Current rating').isVisible()).toBe(width <= 600);
    expect(await change.getByText('Weekly gain').isVisible()).toBe(width <= 600);
    if (width <= 600) {
      expect((await rating.boundingBox())!.y).toBeGreaterThan((await header.boundingBox())!.y);
      expect((await change.boundingBox())!.y).toBe((await rating.boundingBox())!.y);
    } else {
      expect((await rating.boundingBox())!.y).toBe((await header.boundingBox())!.y);
    }
    await page.getByRole('link', { name: 'Friends', exact: true }).focus();
    await page.keyboard.press('Tab');
    const player = page.locator('.standings-player');
    expect(await player.evaluate(el => el === document.activeElement)).toBe(true);
    expect((await player.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await player.evaluate(el => getComputedStyle(el).textDecorationLine)).toContain('underline');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('distinguishes result rating directions with contained labels at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    const player = { username, before: 800, after: 808, passed: 8, total: 8, cpu: 1, submitted: 1000 };
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(<Results result={{ title: 'Sample', outcome: 'DRAW', players: [player, {...player, username:'Rival', after:792}, {...player, username:'Third', after:800}] }}/>)}`);
    const colors = [];
    for (const direction of ['gain', 'loss', 'unchanged']) {
      const badge = page.locator(`.rating-change--${direction}`);
      colors.push(await badge.evaluate(el => getComputedStyle(el).color));
      const box = (await badge.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(await badge.locator('small').isVisible()).toBe(true);
    }
    expect(new Set(colors).size).toBe(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { await page.close(); }
});

it.each([{ width: 375, height: 667 }, { width: 1280, height: 800 }])(
  'keeps the outcome, viewer MMR change and New match above the fold at $width x $height',
  async viewport => {
    const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
    try {
      const player = { username, before: 800, after: 808, passed: 8, total: 8, cpu: 1, submitted: 1000 };
      const result = {
        title: 'X'.repeat(150), completedAt: '2026-11-06T23:45:00Z', outcome: 'WIN' as const,
        players: [player, { ...player, username: 'Rival', after: 792 }],
      };
      await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(<Results result={result} matchId="match-id" />)}`);
      const banner = page.getByRole('region', { name: 'Match outcome' });
      const change = banner.locator('[aria-label="Rating change +8"]');
      const newMatch = banner.getByRole('link', { name: 'New match' });
      for (const target of [banner.getByRole('heading', { name: 'WIN' }), change, newMatch]) {
        await expect.poll(() => target.isVisible()).toBe(true);
        const bounds = (await target.boundingBox())!;
        expect(bounds.x).toBeGreaterThanOrEqual(0);
        expect(bounds.y).toBeGreaterThanOrEqual(0);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
        expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height);
      }
      expect((await newMatch.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(await change.evaluate(el => getComputedStyle(el).animationName)).toBe('none');
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      expect(await change.evaluate(el => getComputedStyle(el).animationName)).toBe('rating-arrive');
    } finally { await page.close(); }
  },
);

it.each([320, 1280])('distinguishes final full, partial and zero-pass scores visibly at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    for (const passed of [0, 5, 8]) {
      const player = { username, before: 800, after: 800, passed, total: 8, cpu: 1, submitted: 1000 };
      await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(<Results result={{title:'Sample',outcome:'DRAW',players:[player]}}/>)}`);
      const badge = page.locator('.result-correctness-badge');
      await page.getByText('Reading the comparison', { exact: true }).click();
      for (const selector of ['.result-metrics-guide dd', '.result-metrics-details > p:last-child', '.result-correctness label span', '.result-correctness p', '.result-tier small']) {
        const detail = page.locator(selector).first();
        expect(await detail.isVisible()).toBe(true);
        expect(await detail.evaluate(el => getComputedStyle(el).color)).toBe('rgb(196, 190, 181)');
      }
      expect(await badge.textContent()).toBe(passed===8?'All hidden tests passed':passed===0?'No hidden tests passed':'Some hidden tests passed');
      expect(await badge.isVisible()).toBe(true);
      const color = passed===8?'rgb(164, 210, 117)':passed===0?'rgb(255, 170, 163)':'rgb(229, 181, 103)';
      expect(await badge.evaluate(el=>getComputedStyle(el).color)).toBe(color);
      expect(await page.getByRole('progressbar').evaluate(el=>getComputedStyle(el).accentColor)).toBe(color);
      const box = (await badge.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x+box.width).toBeLessThanOrEqual(width);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('supports results skip navigation and player touch targets at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    const player = { username, before: 999.9, after: 1000, passed: 8, total: 8, cpu: 1, submitted: 1000 };
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(<Results result={{ title: 'Sample', completedAt: '2026-11-06T23:45:00Z', outcome: 'WIN', players: [player, { ...player, username: 'another_long_player_name' }] }}/>)}`);
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to results' });
    expect(await skip.evaluate(el => el === document.activeElement)).toBe(true);
    expect((await skip.boundingBox())!.y).toBeGreaterThanOrEqual(0);
    await page.keyboard.press('Enter');
    expect(await page.getByRole('main').evaluate(el => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.getByRole('link', { name: 'New match' }).evaluate(el => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.getByRole('link', { name: 'Compare players' }).evaluate(el => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    const timestamp = page.locator('.result-banner time');
    expect(await timestamp.getAttribute('datetime')).toBe('2026-11-06T23:45:00.000Z');
    const dateBox = (await timestamp.boundingBox())!;
    expect(dateBox.x).toBeGreaterThanOrEqual(0);
    expect(dateBox.x + dateBox.width).toBeLessThanOrEqual(width);
    const links = page.locator('.result-player h2 a');
    expect(await page.getByRole('progressbar').count()).toBe(2);
    for (const meter of await page.getByRole('progressbar').all()) {
      expect(await meter.getAttribute('aria-valuetext')).toBe('8 of 8 hidden tests passed');
      const box = (await meter.boundingBox())!;
      expect(box.width).toBeGreaterThan(100);
      expect(box.height).toBeGreaterThanOrEqual(14);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
    const guide = page.getByRole('region', { name: 'Reading the comparison' });
    expect(await guide.isVisible()).toBe(true);
    const disclosure = guide.locator('details');
    const toggle = guide.locator('summary');
    expect(await toggle.evaluate(el => el === document.activeElement)).toBe(true);
    expect(await disclosure.getAttribute('open')).toBeNull();
    expect(await guide.locator('dl').isVisible()).toBe(false);
    expect((await toggle.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Enter');
    expect(await disclosure.getAttribute('open')).not.toBeNull();
    expect(await guide.locator('dl').isVisible()).toBe(true);
    for (const metric of await guide.locator('dl > div').all()) {
      const box = (await metric.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(await metric.evaluate(el => getComputedStyle(el).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
    }
    expect(await page.locator('.result-tier .badge').allTextContents()).toEqual(['Silver', 'Silver']);
    expect(await page.getByText('Tier changed from Bronze to Silver').count()).toBe(2);
    for (const panel of await page.locator('.result-tier').all()) {
      expect(await panel.evaluate(el => getComputedStyle(el).borderTopStyle)).toBe('solid');
      const box = (await panel.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
    await page.keyboard.press('Space');
    expect(await disclosure.getAttribute('open')).toBeNull();
    await page.keyboard.press('Tab');
    expect(await links.first().evaluate(el => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await links.last().evaluate(el => el === document.activeElement)).toBe(true);
    for (const link of await links.all()) {
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(await link.evaluate(el => getComputedStyle(el).textDecorationLine)).toContain('underline');
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { await page.close(); }
});

it.each([true, false])('keeps empty friends standings actions usable on phones (signed in: %s)', async signedIn => {
  state.signedIn = signedIn;
  state.leaderboardEmpty = true;
  const page = await browser.newPage({ viewport: { width: 320, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Leaderboard({ searchParams: Promise.resolve({ period: 'weekly', scope: 'friends' }) }))}`);
    const actions = page.locator('.ladder-empty-actions a');
    expect(await actions.count()).toBe(2);
    for (const action of await actions.all()) {
      const bounds = (await action.boundingBox())!;
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
    }
    await actions.first().focus();
    expect(await actions.first().evaluate(el => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await actions.last().evaluate(el => el === document.activeElement)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  } finally { state.signedIn = true; state.leaderboardEmpty = false; await page.close(); }
});

it.each([320, 1280].flatMap(width => [true, false].map(signedIn => ({ width, signedIn }))))(
  'fits the empty daily challenge at $width px (signed in: $signedIn)', async ({ width, signedIn }) => {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    state.signedIn = signedIn;
    state.dailyEmpty = true;
    try {
      await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Home())}`);
      const empty = page.getByRole('region', { name: 'No daily challenge yet' });
      expect(await empty.getByText(/first validated problems are published/).isVisible()).toBe(true);
      expect(await empty.evaluate(el => getComputedStyle(el).borderStyle)).toBe('dashed');
      expect(await empty.evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(await empty.evaluate(el => el.clientWidth));
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect(await page.getByRole('link', { name: 'Jump to daily challenge' }).count()).toBe(0);
    } finally {
      state.signedIn = true;
      state.dailyEmpty = false;
      await page.close();
    }
  },
);

it.each([320, 375, 1280])('opens daily challenge statements with the keyboard at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Home())}`);
    const difficulty = page.locator('.daily-challenge .problem-heading .problem-difficulty');
    expect(await difficulty.innerText()).toContain('Easy');
    const difficultyBounds = (await difficulty.boundingBox())!;
    expect(difficultyBounds.x).toBeGreaterThanOrEqual(0);
    expect(difficultyBounds.x + difficultyBounds.width).toBeLessThanOrEqual(width);
    const topics = page.getByRole('list', { name: 'Daily challenge topics' });
    expect(await topics.isVisible()).toBe(true);
    expect(await topics.locator('li').count()).toBe(3);
    expect(await topics.evaluate(el => getComputedStyle(el).flexWrap)).toBe('wrap');
    const summary = page.locator('.daily-statement > summary');
    const statement = page.locator('.daily-statement > div');
    expect(await statement.isVisible()).toBe(false);
    expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await summary.focus();
    await page.keyboard.press('Enter');
    expect(await statement.isVisible()).toBe(true);
    const constraints = page.getByRole('region', { name: 'Input constraints' });
    expect(await constraints.isVisible()).toBe(true);
    expect(await constraints.evaluate(el => getComputedStyle(el).borderTopWidth)).toBe('1px');
    expect(await constraints.locator('.daily-constraints-text').evaluate(el => getComputedStyle(el).whiteSpace)).toBe('pre-wrap');
    expect(await constraints.locator('.daily-constraints-text').textContent()).toBe('1 <= n <= 100000\n' + 'C'.repeat(200));
    const bounds = (await constraints.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    expect(await page.locator('.daily-statement').getAttribute('open')).not.toBeNull();
    expect(await statement.evaluate(el => getComputedStyle(el).whiteSpace)).toBe('pre-wrap');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const input = page.getByRole('region', { name: 'Example 1 input', exact: true });
    const output = page.getByRole('region', { name: 'Example 1 expected output', exact: true });
    expect(await input.isVisible()).toBe(true);
    const inputBounds = (await input.boundingBox())!;
    const outputBounds = (await output.boundingBox())!;
    if (width === 1280) {
      expect(inputBounds.y).toBe(outputBounds.y);
      expect(inputBounds.x + inputBounds.width).toBeLessThan(outputBounds.x);
    } else {
      expect(inputBounds.x).toBe(outputBounds.x);
      expect(inputBounds.y + inputBounds.height).toBeLessThan(outputBounds.y);
    }
    expect(await input.evaluate(el => getComputedStyle(el).overflowX)).toBe('auto');
    await input.focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => input.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
    await page.keyboard.press('Tab');
    expect(await output.evaluate(el => el === document.activeElement)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await summary.focus();
    await page.keyboard.press('Space');
    expect(await statement.isVisible()).toBe(false);
  } finally { await page.close(); }
});

it('makes recent duel results and opponents keyboard accessible on narrow phones', async () => {
  const page = await browser.newPage({ viewport: { width: 320, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Home())}`);
    const results = page.locator('.recent-duel-result');
    const opponent = page.locator('.recent-duel-opponent');
    expect(await results.getAttribute('href')).toBe('/match/1/results');
    expect(await opponent.getAttribute('href')).toBe(`/profile/${username}`);
    for (const link of [results, opponent]) {
      const bounds = (await link.boundingBox())!;
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
    }
    await results.focus();
    expect(await results.evaluate(el => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await opponent.evaluate(el => el === document.activeElement)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  } finally { await page.close(); }
});

it.each([320, 1280])('shows readable password overflow cues at %ipx', async width => {
  state.signedIn = false;
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Account({ searchParams: Promise.resolve({}) }))}`);
    for (const budget of await page.locator('.password-budget').all()) {
      expect(await budget.locator('.password-budget-capacity').textContent()).toBe('256 bytes remaining');
      // Fixture markup has no React handlers; component tests cover value transitions.
      await budget.evaluate(element => {
        element.setAttribute('data-over-limit', 'true');
        element.querySelector('strong')!.textContent = '260 / 256 bytes';
        element.querySelector('.password-budget-capacity')!.textContent = '4 bytes over limit';
      });
      expect(await budget.evaluate(el => getComputedStyle(el).borderTopColor)).toBe('rgb(255, 170, 163)');
      const capacity = budget.locator('.password-budget-capacity');
      expect(await capacity.evaluate(el => getComputedStyle(el).color)).toBe('rgb(255, 170, 163)');
      const bounds = (await capacity.boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { state.signedIn = true; await page.close(); }
});

it.each([320, 1280])('distinguishes invalid account fields and preserves keyboard focus at %ipx', async width => {
  state.signedIn = false;
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Account({ searchParams: Promise.resolve({}) }))}`);
    for (const input of await page.locator('input[name="username"], input[name="password"]').all()) {
      const original = await input.evaluate(el => getComputedStyle(el).borderTopColor);
      // Component tests cover validation transitions; this fixture verifies their visual states.
      await input.evaluate(el => el.setAttribute('aria-invalid', 'true'));
      expect(await input.evaluate(el => getComputedStyle(el).borderTopColor)).toBe('rgb(255, 170, 163)');
      await input.focus();
      expect(await input.evaluate(el => getComputedStyle(el).outlineStyle)).toBe('solid');
      expect(await input.evaluate(el => getComputedStyle(el).outlineWidth)).toBe('3px');
      await input.evaluate(el => el.removeAttribute('aria-invalid'));
      expect(await input.evaluate(el => getComputedStyle(el).borderTopColor)).toBe(original);
    }
    for (const message of await page.locator('.password-validation, .field-validation').all()) {
      expect(await message.isVisible()).toBe(false);
      await message.evaluate(el => { el.textContent = 'Check this field and try again.'; });
      expect(await message.isVisible()).toBe(true);
      expect(await message.evaluate(el => getComputedStyle(el).color)).toBe('rgb(255, 170, 163)');
      expect(await message.evaluate(el => getComputedStyle(el).borderLeftColor)).toBe('rgb(255, 170, 163)');
      await message.evaluate(el => { el.textContent = ''; });
      expect(await message.isVisible()).toBe(false);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { state.signedIn = true; await page.close(); }
}, 15000);

it('keeps populated password guidance within the phone account layout', async () => {
  state.signedIn = false;
  const page = await browser.newPage({ viewport: { width: 320, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Account({ searchParams: Promise.resolve({}) }))}`);
    // Static markup has no React handlers; populate the status regions for layout coverage.
    await page.locator('.password-caps-lock').evaluateAll(elements => elements.forEach(element => {
      element.textContent = 'Caps Lock is on. Passwords are case-sensitive.';
    }));
    await page.locator('.password-validation').evaluateAll(elements => elements.forEach(element => {
      element.textContent = 'Use at least 12 characters.';
    }));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    for (const budget of await page.locator('.password-budget').all()) {
      expect(await budget.textContent()).toContain('0 / 256 bytes');
      expect(await budget.evaluate(el => getComputedStyle(el).borderTopStyle)).toBe('solid');
      const bounds = (await budget.boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
    }
    for (const warning of await page.locator('.password-caps-lock').all()) {
      expect(await warning.isVisible()).toBe(true);
      const bounds = (await warning.boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
    }
    const password = page.getByLabel('Password', { exact: true }).first();
    await password.focus();
    await page.keyboard.press('Tab');
    expect(await page.getByRole('button', { name: 'Show sign-in password' }).evaluate(el => el === document.activeElement)).toBe(true);
  } finally { state.signedIn = true; await page.close(); }
});

it('keeps account recovery visible and keyboard accessible on phones', async () => {
  state.accountUnavailable = true;
  const page = await browser.newPage({ viewport: { width: 320, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Account({ searchParams: Promise.resolve({}) }))}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    expect(await page.getByRole('alert').isVisible()).toBe(true);
    expect(await page.locator('form').count()).toBe(0);
    const retry = page.getByRole('link', { name: 'Retry account' });
    expect(await retry.getAttribute('href')).toBe('/account');
    await retry.focus();
    expect(await retry.evaluate(el => el === document.activeElement)).toBe(true);
    expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Tab');
    expect(await page.getByRole('link', { name: 'Back to arena' }).evaluate(el => el === document.activeElement)).toBe(true);
  } finally { state.accountUnavailable = false; await page.close(); }
});

it('keeps duel recovery actions visible and keyboard accessible on phones', async () => {
  const page = await browser.newPage({ viewport: { width: 320, height: 900 } });
  try {
    const content = await ArenaPage({ params: Promise.resolve({ id: 'match-id' }) });
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(content)}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    expect(await page.getByRole('alert').isVisible()).toBe(true);
    const retry = page.getByRole('link', { name: 'Retry duel' });
    expect(await retry.getAttribute('href')).toBe('/match/match-id');
    await retry.focus();
    expect(await retry.evaluate(el => el === document.activeElement)).toBe(true);
    expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Tab');
    expect(await page.getByRole('link', { name: 'Back to arena' }).evaluate(el => el === document.activeElement)).toBe(true);
  } finally { await page.close(); }
});

it('keeps results recovery actions visible and keyboard accessible on phones', async () => {
  const page = await browser.newPage({ viewport: { width: 320, height: 900 } });
  try {
    const content = await ResultsPage({ params: Promise.resolve({ id: 'match-id' }) });
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(content)}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    expect(await page.getByRole('alert').isVisible()).toBe(true);
    const retry = page.getByRole('link', { name: 'Retry results' });
    expect(await retry.getAttribute('href')).toBe('/match/match-id/results');
    await retry.focus();
    expect(await retry.evaluate(el => el === document.activeElement)).toBe(true);
    expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Tab');
    expect(await page.getByRole('link', { name: 'Back to arena' }).evaluate(el => el === document.activeElement)).toBe(true);
  } finally { await page.close(); }
});

it.each([[320, 667], [1280, 800]])('keeps dashboard recovery in the first viewport at %spx', async (width, height) => {
  state.homeUnavailable = true;
  const page = await browser.newPage({ viewport: { width, height } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Home())}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(await page.getByRole('alert').isVisible()).toBe(true);
    const retry = page.getByRole('link', { name: 'Retry dashboard' });
    const bounds = (await retry.boundingBox())!;
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(height);
    await retry.focus();
    expect(await retry.evaluate(el => el === document.activeElement)).toBe(true);
    expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Tab');
    expect(await page.getByRole('link', { name: 'View leaderboard' }).evaluate(el => el === document.activeElement)).toBe(true);
  } finally { state.homeUnavailable = false; await page.close(); }
});

it('keeps leaderboard recovery actions visible and keyboard accessible on phones', async () => {
  state.leaderboardUnavailable = true;
  const page = await browser.newPage({ viewport: { width: 320, height: 900 } });
  try {
    const content = await Leaderboard({ searchParams: Promise.resolve({ period: 'weekly' }) });
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(content)}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    expect(await page.getByRole('alert').isVisible()).toBe(true);
    const retry = page.getByRole('link', { name: 'Retry standings' });
    await retry.focus();
    expect(await retry.evaluate(el => el === document.activeElement)).toBe(true);
    expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Tab');
    expect(await page.getByRole('link', { name: 'Back to arena' }).evaluate(el => el === document.activeElement)).toBe(true);
  } finally { state.leaderboardUnavailable = false; await page.close(); }
});

it('keeps profile recovery actions visible and keyboard accessible on phones', async () => {
  state.profileUnavailable = true;
  const page = await browser.newPage({ viewport: { width: 320, height: 900 } });
  try {
    const content = await Profile({ params: Promise.resolve({ username }) });
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(content)}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    expect(await page.getByRole('alert').isVisible()).toBe(true);
    const retry = page.getByRole('link', { name: 'Retry profile' });
    await retry.focus();
    expect(await retry.evaluate(el => el === document.activeElement)).toBe(true);
    expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Tab');
    expect(await page.getByRole('link', { name: 'Back to arena' }).evaluate(el => el === document.activeElement)).toBe(true);
  } finally { state.profileUnavailable = false; await page.close(); }
});

it('keeps friends recovery actions visible and keyboard accessible on phones', async () => {
  state.friendsUnavailable = true;
  const page = await browser.newPage({ viewport: { width: 320, height: 900 } });
  try {
    const content = await Friends({ searchParams: Promise.resolve({}) });
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(content)}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    expect(await page.getByRole('alert').isVisible()).toBe(true);
    const retry = page.getByRole('link', { name: 'Retry friends' });
    await retry.focus();
    expect(await retry.evaluate(el => el === document.activeElement)).toBe(true);
    expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Tab');
    expect(await page.getByRole('link', { name: 'Back to arena' }).evaluate(el => el === document.activeElement)).toBe(true);
  } finally { state.friendsUnavailable = false; await page.close(); }
});

it('keeps populated pages within phone, tablet and desktop viewports', async () => {
  const pages = [<Results key="results" result={{title:'X'.repeat(150),outcome:'WIN',players:[{username,before:800,after:808,passed:8,total:8,cpu:1,submitted:1000},{username:'another_long_player_name',before:800,after:792,passed:0,total:8,cpu:1000,submitted:null}]}}/>, await Friends({ searchParams: Promise.resolve({}) }), await Home(), await Profile({ params: Promise.resolve({ username }) }), await Leaderboard({ searchParams: Promise.resolve({ period: 'weekly' }) }), await Account({ searchParams: Promise.resolve({}) })];
  state.signedIn = false;
  pages.push(await Account({ searchParams: Promise.resolve({}) }), await Home());
  const css = readFileSync('src/app/globals.css', 'utf8');
  const page = await browser.newPage();
  try {
    for (const width of [320, 375, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      for (const content of pages) {
        await page.setContent(`<style>${css}</style>${renderToStaticMarkup(content)}`);
        expect(await page.evaluate(() => document.documentElement.scrollWidth), `page overflow at ${width}px`).toBeLessThanOrEqual(width);
        for (const button of await page.locator('.button, .site-header a').all()) {
          expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        }
      }
    }
  } finally { await page.close(); }
}, 30000);

it('keeps feedback readable on phones and disables cue motion when requested', async () => {
  const page = await browser.newPage({ viewport: { width: 320, height: 600 } });
  try {
    const css = readFileSync('src/app/globals.css', 'utf8');
    await page.setContent(`<style>${css}</style><div class="duel-feedback"><button class="button">Sound off</button><span class="duel-feedback-status"><span class="duel-cue duel-cue--win">Victory</span></span></div>`);
    expect(await page.locator('.duel-cue').evaluate(el => getComputedStyle(el).animationName)).toBe('cue-arrival');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await page.locator('.duel-cue').evaluate(el => getComputedStyle(el).animationName)).toBe('none');
    expect(await page.locator('.duel-cue').isVisible()).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  } finally { await page.close(); }
});

it('animates rating changes and respects reduced motion', async()=>{
 const page=await browser.newPage();
 try {
  await page.setContent(`<style>${readFileSync('src/app/globals.css','utf8')}</style><span class="rating-change">+8</span>`);
  expect(await page.locator('.rating-change').evaluate(el=>getComputedStyle(el).animationName)).toBe('rating-arrive');
  await page.emulateMedia({reducedMotion:'reduce'});
  expect(await page.locator('.rating-change').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
 } finally {await page.close();}
});


it.each([[320, 667], [375, 667], [1280, 800]])('puts Ready by the clock at %s × %s', async (width, height) => {
  const page = await browser.newPage({ viewport: { width, height } });
  try {
    const content = renderToStaticMarkup(<Arena initial={{
      id: 'reservation', status: 'pending', deadline: null, serverTime: '2026-11-06T12:00:00Z',
      reservationExpiresAt: '2026-11-06T12:01:00Z',
      player: { username, rating: 800 }, opponent: { username: 'another_long_player_name', rating: 1200, ready: true },
      problem: { title: 'Relay test', statement: 'Count signals.', signature: 'def solve(signals):', difficulty: 'easy', constraints: '1 to 100 signals', examples: [] },
      progress: null,
    }}/>);
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${content}`);
    const reservation = page.getByRole('region', { name: 'Duel reservation' });
    const ready = reservation.getByRole('button', { name: 'Ready to duel' });
    for (const control of [page.getByRole('timer'), ready, reservation.getByRole('status', { name: 'Duel readiness' })]) {
      const box = (await control.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
    }
    expect((await ready.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await ready.getAttribute('aria-describedby')).toBe('readiness-status');
    await page.locator('#main-content').focus();
    await page.keyboard.press('Tab');
    expect(await ready.evaluate(element => element === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.getByRole('link', { name: 'Read problem' }).evaluate(element => element === document.activeElement)).toBe(true);
  } finally {
    await page.close();
  }
});

it('keeps the arena readable with keyboard-scrollable code on narrow screens', async () => {
  const page = await browser.newPage();
  const css = readFileSync('src/app/globals.css', 'utf8');
  try {
    for (const status of ['pending', 'active', 'completed', 'cancelled']) {
      const content = renderToStaticMarkup(<Arena initial={{
        id: 'arena', status, deadline: '2026-11-06T12:05:00Z', serverTime: '2026-11-06T12:00:00Z',
        player: { username, rating: 800 }, opponent: { username: 'another_long_player_name', rating: 1200 },
        problem: { title: 'X'.repeat(150), statement: 'Y'.repeat(200), signature: `def solve_${'z'.repeat(200)}():`, difficulty: 'medium', constraints: 'N'.repeat(200), examples: [{ args: ['a'.repeat(200)], expected: 'b'.repeat(200), explanation: 'E'.repeat(200) }] },
        progress: { passed: 123, total: 456 },
      }}/>);
      for (const width of [320, 375, 768, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        await page.setContent(`<style>${css}</style>${content}`);
        expect(await page.evaluate(() => document.documentElement.scrollWidth), `${status} overflow at ${width}px`).toBeLessThanOrEqual(width);
        const difficulty = page.locator('.arena-problem .problem-heading .problem-difficulty');
        expect(await difficulty.innerText()).toContain('Medium');
        const difficultyBounds = (await difficulty.boundingBox())!;
        expect(difficultyBounds.x).toBeGreaterThanOrEqual(0);
        expect(difficultyBounds.x + difficultyBounds.width).toBeLessThanOrEqual(width);
        const skip = page.getByRole('link', { name: 'Skip to duel' });
        await skip.focus();
        await page.keyboard.press('Enter');
        expect(await page.locator('#main-content').evaluate(el => el === document.activeElement)).toBe(true);
        for (const [label, target] of [['Read problem', '#arena-problem-title'], ['Back to your solution', '#arena-solution-title'], ['Your solution', '#arena-solution-title']]) {
          const link = page.getByRole('link', { name: label, exact: true });
          expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
          await link.focus();
          await page.keyboard.press('Enter');
          expect(await page.locator(target).evaluate(el => el === document.activeElement)).toBe(true);
        }
        const signature = page.getByRole('region', { name: 'Function signature', exact: true });
        expect(await signature.getAttribute('aria-describedby')).toBe('arena-signature-hint');
        expect(await page.locator('#arena-signature-hint').isVisible()).toBe(true);
        expect(await signature.evaluate(el => getComputedStyle(el).whiteSpace)).toBe('pre');
        expect(await signature.evaluate(el => getComputedStyle(el).borderTopWidth)).toBe('1px');
        const constraints = page.getByRole('region', { name: 'Constraints', exact: true });
        expect(await constraints.locator('.arena-text').textContent()).toBe('N'.repeat(200));
        const complexity = constraints.locator('details');
        const summary = complexity.locator('summary');
        expect(await complexity.getAttribute('open')).toBeNull();
        expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await summary.focus();
        await page.keyboard.press('Enter');
        expect(await complexity.locator('p').first().isVisible()).toBe(true);
        expect(await complexity.textContent()).toContain('about 5 billion comparisons');
        const constraintBounds = (await constraints.boundingBox())!;
        expect(constraintBounds.x).toBeGreaterThanOrEqual(0);
        expect(constraintBounds.x + constraintBounds.width).toBeLessThanOrEqual(width);
        expect(await constraints.evaluate(el => getComputedStyle(el).borderTopWidth)).toBe('1px');
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await page.keyboard.press('Space');
        expect(await complexity.getAttribute('open')).toBeNull();
        const judging = page.getByRole('complementary', { name: 'How your solution is judged' });
        expect(await judging.isVisible()).toBe(true);
        const judgingDetails = judging.locator('details');
        const judgingSummary = judging.locator('summary');
        expect(await judgingDetails.getAttribute('open')).toBeNull();
        expect(await judging.locator('ol').isVisible()).toBe(false);
        expect((await judgingSummary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await judgingSummary.focus();
        await page.keyboard.press('Enter');
        expect(await judging.locator('ol').isVisible()).toBe(true);
        expect(await judging.locator('ol li').count()).toBe(3);
        expect(await judgingSummary.evaluate(el => el === document.activeElement)).toBe(true);
        await page.keyboard.press('Space');
        expect(await judgingDetails.getAttribute('open')).toBeNull();
        expect(await judging.locator('ol').isVisible()).toBe(false);
        expect(await judgingSummary.evaluate(el => el === document.activeElement)).toBe(true);
        const judgingBounds = (await judging.boundingBox())!;
        expect(judgingBounds.x).toBeGreaterThanOrEqual(0);
        expect(judgingBounds.x + judgingBounds.width).toBeLessThanOrEqual(width);
        expect(await judging.evaluate(el => getComputedStyle(el).borderTopWidth)).toBe('1px');
        const guide = page.getByRole('complementary', { name: 'Example format guide' });
        expect(await guide.isVisible()).toBe(true);
        expect(await guide.textContent()).toContain('return its result');
        const guideBounds = (await guide.boundingBox())!;
        expect(guideBounds.x).toBeGreaterThanOrEqual(0);
        expect(guideBounds.x + guideBounds.width).toBeLessThanOrEqual(width);
        expect(await guide.evaluate(el => getComputedStyle(el).borderLeftWidth)).toBe('4px');
        const inputBounds = (await page.getByRole('region', { name: 'Example 1 input', exact: true }).boundingBox())!;
        const outputBounds = (await page.getByRole('region', { name: 'Example 1 expected output', exact: true }).boundingBox())!;
        if (width >= 768) {
          expect(inputBounds.y).toBe(outputBounds.y);
          expect(inputBounds.x + inputBounds.width).toBeLessThan(outputBounds.x);
        } else {
          expect(inputBounds.x).toBe(outputBounds.x);
          expect(inputBounds.y + inputBounds.height).toBeLessThan(outputBounds.y);
        }
        for (const label of ['Function signature', 'Example 1 input', 'Example 1 expected output']) {
          const region = page.getByRole('region', { name: label, exact: true });
          await region.focus();
          expect(await region.evaluate(el => el === document.activeElement)).toBe(true);
          await page.keyboard.press('ArrowRight');
          await expect.poll(() => region.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
        }
        if (width <= 375) {
          const clock = (await page.locator('.arena-clock').boundingBox())!;
          const player = (await page.locator('.arena-scoreboard > div').first().boundingBox())!;
          expect(clock.y + clock.height).toBeLessThanOrEqual(player.y);
          for (const button of await page.locator('.arena-editor > button').all()) {
            expect((await button.boundingBox())!.width).toBeGreaterThan(200);
          }
        }
      }
    }
  } finally { await page.close(); }
}, 30000);


it.each([
  [375, 667, true],
  [375, 667, false],
  [1280, 800, true],
  [1280, 800, false],
])('shows the friend invitation action at %sx%s with empty list %s', async (width, height, empty) => {
  const wasEmpty = state.friendsEmpty;
  const wasSignedIn = state.signedIn;
  state.signedIn = true;
  state.friendsEmpty = empty;
  const page = await browser.newPage({ viewport: { width, height } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Friends({ searchParams: Promise.resolve({}) }))}`);
    const submit = page.getByRole('button', { name: 'Send friend request' });
    const bounds = (await submit.boundingBox())!;
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(height);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    await page.getByRole('link', { name: 'Skip to friends' }).focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    expect(await page.getByLabel('Player username').evaluate(el => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await submit.evaluate(el => el === document.activeElement)).toBe(true);
  } finally {
    state.friendsEmpty = wasEmpty;
    state.signedIn = wasSignedIn;
    await page.close();
  }
});

it('keeps friend invitation feedback and keyboard submission usable at 320px', async () => {
  const wasSignedIn = state.signedIn;
  state.signedIn = true;
  const page = await browser.newPage({ viewport: { width: 320, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Friends({ searchParams: Promise.resolve({}) }))}`);
    // Component tests cover events; populate the static fixture to check error layout.
    const feedback = page.locator('#friend-username-error');
    await feedback.evaluate(element => { element.textContent = 'Use 3?24 letters, numbers or underscores for a player username.'; });
    expect(await feedback.isVisible()).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    const bounds = (await feedback.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
    await page.getByLabel('Player username').focus();
    await page.keyboard.press('Tab');
    const submit = page.getByRole('button', { name: 'Send friend request' });
    expect(await submit.evaluate(element => element === document.activeElement)).toBe(true);
    expect((await submit.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  } finally { state.signedIn = wasSignedIn; await page.close(); }
});


it('keeps rating scales, timeline and history data usable at phone and desktop widths', async () => {
  const page = await browser.newPage();
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Profile({params:Promise.resolve({username})}))}`);
    for (const width of [320, 375, 1280]) {
      await page.setViewportSize({width, height:900});
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      for (const selector of ['.rating-axis', '.rating-chart', '.rating-timeline', '.profile-rating-change', '.rating-window-note']) {
        const element = page.locator(selector);
        expect(await element.isVisible()).toBe(true);
        const bounds = (await element.boundingBox())!;
        expect(bounds.x).toBeGreaterThanOrEqual(0);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
      }
      const labels = page.locator('.rating-axis span');
      const gridlines = page.locator('.rating-grid');
      for (let index = 0; index < 3; index++) {
        const label = (await labels.nth(index).boundingBox())!;
        const line = (await gridlines.nth(index).boundingBox())!;
        expect(Math.abs(label.y + label.height / 2 - line.y)).toBeLessThan(1);
      }
      const trend = page.locator('.profile-rating-change');
      expect(await trend.evaluate(el => getComputedStyle(el).display)).toBe('flex');
      expect(await trend.evaluate(el => getComputedStyle(el).animationName)).toBe('none');
      const summary = page.getByText('Rating history data', {exact:true});
      const markers = await page.locator('.rating-chart').evaluate(chart => {
        const plot = chart.getBoundingClientRect();
        const points = chart.querySelector('polyline')!.points;
        return Array.from(chart.querySelectorAll('.rating-point')).map((marker, index) => {
          const bounds = marker.getBoundingClientRect();
          const point = points.getItem(index === 0 ? 0 : points.numberOfItems - 1);
          return {
            width: bounds.width,
            height: bounds.height,
            xOffset: bounds.x + bounds.width / 2 - (plot.x + point.x / 600 * plot.width),
            yOffset: bounds.y + bounds.height / 2 - (plot.y + point.y / 180 * plot.height),
          };
        });
      });
      expect(markers).toHaveLength(2);
      for (const marker of markers) {
        expect(marker.width).toBe(marker.height);
        expect(Math.abs(marker.xOffset)).toBeLessThan(0.1);
        expect(Math.abs(marker.yOffset)).toBeLessThan(0.1);
      }
      expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await summary.focus();
      await page.keyboard.press('Enter');
      expect(await page.locator('.profile-climb details').getAttribute('open')).not.toBeNull();
      expect(await page.locator('.profile-climb details ol').isVisible()).toBe(true);
      const history = page.locator('.rating-history');
      expect(await history.getByRole('list', {name:'Rated duel changes'}).isVisible()).toBe(true);
      expect(await history.locator('time').getAttribute('datetime')).toBe('2026-11-01T00:00:00.000Z');
      expect(await history.locator('.rating-history-change').textContent()).toBe('+434 MMR change');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect(await summary.evaluate(el => el === document.activeElement)).toBe(true);
      await page.keyboard.press('Enter');
    }
  } finally { await page.close(); }
});


it.each([320, 375, 1280])('keeps profile duel details and outcomes visible together at %spx', async width => {
  const page = await browser.newPage({viewport:{width,height:900}});
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css','utf8')}</style>${renderToStaticMarkup(await Profile({params:Promise.resolve({username})}))}`);
    const history = page.getByRole('list', {name:'Recent duel history'});
    const row = history.getByRole('listitem');
    const badge = row.locator('.history-result--win');
    const title = row.getByRole('heading', {name: 'D'.repeat(120)});
    expect(await badge.textContent()).toBe('WIN');
    expect(await badge.evaluate(el => getComputedStyle(el).borderTopStyle)).toBe('solid');
    expect(await row.getByText('+12 MMR').isVisible()).toBe(true);
    expect(await row.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    const titleBox = (await title.boundingBox())!;
    const badgeBox = (await badge.boundingBox())!;
    if (width < 640) expect(badgeBox.y).toBeGreaterThan(titleBox.y + titleBox.height);
    else expect(badgeBox.x).toBeGreaterThan(titleBox.x + titleBox.width);
    await page.locator('#recent-duels-title').focus();
    await page.keyboard.press('Tab');
    const opponent = row.getByRole('link', {name: username});
    expect(await opponent.evaluate(el => el === document.activeElement)).toBe(true);
    expect((await opponent.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('guides friends guests with keyboard navigation at %spx', async width => {
  state.signedIn = false;
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Friends({ searchParams: Promise.resolve({}) }))}`);
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to friends' });
    expect(await skip.evaluate(el => el === document.activeElement)).toBe(true);
    expect((await skip.boundingBox())!.y).toBeGreaterThanOrEqual(0);
    await page.keyboard.press('Enter');
    expect(await page.getByRole('main').evaluate(el => el === document.activeElement)).toBe(true);
    const actions = page.locator('.ladder-empty-actions a');
    expect(await actions.count()).toBe(2);
    for (const action of await actions.all()) {
      await page.keyboard.press('Tab');
      expect(await action.evaluate(el => el === document.activeElement)).toBe(true);
      expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      if (width <= 480) expect(Math.round((await action.boundingBox())!.width)).toBe(Math.round((await actions.first().boundingBox())!.width));
    }
    expect(await page.getByRole('heading', { name: 'Keep your rivals close.' }).isVisible()).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { state.signedIn = true; await page.close(); }
});

it.each([[320, 667], [375, 667], [1280, 800]])('shows both account entry choices and the sign-in field before scrolling at %s × %s', async (width, height) => {
  state.signedIn = false;
  const page = await browser.newPage({ viewport: { width, height } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Account({ searchParams: Promise.resolve({}) }))}`);
    const options = page.getByRole('navigation', { name: 'Account options' });
    const login = await options.getByRole('link', { name: 'Go to sign in' }).boundingBox();
    const signup = await options.getByRole('link', { name: 'Go to create account' }).boundingBox();
    const username = await page.getByRole('form', { name: 'Welcome back' }).getByRole('textbox', { name: 'Username', exact: true }).boundingBox();
    expect(login?.y).toBe(signup?.y);
    expect(login!.x + login!.width).toBeLessThan(signup!.x);
    for (const box of [login!, signup!, username!]) {
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { state.signedIn = true; await page.close(); }
});

it.each([320, 375, 1280])('supports direct account entry and error recovery at %spx', async width => {
  state.signedIn = false;
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Account({ searchParams: Promise.resolve({ error: 'Incorrect username or password.' }) }))}`);
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to account' });
    expect(await skip.evaluate(el => el === document.activeElement)).toBe(true);
    expect((await skip.boundingBox())!.y).toBeGreaterThanOrEqual(0);
    await page.keyboard.press('Enter');
    expect(await page.getByRole('main').evaluate(el => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    const login = page.getByRole('link', { name: 'Go to sign in' });
    expect(await login.evaluate(el => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    const signup = page.getByRole('link', { name: 'Go to create account' });
    expect(await signup.evaluate(el => el === document.activeElement)).toBe(true);
    for (const link of [login, signup]) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Enter');
    expect(await page.getByRole('heading', { name: 'Create your player' }).evaluate(el => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    const form = page.getByRole('form', { name: 'Create your player' });
    expect(await form.getByRole('textbox', { name: 'Username', exact: true }).evaluate(el => el === document.activeElement)).toBe(true);
    await login.focus();
    await page.keyboard.press('Enter');
    expect(await page.getByRole('heading', { name: 'Welcome back' }).evaluate(el => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.getByRole('form', { name: 'Welcome back' }).getByRole('textbox', { name: 'Username', exact: true }).evaluate(el => el === document.activeElement)).toBe(true);
    expect(await page.getByRole('alert').isVisible()).toBe(true);
    expect(await page.getByRole('alert').textContent()).toContain('Check both credentials');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { state.signedIn = true; await page.close(); }
});
it.each([320, 375, 1280])('shows both empty public ladder actions before scrolling at %spx', async width => {
  state.leaderboardEmpty = true;
  const height = width === 1280 ? 800 : 667;
  const page = await browser.newPage({ viewport: { width, height } });
  try {
    for (const period of ['global', 'weekly']) {
      await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Leaderboard({ searchParams: Promise.resolve({ period }) }))}`);
      const actions = page.locator('.ladder-empty-actions a');
      expect(await actions.count()).toBe(2);
      for (const action of await actions.all()) {
        const bounds = (await action.boundingBox())!;
        expect(bounds.height).toBeGreaterThanOrEqual(44);
        expect(bounds.y).toBeGreaterThanOrEqual(0);
        expect(bounds.y + bounds.height).toBeLessThanOrEqual(height);
        expect(bounds.x).toBeGreaterThanOrEqual(0);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
      }
      await page.getByRole('link', { name: 'Friends', exact: true }).focus();
      await page.keyboard.press('Tab');
      expect(await actions.first().evaluate(el => el === document.activeElement)).toBe(true);
      await page.keyboard.press('Tab');
      expect(await actions.last().evaluate(el => el === document.activeElement)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  } finally { state.leaderboardEmpty = false; await page.close(); }
});

it.each([320, 375, 1280])('makes empty public profile guidance usable at %spx', async width => {
  state.profileEmpty = true;
  const page = await browser.newPage({viewport:{width,height:900}});
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css','utf8')}</style>${renderToStaticMarkup(await Profile({params:Promise.resolve({username})}))}`);
    const region = page.getByRole('region',{name:'No completed duels yet'});
    const play = region.getByRole('link',{name:'Find a duel'});
    const standings = region.getByRole('link',{name:'Explore standings'});
    await play.focus();
    await page.keyboard.press('Tab');
    expect(await standings.evaluate(el => el === document.activeElement)).toBe(true);
    for (const action of [play, standings]) expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.getByRole('table').count()).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally {state.profileEmpty = false; await page.close();}
});

it.each([320, 375, 1280])('distinguishes all home outcomes without overflow at %spx', async width => {
  state.homeOutcomes = true;
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Home())}`);
    const colors = [];
    for (const outcome of ['win', 'loss', 'draw']) {
      const badge = page.locator(`.recent-duels .history-result--${outcome}`);
      expect(await badge.textContent()).toBe(outcome.toUpperCase());
      expect(await badge.isVisible()).toBe(true);
      expect(await badge.evaluate(el => getComputedStyle(el).borderTopStyle)).toBe('solid');
      colors.push(await badge.evaluate(el => getComputedStyle(el).color));
      const row = badge.locator('xpath=ancestor::li');
      const result = row.locator('.recent-duel-result');
      const opponent = row.locator('.recent-duel-opponent');
      const change = row.locator('.home-rating-change');
      const [rowBox, resultBox, badgeBox, changeBox] = await Promise.all(
        [row, result, badge, change].map(item => item.boundingBox()),
      );
      expect(resultBox!.x + resultBox!.width).toBeLessThan(badgeBox!.x);
      expect(resultBox!.x + resultBox!.width).toBeLessThan(changeBox!.x);
      expect(changeBox!.y).toBeGreaterThanOrEqual(badgeBox!.y + badgeBox!.height);
      expect(changeBox!.x + changeBox!.width).toBeCloseTo(badgeBox!.x + badgeBox!.width, 0);
      expect(changeBox!.x + changeBox!.width).toBeLessThan(rowBox!.x + rowBox!.width);
      expect(await row.evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(38, 36, 33)');
      await result.focus();
      await page.keyboard.press('Tab');
      expect(await opponent.evaluate(el => el === document.activeElement)).toBe(true);
      expect((await result.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect((await opponent.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    expect(new Set(colors).size).toBe(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { state.homeOutcomes = false; await page.close(); }
});

it.each([320, 375, 1280])('keeps home readiness guidance readable at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Home())}`);
    const guide = page.getByRole('complementary', { name: 'Before your first duel' });
    expect(await guide.isVisible()).toBe(true);
    const summary = guide.locator('summary');
    const disclosure = guide.locator('details');
    expect(await disclosure.getAttribute('open')).toBeNull();
    expect(await guide.locator('dl').isVisible()).toBe(false);
    expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await summary.focus();
    await page.keyboard.press('Enter');
    expect(await disclosure.getAttribute('open')).not.toBeNull();
    expect(await guide.locator('dl').isVisible()).toBe(true);
    await page.keyboard.press('Space');
    expect(await disclosure.getAttribute('open')).toBeNull();
    expect(await summary.evaluate(el => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Enter');
    expect(await guide.textContent()).toContain('60 seconds to click Ready');
    const lengths = guide.locator('dl');
    expect(await lengths.getAttribute('aria-label')).toBe('Duel lengths by difficulty');
    expect(await lengths.locator('dt').allTextContents()).toEqual(['Easy', 'Medium', 'Hard']);
    expect(await lengths.locator('strong').allTextContents()).toEqual(['5 minutes', '15 minutes', '30 minutes']);
    for (const row of await lengths.locator(':scope > div').all()) {
      expect(await row.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect(await row.evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(38, 36, 33)');
      const bounds = (await row.boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    }
    expect(await guide.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await guide.evaluate(el => getComputedStyle(el).borderTopStyle)).toBe('solid');
    expect(await guide.locator('p').first().evaluate(el => parseFloat(getComputedStyle(el).lineHeight))).toBeGreaterThanOrEqual(22);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('keeps profile record totals and win rate readable at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Profile({ params: Promise.resolve({ username }) }))}`);
    const record = page.getByRole('region', { name: 'All-time match record' });
    expect(await record.getByText('299997 completed duels', { exact: true }).isVisible()).toBe(true);
    expect(await record.getByText('33.3% win rate', { exact: true }).isVisible()).toBe(true);
    expect(await record.getByRole('term').allTextContents()).toEqual(['Wins', 'Losses', 'Draws']);
    for (const card of await record.locator('.profile-record > div').all()) {
      expect(await card.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { await page.close(); }
});

it.each([
  [375, 667, false], [1280, 800, false],
  [375, 667, true], [1280, 800, true],
])('shows the profile overview on initial load at %s × %s (empty: %s)', async (width, height, empty) => {
  const page = await browser.newPage({ viewport: { width, height } });
  state.profileEmpty = empty;
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Profile({ params: Promise.resolve({ username }) }))}`);
    const overview = page.locator('.profile-overview');
    const record = overview.getByRole('region', { name: 'All-time match record' });
    const best = overview.locator('.profile-peak');
    if (empty) {
      expect(await best.count()).toBe(0);
    } else {
      expect(await best.innerText()).toContain('Personal best');
      expect(await best.innerText()).toContain('1632 MMR');
      const currentBounds = (await overview.locator('.profile-rating').boundingBox())!;
      const bestBounds = (await best.boundingBox())!;
      expect(bestBounds.x).toBeGreaterThanOrEqual(currentBounds.x + currentBounds.width);
      expect(bestBounds.y + bestBounds.height).toBeLessThanOrEqual(height);
      expect(bestBounds.x + bestBounds.width).toBeLessThanOrEqual(width);
    }
    for (const element of [
      overview.getByRole('heading', { level: 1 }),
      overview.locator('.profile-rating strong').filter({ hasText: '800 MMR' }),
      overview.getByText('Bronze', { exact: true }),
      record.getByText(empty ? '0 completed duels' : '299997 completed duels', { exact: true }),
      record.getByText(empty ? 'Win rate appears after the first completed duel.' : '33.3% win rate', { exact: true }),
      record.locator('dl'),
    ]) {
      const bounds = (await element.boundingBox())!;
      expect(bounds.y).toBeGreaterThanOrEqual(0);
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(height);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    }
    expect(await overview.evaluate(el => Boolean(el.compareDocumentPosition(document.querySelector('.profile-refresh')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { state.profileEmpty = false; await page.close(); }
});

it.each([320, 375, 1280])('keeps the standings summary readable at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Leaderboard({ searchParams: Promise.resolve({ period: 'weekly', scope: 'friends' }) }))}`);
    const summary = page.getByRole('region', { name: 'Weekly climb', exact: true });
    expect(await summary.isVisible()).toBe(true);
    expect(await summary.textContent()).toContain('1 player shown');
    expect(await summary.textContent()).toContain('YOUR CIRCLE');
    expect(await summary.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('scrolls daily signatures with the keyboard at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Home())}`);
    const signature = page.getByRole('region', { name: 'Daily challenge function signature' });
    const summary = page.locator('.daily-statement > summary');
    expect(await signature.count()).toBe(0);
    await summary.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    expect(await signature.evaluate(el => el === document.activeElement)).toBe(true);
    expect(await page.locator('#daily-signature-hint').isVisible()).toBe(true);
    expect(await signature.getAttribute('aria-describedby')).toBe('daily-signature-hint');
    expect(await signature.evaluate(el => getComputedStyle(el).whiteSpace)).toBe('pre');
    expect(await signature.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
    await signature.focus();
    expect(await signature.evaluate(el => getComputedStyle(el).outlineStyle)).toBe('solid');
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => signature.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
    await page.keyboard.press('Shift+Tab');
    expect(await summary.evaluate(el => el === document.activeElement)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { await page.close(); }
});
it.each([320, 375, 1280])('keeps friend action recovery feedback readable at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Friends({ searchParams: Promise.resolve({ message: 'Friends unavailable. Please try again later.' }) }))}`);
    const feedback = page.locator('.friend-feedback');
    expect(await feedback.getByRole('heading', { name: 'Action could not be confirmed' }).isVisible()).toBe(true);
    expect(await feedback.textContent()).toContain('before trying again');
    expect(await feedback.evaluate(el => getComputedStyle(el).borderLeftWidth)).toBe('4px');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('link', { name: 'Skip to friends' }).focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    expect(await page.getByLabel('Player username').evaluate(el => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.getByRole('button', {name:'Send friend request'}).evaluate(el => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    const refresh = page.getByRole('link', {name:'Refresh friends'});
    expect(await refresh.evaluate(el => el === document.activeElement)).toBe(true);
    expect(await refresh.getAttribute('href')).toBe('/friends');
    expect((await refresh.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.locator('.friend-refresh').textContent()).toContain('reflect when this page loaded');
    await page.keyboard.press('Tab');
    expect(await page.getByRole('navigation', {name:'Friend sections'}).getByRole('link', {name:'Invite a player'}).evaluate(el => el === document.activeElement)).toBe(true);
    for (const title of ['Incoming requests', 'Your friends', 'Sent requests']) {
      await page.keyboard.press('Tab');
      expect(await page.getByRole('navigation', {name:'Friend sections'}).getByRole('link', {name:`${title} 1`}).evaluate(el => el === document.activeElement)).toBe(true);
    }
    await page.keyboard.press('Tab');
    expect(await page.getByRole('region', {name:'Incoming requests 1'}).getByRole('link').first().evaluate(el => el === document.activeElement)).toBe(true);
  } finally { await page.close(); }
});

it.each([
  { width: 375, height: 667, signedIn: false },
  { width: 375, height: 667, signedIn: true },
  { width: 1280, height: 800, signedIn: false },
  { width: 1280, height: 800, signedIn: true },
])('returns to the primary home action at $width px with signedIn=$signedIn', async ({ width, height, signedIn }) => {
  const page = await browser.newPage({ viewport: { width, height } });
  const previousSignedIn = state.signedIn;
  state.signedIn = signedIn;
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Home())}`);
    const footer = page.getByRole('contentinfo');
    const shortcut = footer.getByRole('link', { name: signedIn ? 'Return to Play' : 'Return to sign in' });
    const button = (await shortcut.boundingBox())!;
    const container = (await footer.boundingBox())!;
    expect(button.height).toBeGreaterThanOrEqual(44);
    expect(button.x + button.width).toBeCloseTo(container.x + container.width);
    if (width === 375) expect(button.width).toBeCloseTo(container.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    await page.locator('.scoring-guide summary').focus();
    await page.keyboard.press('Tab');
    expect(await shortcut.evaluate(el => document.activeElement === el)).toBe(true);
    await page.keyboard.press('Enter');
    await expect.poll(() => page.locator('#welcome').evaluate(el => document.activeElement === el)).toBe(true);
    await page.keyboard.press('Tab');
    const play = signedIn ? page.getByRole('button', { name: 'Play a duel' }) : page.getByRole('link', { name: 'Sign in to play' });
    expect(await play.evaluate(el => document.activeElement === el)).toBe(true);
    const action = (await play.boundingBox())!;
    expect(action.y).toBeGreaterThanOrEqual(0);
    expect(action.y + action.height).toBeLessThanOrEqual(height);
  } finally {
    state.signedIn = previousSignedIn;
    await page.close();
  }
});

it.each([320, 375, 1280])('keeps ordered scoring rows readable at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Home())}`);
    const rules = page.getByRole('list', { name: 'Duel scoring priority' });
    const summary = page.locator('.scoring-guide summary');
    expect(await rules.isVisible()).toBe(false);
    expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await summary.focus();
    await page.keyboard.press('Enter');
    expect(await rules.isVisible()).toBe(true);
    expect(await rules.locator(':scope > li').count()).toBe(3);
    expect(await rules.textContent()).toContain('median of three runs');
    expect(await rules.evaluate(el => getComputedStyle(el).listStyleType)).toBe('decimal');
    const rows = await rules.getByRole('listitem').all();
    let previousBottom = 0;
    for (const row of rows) {
      const box = (await row.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(previousBottom);
      previousBottom = box.y + box.height;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      const heading = (await row.getByRole('heading').boundingBox())!;
      const description = (await row.locator('p').boundingBox())!;
      if (width < 761) {
        expect(description.x).toBeCloseTo(heading.x);
        expect(description.y).toBeGreaterThanOrEqual(heading.y + heading.height);
      } else {
        expect(description.x).toBeGreaterThan(heading.x);
        expect(description.y).toBeCloseTo(heading.y);
      }
    }
    await page.keyboard.press('Space');
    expect(await rules.isVisible()).toBe(false);
    expect(await summary.evaluate(el => el === document.activeElement)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('keeps the weekly scoring guide readable at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Leaderboard({ searchParams: Promise.resolve({period:'weekly'}) }))}`);
    const guide = page.locator('.weekly-guide');
    const summary = guide.locator('summary');
    expect(await guide.getAttribute('open')).toBeNull();
    expect(await guide.locator('dl').isVisible()).toBe(false);
    expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await summary.focus();
    await page.keyboard.press('Enter');
    expect(await guide.locator('dl').isVisible()).toBe(true);
    expect(await guide.locator('dt').allTextContents()).toEqual(['Weekly gain', 'Every rated result counts', 'Current rating']);
    for (const row of await guide.locator('dl > div').all()) {
      expect(await row.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect(await row.evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(38, 36, 33)');
      const bounds = (await row.boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    }
    const rows = await guide.locator('dl > div').all();
    const first = (await rows[0].boundingBox())!;
    const second = (await rows[1].boundingBox())!;
    if (width < 400) expect(second.y).toBeGreaterThan(first.y);
    else expect(second.y).toBe(first.y);
    await page.keyboard.press('Space');
    expect(await guide.locator('dl').isVisible()).toBe(false);
    expect(await summary.evaluate(el => el === document.activeElement)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { await page.close(); }
});


it.each([320, 375, 1280])('keeps standings tier badges readable at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Leaderboard({searchParams:Promise.resolve({period:'weekly'})}))}`);
    const rating = page.locator('.standings-rating');
    expect(await rating.textContent()).toBe('1234 MMRGold');
    const badge = rating.locator('.badge');
    expect(await badge.isVisible()).toBe(true);
    expect(await rating.evaluate(el => getComputedStyle(el).flexDirection)).toBe('column');
    const cell = (await rating.boundingBox())!;
    const bounds = (await badge.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(cell.x);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(cell.x + cell.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { await page.close(); }
});


it.each([320, 375, 1280])('keeps the home rating tier readable at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Home())}`);
    const card = page.locator('.home-ladder');
    const badge = card.locator('.badge');
    expect(await badge.textContent()).toBe('Bronze');
    expect(await badge.isVisible()).toBe(true);
    expect(await card.textContent()).toContain('Displayed ratings are rounded.');
    const streak = card.locator('.home-streak');
    expect(await streak.isVisible()).toBe(true);
    expect(await card.locator('#home-streak-note').textContent()).toContain('A loss or draw resets the count');
    expect(await streak.locator('dd').textContent()).toBe('0 consecutive wins');
    expect(await streak.evaluate(el => getComputedStyle(el).borderInlineStartStyle)).toBe('solid');
    expect(await streak.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    const outer = (await card.boundingBox())!;
    const inner = (await badge.boundingBox())!;
    expect(inner.x).toBeGreaterThanOrEqual(outer.x);
    expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('makes empty home history actionable at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 667 } });
  state.homeHistoryEmpty = true;
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Home())}`);
    const empty = page.locator('.home-history-empty');
    expect(await empty.getByRole('heading', { name: 'No completed duels yet' }).isVisible()).toBe(true);
    const back = empty.getByRole('link', { name: 'Back to Play' });
    const bounds = (await back.boundingBox())!;
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await back.focus();
    await page.keyboard.press('Tab');
    expect(await page.getByRole('link', { name: 'View your duel history' }).evaluate(el => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');
    expect(await page.getByRole('heading', { name: 'Ranked duels' }).evaluate(el => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.getByRole('button', { name: 'Play a duel' }).evaluate(el => el === document.activeElement)).toBe(true);
  } finally { state.homeHistoryEmpty = false; await page.close(); }
});

it.each([320, 375, 1280])('makes home history navigation visible to keyboard and touch at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Home())}`);
    const link = page.getByRole('link', { name: 'View your duel history', exact: true });
    expect(await link.getAttribute('href')).toBe(`/profile/${username}`);
    await link.focus();
    expect(await link.evaluate(el => el === document.activeElement)).toBe(true);
    expect(await link.evaluate(el => getComputedStyle(el).outlineStyle)).not.toBe('none');
    const bounds = (await link.boundingBox())!;
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('keeps recent duel completion times readable at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Home())}`);
    const date = page.locator('.recent-duels time');
    expect(await date.textContent()).toBe('Nov 6, 2026, 23:05 UTC');
    expect(await date.getAttribute('datetime')).toBe('2026-11-06T23:05:00.000Z');
    expect(await date.isVisible()).toBe(true);
    const bounds = (await date.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { await page.close(); }
});
it.each([320, 375, 1280])('keeps profile completion timestamps inside each duel row at %spx', async width => {
  const page = await browser.newPage({viewport:{width,height:900}});
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css','utf8')}</style>${renderToStaticMarkup(await Profile({params:Promise.resolve({username})}))}`);
    const row = page.getByRole('list', {name:'Recent duel history'}).getByRole('listitem');
    const date = row.locator('.duel-date');
    expect(await date.textContent()).toContain('Nov 1, 2026, 00:00 UTC');
    expect(await date.locator('time').getAttribute('datetime')).toBe('2026-11-01T00:00:00.000Z');
    const bounds = (await date.boundingBox())!;
    const frame = (await row.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(frame.x);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(frame.x + frame.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { await page.close(); }
});

it.each([320,375,1280])('makes completed problem review keyboard accessible at %spx',async width=>{
 const page=await browser.newPage({viewport:{width,height:900}});
 try {
  await page.setContent(`<style>${readFileSync('src/app/globals.css','utf8')}</style>${renderToStaticMarkup(<Results matchId="saved-duel" result={{title:'Sample',outcome:'DRAW',players:[]}}/>)}`);
  const panel=page.getByRole('region',{name:'Learn from this duel'});
  const link=page.getByRole('link',{name:'Review problem'});
  expect(await link.getAttribute('href')).toBe('/match/saved-duel');
  await link.focus();
  expect(await link.evaluate(el=>el===document.activeElement)).toBe(true);
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  for(const item of [panel,link]) {
   const box=(await item.boundingBox())!;
   expect(box.x).toBeGreaterThanOrEqual(0);
   expect(box.x+box.width).toBeLessThanOrEqual(width);
  }
  expect(await panel.evaluate(el=>getComputedStyle(el).borderLeftStyle)).toBe('solid');
 } finally {await page.close();}
});

it.each([320,375,1280])('keeps no-judged-submission guidance readable at %spx',async width=>{
 const page=await browser.newPage({viewport:{width,height:900}});
 try {
  await page.setContent(`<style>${readFileSync('src/app/globals.css','utf8')}</style>${renderToStaticMarkup(<Results result={{title:'Sample',outcome:'DRAW',players:[{username:'Ada',before:800,after:800,passed:0,total:8,cpu:1000,submitted:null}]}}/>)}`);
  const notice=page.locator('.result-no-submission');
  expect(await notice.textContent()).toContain('No judged submission');
  expect(await notice.evaluate(el=>getComputedStyle(el).borderLeftStyle)).toBe('solid');
  const box=(await notice.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x+box.width).toBeLessThanOrEqual(width);
  expect(await page.getByRole('progressbar').count()).toBe(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 } finally {await page.close();}
});

it.each([320, 375, 1280])('keeps home rating changes styled and contained at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Home())}`);
    const change = page.locator('.home-rating-change').last();
    expect(await change.textContent()).toBe('+13 MMR change');
    expect(await change.isVisible()).toBe(true);
    expect(await change.evaluate(el => getComputedStyle(el).fontWeight)).toBe('700');
    const bounds = (await change.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { await page.close(); }
});
import { PlainPythonEditor } from '../src/components/plain-python-editor';

it.each([false, true])('keeps the plain editor keyboard guide usable on phones (readOnly=%s)', async readOnly => {
  const page = await browser.newPage({ viewport: { width: 320, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style><main>${renderToStaticMarkup(<PlainPythonEditor value={'    return 1'} onChange={() => {}} readOnly={readOnly} />)}</main>`);
    const summary = page.locator('.editor-keyboard-guide summary');
    const guide = page.locator('.editor-keyboard-guide .editor-hint');
    const editor = page.getByRole('textbox', { name: 'Python solution' });
    expect(await guide.isVisible()).toBe(false);
    expect(await editor.getAttribute('aria-describedby')).toContain(await guide.getAttribute('id'));
    expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await summary.focus();
    await page.keyboard.press('Enter');
    expect(await guide.isVisible()).toBe(true);
    expect(await summary.evaluate(el => getComputedStyle(el).outlineStyle)).not.toBe('none');
    expect(await guide.textContent()).toContain(readOnly ? 'This solution is read-only.' : 'Enter keeps indentation');
    expect(await guide.textContent()).toContain('Tab moves to the next control.');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await page.keyboard.press('Space');
    expect(await guide.isVisible()).toBe(false);
    expect(await editor.inputValue()).toBe('    return 1');
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('links empty friend sections to the invitation form at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 600 } });
  state.friendsEmpty = true;
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Friends({searchParams:Promise.resolve({})}))}`);
    const action = page.getByRole('region', {name:'Your friends 0'}).getByRole('link', {name:'Invite a player'});
    expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await action.focus();
    await page.keyboard.press('Enter');
    expect(await page.locator('#friend-invite').evaluate(el => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.getByRole('textbox', {name:'Player username'}).evaluate(el => el === document.activeElement)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { state.friendsEmpty = false; await page.close(); }
});

it.each([320, 375, 1280])('keeps standings refresh visible and keyboard accessible at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 600 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Leaderboard({searchParams:Promise.resolve({period:'weekly',scope:'friends'})}))}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const refresh = page.getByRole('link', {name:'Refresh standings'});
    expect(await refresh.getAttribute('href')).toBe('/leaderboard?period=weekly&scope=friends');
    expect(await page.locator('#standings-refresh-note').isVisible()).toBe(true);
    await page.getByRole('link', {name:username, exact:true}).focus();
    await page.keyboard.press('Tab');
    expect(await refresh.evaluate(el => document.activeElement === el)).toBe(true);
    const bounds = (await refresh.boundingBox())!;
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('shows the rating chart before profile utilities and keeps their keyboard order at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 600 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Profile({params:Promise.resolve({username})}))}`);
    const refresh = page.getByRole('link', {name:'Refresh profile'});
    const chart = page.getByRole('img', { name: /Rating over the last/ });
    const chartBounds = (await chart.boundingBox())!;
    expect(chartBounds.y + chartBounds.height).toBeLessThan((await refresh.boundingBox())!.y);
    expect(chartBounds.y + chartBounds.height).toBeLessThan((await page.locator('#rating-window-note').boundingBox())!.y);
    expect(chartBounds.x + chartBounds.width).toBeLessThanOrEqual(width);
    expect(await refresh.getAttribute('href')).toBe(`/profile/${username}`);
    expect(await page.locator('#profile-refresh-note').isVisible()).toBe(true);
    await page.getByRole('link', {name:'Your account',exact:true}).focus();
    await page.keyboard.press('Tab');
    expect(await page.getByRole('link', {name:'Jump to recent duels'}).evaluate(el => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.locator('.rating-history summary').evaluate(el => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await refresh.evaluate(el => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.locator('.tier-guide summary').evaluate(el => el === document.activeElement)).toBe(true);
    const bounds = (await refresh.boundingBox())!;
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { await page.close(); }
});

it.each([
  { width: 375, height: 667, signedIn: false },
  { width: 375, height: 667, signedIn: true },
  { width: 1280, height: 800, signedIn: false },
  { width: 1280, height: 800, signedIn: true },
])('shows the full Play action before dashboard utilities ($width by $height, signed in: $signedIn)', async ({ width, height, signedIn }) => {
  const page = await browser.newPage({ viewport: { width, height } });
  const previousSignedIn = state.signedIn;
  try {
    state.signedIn = signedIn;
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Home())}`);
    const action = signedIn
      ? page.getByRole('button', { name: 'Play a duel' })
      : page.getByRole('link', { name: 'Sign in to play', exact: true });
    const refresh = page.getByRole('link', { name: 'Refresh dashboard' });
    const shortcuts = page.getByRole('navigation', { name: 'Dashboard sections' });

    expect(await page.evaluate(() => scrollY)).toBe(0);
    const bounds = (await action.boundingBox())!;
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(height);
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    expect((await refresh.boundingBox())!.y).toBeGreaterThan(bounds.y + bounds.height);
    expect((await shortcuts.boundingBox())!.y).toBeGreaterThan(bounds.y + bounds.height);
    const tools = (await page.locator('.dashboard-tools').boundingBox())!;
    const actions = await page.locator('.dashboard-actions').getByRole('link').all();
    const actionBounds = await Promise.all(actions.map(link => link.boundingBox()));
    for (const box of actionBounds) {
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.x).toBeGreaterThanOrEqual(tools.x);
      expect(box!.x + box!.width).toBeLessThanOrEqual(tools.x + tools.width);
    }
    expect(new Set(actionBounds.map(box => box!.y)).size).toBeLessThanOrEqual(width < 480 ? 2 : 1);
    const note = (await page.locator('#dashboard-refresh-note').boundingBox())!;
    expect(note.y + note.height - tools.y).toBeLessThanOrEqual(width < 480 ? 180 : 110);
    expect(tools.y + tools.height).toBeLessThanOrEqual((await page.getByRole('region', { name: 'Player dashboard' }).boundingBox())!.y);
    if (signedIn) {
      expect(await page.locator('.duel-preview').count()).toBe(0);
      const stats = page.locator('.home-ladder-stats');
      const standing = (await stats.boundingBox())!;
      expect(await stats.innerText()).toContain('800 MMR');
      expect(await stats.innerText()).toContain('Bronze');
      expect(await stats.innerText()).toContain('0 consecutive wins');
      expect(standing.y).toBeGreaterThanOrEqual(0);
      expect(standing.y + standing.height).toBeLessThanOrEqual(height);
      expect((await refresh.boundingBox())!.y).toBeGreaterThan(standing.y + standing.height);
    } else {
      expect(await page.locator('.home-ladder-stats').count()).toBe(0);
      const preview = page.locator('.duel-preview');
      expect(await preview.getByRole('heading', { name: 'One problem, two solutions' }).count()).toBe(1);
      expect(await preview.locator('code').innerText()).toBe('def solve(values):\n    pass');
      const players = preview.getByRole('list', { name: 'Separate solutions' }).getByRole('listitem');
      expect(await players.allTextContents()).toEqual(['Your solution', 'Rival’s solution']);
      const [player, rival] = await Promise.all([players.nth(0).boundingBox(), players.nth(1).boundingBox()]);
      expect(player!.y).toBe(rival!.y);
      expect(player!.x + player!.width).toBeLessThan(rival!.x);
      const starter = (await preview.locator('.duel-preview-starter').boundingBox())!;
      const judge = preview.locator('.duel-preview-judge');
      expect(await judge.getByText('Same hidden tests', { exact: true }).count()).toBe(1);
      expect(await judge.getByText('Both submissions are judged independently.', { exact: true }).count()).toBe(1);
      const judgeBounds = (await judge.boundingBox())!;
      const [splitHeight, mergeHeight] = await players.first().evaluate(node =>
        ['::before', '::after'].map(part => parseFloat(getComputedStyle(node, part).blockSize))
      );
      expect(splitHeight).toBeGreaterThan(0);
      expect(mergeHeight).toBeGreaterThan(0);
      expect(player!.y - starter.y - starter.height).toBeCloseTo(splitHeight);
      expect(judgeBounds.y - player!.y - player!.height).toBeCloseTo(mergeHeight);
      expect(judgeBounds.x).toBe(starter.x);
      expect(judgeBounds.width).toBe(starter.width);
      const previewBounds = (await preview.boundingBox())!;
      expect(rival!.x + rival!.width).toBeLessThan(previewBounds.x + previewBounds.width);
      if (width < 480) expect(previewBounds.y).toBeGreaterThan(bounds.y + bounds.height);
      else expect(previewBounds.x).toBeGreaterThan(bounds.x + bounds.width);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    const account = signedIn ? `Account: ${username}` : 'Sign in / Create account';
    const nav = page.getByRole('navigation', { name: 'Site', exact: true });
    const links = await nav.getByRole('link').all();
    const accountLink = nav.getByRole('link', { name: account, exact: true });
    const brandBounds = (await page.locator('.home-header .brand').boundingBox())!;
    const navBounds = (await nav.boundingBox())!;
    if (width < 480) {
      expect(navBounds.y).toBeGreaterThanOrEqual(brandBounds.y + brandBounds.height);
    } else {
      expect(navBounds.x).toBeGreaterThan(brandBounds.x + brandBounds.width);
      const centerOffset = navBounds.y + navBounds.height / 2 - (brandBounds.y + brandBounds.height / 2);
      expect(Math.abs(centerOffset)).toBeLessThan(1);
    }
    expect(await accountLink.evaluate(el => getComputedStyle(el).borderTopColor)).toBe('rgb(87, 81, 73)');
    await links[0].focus();
    for (const [index, link] of links.entries()) {
      if (index > 0) await page.keyboard.press('Tab');
      expect(await link.evaluate(el => document.activeElement === el)).toBe(true);
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await page.keyboard.press('Tab');
    expect(await action.evaluate(el => document.activeElement === el)).toBe(true);
    if (signedIn) {
      await page.keyboard.press('Tab');
      expect(await page.getByRole('button', { name: 'Sound off' }).evaluate(el => document.activeElement === el)).toBe(true);
    }
    await page.keyboard.press('Tab');
    if (signedIn) {
      expect(await page.locator('.home-ladder .tier-guide summary').evaluate(el => document.activeElement === el)).toBe(true);
      await page.keyboard.press('Tab');
    }
    expect(await page.locator('.first-duel-guide summary').evaluate(el => document.activeElement === el)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await refresh.evaluate(el => document.activeElement === el)).toBe(true);
    expect(await refresh.getAttribute('href')).toBe('/');
    expect(await page.locator('#dashboard-refresh-note').isVisible()).toBe(true);
    await page.keyboard.press('Tab');
    const history = shortcuts.getByRole('link', { name: 'Jump to recent duels' });
    if (signedIn) {
      expect(await history.evaluate(el => document.activeElement === el)).toBe(true);
      await page.keyboard.press('Tab');
    } else {
      expect(await history.count()).toBe(0);
    }
    expect(await shortcuts.getByRole('link', { name: 'Jump to daily challenge' }).evaluate(el => document.activeElement === el)).toBe(true);
  } finally {
    state.signedIn = previousSignedIn;
    await page.close();
  }
});

it.each([320, 375, 1280])('keeps account rating and tier contained at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Account({ searchParams: Promise.resolve({}) }))}`);
    const standing = page.locator('.account-standing');
    expect(await standing.textContent()).toBe('800 MMRBronze');
    expect(await standing.evaluate(el => getComputedStyle(el).display)).toBe('flex');
    expect(await page.locator('.account-rating-note').isVisible()).toBe(true);
    const outer = (await standing.boundingBox())!;
    const badge = (await standing.locator('.badge').boundingBox())!;
    expect(badge.x).toBeGreaterThanOrEqual(outer.x);
    expect(badge.x + badge.width).toBeLessThanOrEqual(outer.x + outer.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { await page.close(); }
});

it.each([[320, 667], [375, 667], [1280, 800]])('shows account Play and MMR before scrolling at %s × %s', async (width, height) => {
  const page = await browser.newPage({ viewport: { width, height } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Account({ searchParams: Promise.resolve({}) }))}`);
    const play = page.getByRole('button', { name: 'Play a duel' });
    const standing = page.locator('.account-standing');
    expect(await standing.textContent()).toBe('800 MMRBronze');
    expect(await play.isEnabled()).toBe(true);
    for (const element of [standing, play]) {
      const box = (await element.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }

    const refresh = page.getByRole('link', { name: 'Refresh account' });
    expect(await refresh.getAttribute('href')).toBe('/account');
    expect(await page.locator('#account-refresh-note').isVisible()).toBe(true);
    expect(await page.locator('.account-refresh').evaluate(el => getComputedStyle(el).display)).toBe('flex');
    await page.locator('.brand').focus();
    const hub = page.getByRole('navigation', { name: 'Player account' });
    const hubBounds = (await hub.boundingBox())!;
    let rowBottom = hubBounds.y;
    for (const row of await hub.getByRole('link').all()) {
      const box = (await row.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeCloseTo(hubBounds.x);
      expect(box.width).toBeCloseTo(hubBounds.width);
      expect(box.y).toBeGreaterThanOrEqual(rowBottom);
      expect(await row.locator('.account-destination-description').isVisible()).toBe(true);
      rowBottom = box.y + box.height;
    }
    for (const control of [
      play,
      page.getByRole('button', { name: 'Sound off' }),
      page.locator('.tier-guide summary'),
      hub.getByRole('link', { name: 'View your profile' }),
      hub.getByRole('link', { name: 'Manage friends' }),
      hub.getByRole('link', { name: 'View leaderboard' }),
      page.getByRole('button', { name: 'Sign out' }),
      refresh,
    ]) {
      await page.keyboard.press('Tab');
      expect(await control.evaluate(el => document.activeElement === el)).toBe(true);
    }
    const bounds = (await refresh.boundingBox())!;
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('opens and closes account tier guidance by keyboard at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    state.signedIn = true;
    state.accountUnavailable = false;
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Account({searchParams:Promise.resolve({})}))}`);
    const summary = page.locator('.tier-guide summary');
    const list = page.getByRole('list', {name:'Rating tier thresholds'});
    expect(await list.isVisible()).toBe(false);
    expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await summary.focus();
    await page.keyboard.press('Enter');
    expect(await list.isVisible()).toBe(true);
    expect(await list.locator('.tier-guide-current').textContent()).toBe('Bronze0+ MMRCurrent tier');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.keyboard.press('Space');
    expect(await list.isVisible()).toBe(false);
    await page.keyboard.press('Shift+Tab');
    expect(await page.getByRole('button', {name:'Sound off'}).evaluate(el => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Shift+Tab');
    expect(await page.getByRole('button', {name:'Play a duel'}).evaluate(el => el === document.activeElement)).toBe(true);
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('opens leaderboard tier guidance with native keyboard controls at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 600 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Leaderboard({ searchParams: Promise.resolve({ period: 'weekly' }) }))}`);
    const summary = page.getByText('Explore leaderboard rating tiers', { exact: true });
    const guide = page.locator('details').filter({ has: summary });
    await summary.focus();
    expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Enter');
    expect(await guide.getAttribute('open')).not.toBeNull();
    expect(await guide.getByRole('listitem').count()).toBe(6);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.keyboard.press('Space');
    expect(await guide.getAttribute('open')).toBeNull();
    await page.keyboard.press('Tab');
    expect(await page.getByText('How ranks and ties work', { exact: true }).evaluate(el => document.activeElement === el)).toBe(true);
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('jumps past profile details to duel history at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 600 } });
  try {
    state.profileUnavailable = false;
    state.profileEmpty = false;
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Profile({params:Promise.resolve({username})}))}`);
    await page.getByRole('link', {name:'Your account'}).focus();
    await page.keyboard.press('Tab');
    const jump = page.getByRole('link', {name:'Jump to recent duels'});
    expect(await jump.evaluate(el => document.activeElement === el)).toBe(true);
    expect((await jump.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Enter');
    expect(await page.locator('#recent-duels-title').evaluate(el => document.activeElement === el)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.getByRole('link', {name:username, exact:true}).evaluate(el => document.activeElement === el)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('jumps past the dashboard introduction to recent duels at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 600 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Home())}`);
    await page.getByRole('link', {name:'Refresh dashboard'}).focus();
    await page.keyboard.press('Tab');
    const jump = page.getByRole('link', {name:'Jump to recent duels'});
    expect(await jump.evaluate(el => document.activeElement === el)).toBe(true);
    const bounds = (await jump.boundingBox())!;
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    await page.keyboard.press('Enter');
    expect(await page.locator('#home-recent-duels-title').evaluate(el => document.activeElement === el)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.locator('.recent-duel-result').first().evaluate(el => document.activeElement === el)).toBe(true);
    const history = page.locator('.home-history');
    const daily = page.locator('.daily-challenge');
    expect(await history.evaluate(el => el.nextElementSibling?.classList.contains('daily-challenge'))).toBe(true);
    const historyBounds = (await history.boundingBox())!;
    const dailyBounds = (await daily.boundingBox())!;
    if (width === 1280) {
      expect(historyBounds.y).toBeCloseTo(dailyBounds.y);
      expect(historyBounds.x + historyBounds.width).toBeLessThan(dailyBounds.x);
      expect(historyBounds.width).toBeGreaterThan(dailyBounds.width);
    } else {
      expect(historyBounds.x).toBeCloseTo(dailyBounds.x);
      expect(historyBounds.width).toBeCloseTo(dailyBounds.width);
      expect(historyBounds.y + historyBounds.height).toBeLessThan(dailyBounds.y);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { await page.close(); }
});

it.each([375, 1280])('shows the guest account card and its keyboard action at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: width === 375 ? 667 : 800 } });
  try {
    state.signedIn = false;
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Home())}`);
    const card = page.locator('.home-guest-account');
    const account = card.getByRole('link', { name: 'Sign in or create an account' });
    expect(await card.getByRole('heading').isVisible()).toBe(true);
    expect(await account.getAttribute('href')).toBe('/account');
    expect((await account.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.locator('.daily-statement > summary').focus();
    await page.keyboard.press('Tab');
    expect(await account.evaluate(el => el === document.activeElement)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { state.signedIn = true; await page.close(); }
});

it.each([320, 375, 1280])('opens dashboard tier guidance by keyboard at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    state.signedIn = true;
    state.accountUnavailable = false;
    state.homeUnavailable = false;
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Home())}`);
    const summary = page.locator('.home-ladder .tier-guide summary');
    const list = page.getByRole('list', {name:'Rating tier thresholds'});
    expect(await list.isVisible()).toBe(false);
    expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await summary.focus();
    await page.keyboard.press('Enter');
    expect(await list.isVisible()).toBe(true);
    expect(await list.locator('.tier-guide-current').textContent()).toBe('Bronze0+ MMRCurrent tier');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.keyboard.press('Space');
    expect(await list.isVisible()).toBe(false);
    expect(await summary.evaluate(el => el === document.activeElement)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.locator('.first-duel-guide summary').evaluate(el => el === document.activeElement)).toBe(true);
  } finally { await page.close(); }
});


it.each([320, 375, 1280])('jumps to the daily preview by keyboard at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 600 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Home())}`);
    const jump = page.getByRole('link', {name:'Jump to daily challenge'});
    await page.getByRole('link', {name:'Jump to recent duels'}).focus();
    await page.keyboard.press('Tab');
    expect(await jump.evaluate(el => document.activeElement === el)).toBe(true);
    expect((await jump.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Enter');
    expect(await page.locator('#home-daily-challenge-title').evaluate(el => document.activeElement === el)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.locator('.daily-statement > summary').evaluate(el => document.activeElement === el)).toBe(true);
    await page.keyboard.press('Enter');
    expect(await page.locator('.daily-statement').getAttribute('open')).not.toBeNull();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('spaces dashboard navigation and preserves keyboard destinations at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 600 } });
  try {
    state.signedIn = true;
    state.homeUnavailable = false;
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Home())}`);
    const nav = page.getByRole('navigation', { name: 'Dashboard sections' });
    const links = nav.getByRole('link');
    expect(await links.count()).toBe(2);
    const first = (await links.nth(0).boundingBox())!;
    const second = (await links.nth(1).boundingBox())!;
    for (const box of [first, second]) {
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
    expect(second.y).toBe(first.y);
    expect(second.x - (first.x + first.width)).toBeGreaterThanOrEqual(8);
    await links.nth(0).focus();
    await page.keyboard.press('Tab');
    expect(await links.nth(1).evaluate(el => document.activeElement === el)).toBe(true);
    await page.keyboard.press('Enter');
    expect(await page.locator('#home-daily-challenge-title').evaluate(el => document.activeElement === el)).toBe(true);
    await links.nth(0).focus();
    await page.keyboard.press('Enter');
    expect(await page.locator('#home-recent-duels-title').evaluate(el => document.activeElement === el)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { await page.close(); }
});


it.each([320, 375, 1280])('keeps example format guidance compact and keyboard accessible at %spx', async width => {
  const { ProblemExamples } = await import('../src/components/problem-examples');
  const page = await browser.newPage({ viewport: { width, height: 600 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(<ProblemExamples examples={[{ args: [true, null], expected: false, explanation: 'No match.' }]} />)}`);
    const details = page.locator('.example-format-details');
    const summary = details.locator('summary');
    expect(await details.getAttribute('open')).toBeNull();
    expect(await page.getByRole('region', { name: 'Example 1 input' }).isVisible()).toBe(true);
    expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Tab');
    expect(await summary.evaluate(el => document.activeElement === el)).toBe(true);
    await page.keyboard.press('Enter');
    expect(await details.getAttribute('open')).not.toBeNull();
    expect(await details.innerText()).toContain('true is True');
    expect(await details.innerText()).toContain('return its result');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.keyboard.press('Space');
    expect(await details.getAttribute('open')).toBeNull();
    expect(await summary.evaluate(el => document.activeElement === el)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.getByRole('region', { name: 'Example 1 input' }).evaluate(el => document.activeElement === el)).toBe(true);
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('keeps long public examples keyboard scrollable at %spx', async width => {
  const { ProblemExamples } = await import('../src/components/problem-examples');
  const page = await browser.newPage({ viewport: { width, height: 600 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style><main class="shell"><div class="arena-problem">${renderToStaticMarkup(<ProblemExamples examples={[{ args: ['x'.repeat(600)], expected: 'y'.repeat(600), explanation: 'Long strings.' }]} />)}</div></main>`);
    expect(await page.locator('.example-scroll-hint').isVisible()).toBe(true);
    for (const name of ['Example 1 input', 'Example 1 expected output']) {
      const region = page.getByRole('region', { name, exact: true });
      expect(await region.getAttribute('aria-describedby')).toBe(await page.locator('.example-scroll-hint').getAttribute('id'));
      await region.focus();
      await page.keyboard.press('ArrowRight');
      await page.waitForFunction(label => [...document.querySelectorAll('pre')].some(el => el.getAttribute('aria-label') === label && el.scrollLeft > 0), name);
      expect(await region.evaluate(el => document.activeElement === el)).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('jumps between public examples with native keyboard focus at %spx', async width => {
  const { ProblemExamples } = await import('../src/components/problem-examples');
  const page = await browser.newPage({ viewport: { width, height: 600 } });
  try {
    const examples = [{ args: ['x'.repeat(600)], expected: 1, explanation: 'First.' }, { args: [2], expected: 2, explanation: 'Second.' }];
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style><main class="shell">${renderToStaticMarkup(<ProblemExamples examples={examples} />)}</main>`);
    const shortcuts = page.getByRole('navigation', { name: 'Example shortcuts' });
    const link = shortcuts.getByRole('link', { name: 'Example 2', exact: true });
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    expect(await link.evaluate(el => document.activeElement === el)).toBe(true);
    const bounds = (await link.boundingBox())!;
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    if (width <= 375) expect(bounds.width).toBeGreaterThan(width - 60);
    await page.keyboard.press('Enter');
    expect(await page.getByRole('heading', { name: 'Example 2', exact: true }).evaluate(el => document.activeElement === el)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.getByRole('region', { name: 'Example 2 input', exact: true }).evaluate(el => document.activeElement === el)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('shows New match first and preserves the keyboard comparison shortcut at %spx',async width=>{
 const page=await browser.newPage({viewport:{width,height:600}});
 try {
  const player={username:'Ada',before:800,after:808,passed:8,total:8,cpu:12,submitted:1000};
  const opponent = {...player, username:'abcdefghijklmnopqrstuvwx', passed:0, cpu:1000, submitted:null};
  await page.setContent(`<style>${readFileSync('src/app/globals.css','utf8')}</style>${renderToStaticMarkup(<Results result={{title:'Relay Capture Charge',completedAt:'2026-12-02T23:45:00Z',outcome:'WIN',players:[player,opponent]}}/>)}`);
  const banner = page.getByRole('region', { name: 'Match outcome' });
  const newMatch = banner.getByRole('link', { name: 'New match' });
  expect(await page.getByRole('link', { name: 'New match' }).count()).toBe(1);
  expect(await newMatch.getAttribute('href')).toBe('/');
  expect(await newMatch.evaluate(el => el.classList.contains('button--primary'))).toBe(true);
  const newMatchBounds = (await newMatch.boundingBox())!;
  expect(newMatchBounds.height).toBeGreaterThanOrEqual(44);
  expect(newMatchBounds.y).toBeGreaterThanOrEqual(0);
  expect(newMatchBounds.y + newMatchBounds.height).toBeLessThanOrEqual(600);
  const link=page.getByRole('link',{name:'Compare players'});
  await newMatch.focus();
  await page.keyboard.press('Tab');
  expect(await link.evaluate(el => el === document.activeElement)).toBe(true);
  const bounds=(await link.boundingBox())!;
  expect(bounds.height).toBeGreaterThanOrEqual(44);
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x+bounds.width).toBeLessThanOrEqual(width);
  await page.keyboard.press('Enter');
  expect(await page.getByRole('heading',{name:'Player comparison'}).evaluate(el=>el===document.activeElement)).toBe(true);
  const comparison = page.getByRole('table', { name: 'Player comparison' });
  expect(await comparison.getByRole('columnheader', { name: `Opponent ${opponent.username}` }).count()).toBe(1);
  const deciding = comparison.getByRole('rowheader', { name: /Hidden tests passed.*Decided the duel/ });
  expect(await deciding.getByText('Decided the duel').isVisible()).toBe(true);
  expect(await deciding.evaluate(el => getComputedStyle(el).boxShadow)).not.toBe('none');
  for (const [metric, values] of [
    ['Hidden tests passed Decided the duel', ['8 / 8', '0 / 8']],
    ['Benchmark CPU', ['12.00 ms', '1000.00 ms']],
    ['Submitted after start', ['1.00 s', 'No submission']],
  ] as const) {
    const row = comparison.getByRole('row').filter({ has: page.getByRole('rowheader', { name: metric }) });
    const cells = row.getByRole('cell');
    const positions = [];
    for (const [index, value] of values.entries()) {
      expect(await cells.nth(index).textContent()).toContain(value);
      positions.push((await cells.nth(index).boundingBox())!);
    }
    expect(positions[0].y).toBeCloseTo(positions[1].y);
    expect(positions[1].x + positions[1].width).toBeLessThanOrEqual(width);
  }
  await page.keyboard.press('Tab');
  expect(await page.getByRole('link',{name:'Ada',exact:true}).evaluate(el=>el===document.activeElement)).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 } finally {await page.close();}
});


it.each([{width: 375, height: 667}, {width: 1280, height: 800}])(
  'shows a polled rematch invitation and both responses at $width × $height', async viewport => {
    const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
    vi.useFakeTimers();
    const snapshot = { outgoing: false, matchId: null, serverNow: '2026-12-02T23:46:00Z' };
    const fetcher = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ ...snapshot, status: 'none', expiresAt: null }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ ...snapshot, status: 'pending', expiresAt: '2026-12-02T23:47:00Z' }) })
      .mockResolvedValue({ ok: true, json: async () => ({ ...snapshot, status: 'cancelled', expiresAt: null }) });
    vi.stubGlobal('fetch', fetcher);
    const player = { username: 'Ada', before: 800, after: 808, passed: 8, total: 8, cpu: 12, submitted: 1000 };
    const view = render(<Results matchId="saved-duel" result={{ title: 'Relay Capture Charge', completedAt: '2026-12-02T23:45:00Z', outcome: 'WIN', players: [player, { ...player, username: 'Bob' }] }}/>);
    try {
      await act(async () => {});
      const results = within(view.container);
      const newMatch = results.getByRole('link', { name: 'New match' });
      expect(newMatch).toHaveClass('button--primary');
      expect(results.queryByRole('heading', { name: 'Rematch invitation' })).toBeNull();
      newMatch.focus();

      await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
      expect(newMatch).toHaveFocus();
      const panel = results.getByRole('region', { name: 'Rematch invitation' });
      expect(within(panel).getByRole('status')).toHaveTextContent('Your opponent invited you');
      expect(within(panel).getByRole('timer')).toHaveTextContent('60s remaining');
      const incomingMarkup = view.container.innerHTML;

      await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
      expect(newMatch).toHaveFocus();
      expect(within(panel).getByRole('status')).toHaveTextContent('The invitation was cancelled');
      expect(within(panel).queryByRole('heading', { name: 'Rematch invitation' })).toBeNull();
      expect(within(panel).queryByRole('button', { name: 'Accept rematch' })).toBeNull();
      expect(within(panel).queryByRole('button', { name: 'Decline' })).toBeNull();
      vi.useRealTimers();

      await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${incomingMarkup}`);
      const accept = page.getByRole('button', { name: 'Accept rematch' });
      const decline = page.getByRole('button', { name: 'Decline' });
      const incoming = page.getByRole('region', { name: 'Rematch invitation' });
      for (const element of [incoming.getByRole('heading'), incoming.getByRole('status'), incoming.getByRole('timer'), accept, decline]) {
        const bounds = (await element.boundingBox())!;
        expect(bounds.y).toBeGreaterThanOrEqual(0);
        expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height);
        expect(bounds.x).toBeGreaterThanOrEqual(0);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
      }
      await page.getByRole('link', { name: 'New match' }).focus();
      for (const element of [page.getByRole('link', { name: 'Compare players' }), accept, decline]) {
        await page.keyboard.press('Tab');
        expect(await element.evaluate(el => el === document.activeElement)).toBe(true);
      }
      expect(await page.evaluate(() => scrollY)).toBe(0);
    } finally {
      view.unmount();
      vi.useRealTimers();
      vi.unstubAllGlobals();
      await page.close();
    }
  },
);

it.each([320, 1280])('distinguishes arena zero, partial and full scores at %spx', async width => {
  const { ArenaProgress } = await import('../src/components/arena-progress');
  const { SubmissionStatus } = await import('../src/components/submission-status');
  const page = await browser.newPage({ viewport: { width, height: 700 } });
  try {
    for (const passed of [0, 3, 8]) {
      await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(<><ArenaProgress player score={{passed,total:8}}/><ArenaProgress score={{passed,total:8}}/><SubmissionStatus submission={{status:'judged',passed,total:8}}/></>)}`);
      const expected = passed === 0 ? 'rgb(255, 170, 163)' : passed === 3 ? 'rgb(229, 181, 103)' : 'rgb(129, 182, 76)';
      for (const badge of await page.locator('.arena-progress-badge, .arena-verdict-badge').all()) {
        expect(await badge.evaluate(el => getComputedStyle(el).color)).toBe(expected);
        expect(await badge.isVisible()).toBe(true);
      }
      expect(await page.locator('.arena-verdict').evaluate(el => getComputedStyle(el).borderLeftColor)).toBe(expected);
      for (const progress of await page.getByRole('progressbar').all()) expect(await progress.evaluate(el => getComputedStyle(el).accentColor)).toBe(expected);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('keeps empty arena progress readable and keyboard navigation clear at %spx', async width => {
  const { ArenaProgress } = await import('../src/components/arena-progress');
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    for (const score of [null, {passed:9,total:8}]) {
      await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(<><button>Before progress</button><ArenaProgress player score={score}/><ArenaProgress score={score}/><button>Submit solution</button></>)}`);
      expect(await page.getByRole('progressbar').count()).toBe(0);
      for (const card of await page.locator('.arena-progress').all()) {
        const bounds = (await card.boundingBox())!;
        expect(bounds.x).toBeGreaterThanOrEqual(0);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
        expect(await card.evaluate(el => getComputedStyle(el).paddingTop)).toBe(width <= 600 ? '16px' : '20px');
        const summary = card.locator('.arena-progress-summary');
        expect(await summary.innerText()).toBe(score ? 'Score unavailable' : 'No judged submission yet');
        expect(await summary.evaluate(el => getComputedStyle(el).fontWeight)).toBe('700');
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.keyboard.press('Tab');
      expect(await page.getByRole('button',{name:'Before progress'}).evaluate(el => el === document.activeElement)).toBe(true);
      await page.keyboard.press('Tab');
      expect(await page.getByRole('button',{name:'Submit solution'}).evaluate(el => el === document.activeElement)).toBe(true);
    }
  } finally { await page.close(); }
});

it.each([320, 375, 1280])('keeps the rank and tie guide readable at %spx', async width => {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(await Leaderboard({ searchParams: Promise.resolve({period:'weekly'}) }))}`);
    const guide = page.locator('.rank-guide');
    const summary = guide.locator('summary');
    expect(await guide.getAttribute('open')).toBeNull();
    expect(await guide.locator('dl').isVisible()).toBe(false);
    expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await summary.focus();
    await page.keyboard.press('Enter');
    expect(await guide.locator('dl').isVisible()).toBe(true);
    expect(await guide.locator('dt').allTextContents()).toEqual(['Shared places', 'Full precision', 'The 100-player limit']);
    for (const row of await guide.locator('dl > div').all()) {
      expect(await row.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect(await row.evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(38, 36, 33)');
      const bounds = (await row.boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    }
    const rows = await guide.locator('dl > div').all();
    const first = (await rows[0].boundingBox())!;
    const second = (await rows[1].boundingBox())!;
    if (width < 400) expect(second.y).toBeGreaterThan(first.y);
    else expect(second.y).toBe(first.y);
    await page.keyboard.press('Space');
    expect(await guide.locator('dl').isVisible()).toBe(false);
    expect(await summary.evaluate(el => el === document.activeElement)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  } finally { await page.close(); }
});

it.each([320, 1280])('keeps username budgets readable at %spx', async width => {
  const { UsernameField } = await import('../src/components/username-field');
  const page = await browser.newPage({ viewport: { width, height: 700 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(<div className="shell"><form className="account-form"><UsernameField mode="signup" /></form></div>)}`);
    const budget = page.locator('.username-budget');
    expect(await budget.innerText()).toContain('At least 3 more characters needed');
    const bounds = (await budget.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    await budget.evaluate(el => el.setAttribute('data-over-limit', 'true'));
    expect(await budget.evaluate(el => getComputedStyle(el).borderTopColor)).toBe(await page.evaluate(() => {
      const el = document.createElement('span');
      el.style.color = 'var(--color-danger)'; document.body.append(el);
      const color = getComputedStyle(el).color; el.remove(); return color;
    }));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { await page.close(); }
});


it.each([320, 1280])('opens independent password privacy guidance by keyboard at %spx', async width => {
  const { PasswordField } = await import('../src/components/password-field');
  const page = await browser.newPage({ viewport: { width, height: 800 } });
  try {
    await page.setContent(`<style>${readFileSync('src/app/globals.css', 'utf8')}</style>${renderToStaticMarkup(<div className="shell"><form className="account-form"><PasswordField mode="login" /></form><form className="account-form"><PasswordField mode="signup" /></form></div>)}`);
    const panels = page.locator('.password-help');
    for (let index = 0; index < 2; index++) {
      const panel = panels.nth(index);
      const summary = panel.locator('summary');
      expect(await panel.getAttribute('open')).toBeNull();
      expect(await page.locator('.password-requirements').nth(index).isVisible()).toBe(true);
      await summary.focus();
      expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await page.keyboard.press('Enter');
      expect(await panel.getAttribute('open')).not.toBeNull();
      expect(await panel.locator('p').isVisible()).toBe(true);
      expect(await panels.nth(1 - index).getAttribute('open')).toBeNull();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.keyboard.press('Space');
      expect(await panel.getAttribute('open')).toBeNull();
      expect(await summary.evaluate(el => document.activeElement === el)).toBe(true);
    }
  } finally { await page.close(); }
});
