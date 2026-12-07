import { expect, test } from '@playwright/test';
// @ts-expect-error -- plain JavaScript test helper
import { mockApi } from '../fixtures/mockApi.mjs';

test('live lobby: tabs, cards, empty state, tournaments, and opening a game', async ({ page, context }) => {
  await mockApi(context);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));

  // The home page's strip shows games still being played, and leads to the lobby.
  await page.goto('/');
  const strip = page.getByRole('region', { name: 'Live now' });
  await expect(strip.getByRole('link', { name: 'Watch TopWhite vs TopBlack' })).toBeVisible();
  await expect(strip.getByRole('link', { name: 'Watch SecondWhite vs SecondBlack' })).toHaveCount(0);
  await strip.getByRole('link', { name: 'See all live games →' }).click();
  await expect(page).toHaveURL('/live');

  await expect(page.getByRole('heading', { name: 'Live now' })).toBeVisible();
  // Tabs in order; with a broadcast live, Tournaments opens first.
  await expect(page.getByRole('tab')).toHaveText(['Tournaments', 'Top rated', 'Blitz', 'Rapid', 'Bullet', 'Classical']);
  await expect(page.getByRole('tab', { name: 'Tournaments' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { name: 'Demo Open 2026' })).toBeVisible();
  // The chosen tab goes in the address, and survives a reload.
  await page.getByRole('tab', { name: 'Top rated' }).click();
  await expect(page).toHaveURL('/live?tab=top');
  await page.reload();
  await expect(page.getByRole('tab', { name: 'Top rated' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('link', { name: 'Watch TopWhite vs TopBlack' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'TopWhite vs TopBlack on lichess.org' })).toHaveAttribute('href', 'https://lichess.org/Blitz001');

  await page.getByRole('tab', { name: 'Blitz' }).click();
  await expect(page).toHaveURL('/live?tab=blitz');
  // A finished game shows its result.
  const finished = page.locator('article', { has: page.getByRole('link', { name: 'Watch SecondWhite vs SecondBlack' }) });
  await expect(finished.getByText('SecondWhite won')).toBeVisible();

  await page.getByRole('tab', { name: 'Classical' }).click();
  await expect(page.getByText('No live classical games right now')).toBeVisible();

  await page.getByRole('tab', { name: 'Tournaments' }).click();
  // The top event, large, opens its top board on Plyback; the rest as cards, with why they rank.
  const top = page.locator('article', { has: page.getByRole('heading', { name: 'Demo Open 2026' }) });
  await expect(top.getByText('Top event')).toBeVisible();
  await expect(top.getByText('1 live game')).toBeVisible();
  await expect(top.getByText('Avg 2775 · 1 GM')).toBeVisible();
  await expect(top.getByRole('link', { name: 'Watch Demo Open 2026' })).toHaveAttribute('href', '/live/broadcast/Round001/Board001');
  const next = page.locator('article', { has: page.getByRole('heading', { name: 'Demo Rapid Cup' }) });
  await expect(next.getByText('Next round in 3h')).toBeVisible();
  await expect(next.getByText('Avg 2410 · 2 GMs')).toBeVisible();
  await expect(next.getByRole('link', { name: 'Watch Demo Rapid Cup on lichess.org' })).toHaveAttribute(
    'href',
    'https://lichess.org/broadcast/demo-rapid/Tour0002',
  );
  // Chips filter: Live now leaves the Open; Top players (2600+) too.
  const filters = page.getByRole('group', { name: 'Filter tournaments' });
  await filters.getByRole('button', { name: 'Live now' }).click();
  await expect(page.getByRole('heading', { name: 'Demo Rapid Cup' })).toHaveCount(0);
  await filters.getByRole('button', { name: 'Top players (avg 2600+)' }).click();
  await expect(page.getByRole('heading', { name: 'Demo Open 2026' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Demo Rapid Cup' })).toHaveCount(0);
  await filters.getByRole('button', { name: 'All' }).click();
  await expect(page.getByRole('heading', { name: 'Demo Rapid Cup' })).toBeVisible();

  // Opening a game: the viewer follows its stream.
  await page.getByRole('tab', { name: 'Top rated' }).click();
  await page.getByRole('link', { name: 'Watch TopWhite vs TopBlack' }).click();
  await expect(page).toHaveURL('/live/game/Blitz001');
  await expect(page.getByRole('heading', { name: 'TopWhite vs TopBlack' })).toBeVisible();
  const moves = page.getByRole('list', { name: 'Moves' });
  await expect(moves.getByRole('button', { name: /^Nf3/ })).toBeVisible();
  await expect(moves.getByRole('button', { name: /^Nf3/ })).toHaveAttribute('aria-current', 'true');
  await page.getByRole('button', { name: 'Previous move' }).click();
  await expect(moves.getByRole('button', { name: /^e5/ })).toHaveAttribute('aria-current', 'true');
  await page.getByRole('button', { name: 'Live', exact: true }).click();
  await expect(moves.getByRole('button', { name: /^Nf3/ })).toHaveAttribute('aria-current', 'true');

  expect(errors).toEqual([]);
});

test('a malformed live game address is a 404', async ({ page, context }) => {
  await mockApi(context);
  const response = await page.goto('/live/game/not-a-game');
  expect(response?.status()).toBe(404);
});

test('broadcast game: opening history, novelty, time, accuracy, players and the round', async ({ page, context }) => {
  await mockApi(context);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));

  await page.goto('/live/broadcast/Round001/Board001');
  await expect(page.getByRole('heading', { name: 'Broadcast, White vs Broadcast, Black' })).toBeVisible();
  // Still being played: "● Live" and the move number on the right of the header.
  await expect(page.getByText('Live · move 5', { exact: true })).toBeVisible();
  await expect(page).toHaveTitle('Broadcast vs Broadcast · Live | Plyback');
  const moves = page.getByRole('list', { name: 'Moves with time spent and time left' });
  // Black to move: their clock runs from the round's think time (2 minutes off 4:10), with a thinking line.
  await expect(page.getByText(/^Thinking · 2m \d\ds$/)).toBeVisible();
  await expect(page.getByText(/^2:(0\d|10)$/)).toBeVisible();
  await expect(page.getByText('Broadcast may be delayed')).toBeVisible();
  const history = page.getByRole('region', { name: 'Opening history' });

  // In theory: how often masters played it, and a notable game on lichess.org.
  await moves.getByRole('button', { name: /^Bb5/ }).click();
  // Stepped back: the clocks at that move, standing still, and no thinking line.
  await expect(page.getByText(/^Thinking/)).toHaveCount(0);
  await expect(history).toContainText('Played 200 times in master games · White scores 63%');
  await expect(history).toContainText('Ruy Lopez: Morphy Defense');
  await expect(history.getByRole('link', { name: 'Kasparov, G. vs Karpov, A., 1990' })).toHaveAttribute('href', 'https://lichess.org/MGame001');

  // The novelty: never in the master database before, with what masters played instead.
  await moves.getByRole('button', { name: /^h4/ }).click();
  await expect(history).toContainText('Novelty');
  await expect(history).toContainText('First time this move appears in the master database.');
  await expect(history).toContainText('Most played instead: Ba4');
  // 4.h4 took 12 minutes: a long think.
  const h4 = moves.getByRole('button', { name: /^h4, novelty, spent 12 min, 1:16:30 left on the clock, long think/ });
  await expect(h4).toBeVisible();
  await expect(h4.locator('[title]')).toHaveAttribute('title', 'Spent 12 min · 1:16:30 left on the clock · long think');
  await expect(moves.getByRole('button', { name: /^Nf6, .*time trouble/ })).toBeVisible();

  // After it: out of book. The book moves are muted, with a divider after the last one.
  await moves.getByRole('button', { name: /^d3/ }).click();
  await expect(history).toContainText('Out of book.');
  await expect(moves.getByRole('button', { name: /^Bb5, book,/ })).toBeVisible({ timeout: 30_000 });
  await expect(moves.getByRole('separator')).toHaveText('Book until move 3 · Ruy Lopez: Morphy Defense');
  // The key under the moves, on one line.
  const key = page.getByRole('list', { name: 'Key to the move times' }).first();
  await expect(key.getByRole('listitem')).toHaveText(['Under each move: time spent · clock left', 'Long think (10m+)', 'Time trouble (under 5m left)']);
  // Each swatch is exactly the colour of the highlighted times in the list.
  const colour = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).color);
  const swatches = await key.locator('[aria-hidden="true"]').evaluateAll((els) => els.map((el) => getComputedStyle(el).backgroundColor));
  expect(swatches).toEqual([await colour('[class*="longThink"]:not([class*="swatch"])'), await colour('[class*="trouble"]:not([class*="swatch"])')]);

  // Below the board: Accuracy, Players and Standings cards, then the round's boards, then the credit.
  const accuracy = page.getByRole('region', { name: 'Accuracy' });
  await expect(accuracy).toContainText('so far');
  // Two rated moves each (the rest are book): too few for a figure.
  await expect(accuracy.getByText('Not enough moves yet')).toHaveCount(2);
  // How accuracy is worked out is in an "i" tooltip, not a note: on hover, and on keyboard focus.
  await expect(accuracy).not.toContainText('Book moves');
  const info = accuracy.getByRole('button', { name: 'About accuracy' });
  const tooltip = page.getByRole('tooltip');
  await expect(tooltip).toBeHidden();
  await info.hover();
  await expect(tooltip).toHaveText(
    /^Based on \d+ rated moves?\. Book and forced moves don't count\.$/,
  );
  await expect(info).toHaveAccessibleDescription(/Based on \d+ rated move/);
  await page.mouse.move(0, 0);
  await expect(tooltip).toBeHidden();
  await info.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(tooltip).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tooltip).toBeHidden();
  const players = page.getByRole('region', { name: 'Players' });
  await expect(players).toContainText('FIDE 2700 · NOR');
  await expect(players.getByRole('link', { name: 'FIDE profile ↗' })).toHaveAttribute('href', 'https://ratings.fide.com/profile/1503014');
  // Standings: the top six, then this game's other player (9th) after a gap; "Show all (10)" unfolds.
  const standingsCard = page.getByRole('region', { name: 'Standings' });
  await expect(standingsCard).toContainText('Second, Board');
  await expect(standingsCard.getByRole('row')).toHaveCount(1 + 6 + 1);
  await expect(standingsCard.getByRole('rowheader', { name: /Broadcast, Black/ })).toBeVisible();
  await expect(standingsCard.getByText('Seventh, Player')).toHaveCount(0);
  await standingsCard.getByRole('button', { name: 'Show all (10)' }).click();
  await expect(standingsCard.getByText('Seventh, Player')).toBeVisible();
  await expect(standingsCard.getByRole('button', { name: 'Show fewer' })).toBeVisible();
  await expect(page.getByText('Live from Lichess Broadcasts · Opening data: Lichess Masters database')).toBeVisible();
  const order = await page.evaluate(() =>
    ['Accuracy', 'Boards in this round'].map((name) => document.querySelector(`[aria-label="${name}"]`)?.getBoundingClientRect().top ?? -1),
  );
  expect(order[0]).toBeGreaterThan(0);
  expect(order[1]).toBeGreaterThan(order[0]);

  // The round's boards: this game marked; tapping another switches to it.
  const boards = page.getByRole('region', { name: 'Boards in this round' });
  await expect(boards.getByRole('link')).toHaveCount(2);
  await expect(boards.getByRole('link', { name: /Second, Board/ }).getByText('Second won')).toBeVisible();
  await expect(boards.getByRole('link', { name: /Broadcast, White/ })).toHaveAttribute('aria-current', 'page');
  await boards.getByRole('link', { name: /Second, Board/ }).click();
  await expect(page).toHaveURL('/live/broadcast/Round001/Board002');
  await expect(page.getByRole('heading', { name: 'Second, Board vs Other, Player' })).toBeVisible();
  // Finished 1-0 with no Termination tag, no mate and time on the clock: who won, no reason.
  const result = page.getByLabel('Result: Second won · 1-0');
  await expect(result).toBeVisible();
  await expect(result).not.toContainText(' by ');
  await expect(page.getByText('Won', { exact: true })).toHaveCount(1);
  await expect(page).toHaveTitle('Second vs Other · Second won | Plyback');

  expect(errors).toEqual([]);
});

test('broadcast game on a phone: one screen, with the extras in Game details', async ({ page, context }) => {
  await mockApi(context);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/live/broadcast/Round001/Board001');
  const strip = page.getByRole('list', { name: 'Moves' });
  await strip.getByRole('button', { name: /h4/ }).click();
  await expect(page.getByRole('region', { name: 'Coaching' })).toContainText('First time this move appears in the master database');
  // The page itself doesn't scroll.
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(true);
  await page.getByRole('button', { name: 'Game details' }).click();
  const sheet = page.getByRole('dialog', { name: 'Game details' });
  await expect(sheet.getByRole('region', { name: 'Opening history' })).toContainText('Most played instead: Ba4');
  // Accuracy's "i": a tap opens the tooltip (inside the screen), a tap elsewhere closes it, and Esc
  // closes the tooltip before the sheet.
  await sheet.getByRole('tab', { name: 'Accuracy' }).click();
  const info = sheet.getByRole('button', { name: 'About accuracy' });
  const tooltip = page.getByRole('tooltip');
  await info.click();
  await expect(tooltip).toBeVisible();
  const box = await tooltip.boundingBox();
  expect(box && box.x >= 0 && box.x + box.width <= 390).toBe(true);
  await sheet.getByRole('heading', { name: 'Game details' }).click();
  await expect(tooltip).toBeHidden();
  await info.click();
  await page.keyboard.press('Escape');
  await expect(tooltip).toBeHidden();
  await expect(sheet).toBeVisible();
  await sheet.getByRole('tab', { name: 'Players' }).click();
  await expect(sheet.getByRole('region', { name: 'Players' })).toContainText('NOR');
  await page.keyboard.press('Escape');
  // "Boards (2)" in the header opens the sheet on the Boards tab.
  await page.getByRole('button', { name: 'Boards (2)' }).click();
  await expect(sheet.getByRole('tab', { name: 'Boards' })).toHaveAttribute('aria-selected', 'true');
  await expect(sheet.getByRole('region', { name: 'Boards in this round' }).getByRole('link')).toHaveCount(2);
});

test('a round with one game has no boards row, Boards tab or button', async ({ page, context }) => {
  await mockApi(context);
  await page.goto('/live/broadcast/Round002/Match001');
  await expect(page.getByRole('heading', { name: 'Champion, One vs Challenger, Two' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Players' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Boards in this round' })).toHaveCount(0);
  // No standings: no Standings card.
  await expect(page.getByRole('region', { name: 'Standings' })).toHaveCount(0);
  // On a phone: no Boards button, and the sheet has no Boards or Standings tab.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: /^Boards/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Game details' }).click();
  await expect(page.getByRole('dialog', { name: 'Game details' }).getByRole('tab')).toHaveText(['Moves', 'Accuracy', 'Players']);
});

test('a malformed broadcast game address is a 404', async ({ page, context }) => {
  await mockApi(context);
  const response = await page.goto('/live/broadcast/Round001/bad');
  expect(response?.status()).toBe(404);
});
