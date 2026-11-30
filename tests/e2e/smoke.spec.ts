import { expect, test } from '@playwright/test';
// @ts-expect-error -- plain JavaScript test helper
import { mockApi } from '../fixtures/mockApi.mjs';

test('search, overview, games, replay, top players and back', async ({ page, context }) => {
  await mockApi(context);
  await page.clock.setFixedTime(new Date('2026-11-29T12:00:00Z'));
  const errors: string[] = [];
  const engineRequests: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  page.on('request', (request) => request.url().includes('/engine/') && engineRequests.push(request.url()));

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Review every game you play.' })).toBeVisible();
  expect(engineRequests, 'the home page must not load Stockfish').toEqual([]);

  await page.getByRole('textbox', { name: 'Chess.com username' }).fill('demo_player');
  await page.getByRole('button', { name: 'Analyse', exact: true }).click();
  await expect(page).toHaveURL('/player/demo_player');
  await expect(page.getByText('Last 30 days · 26 games')).toBeVisible();
  await expect(page.getByRole('button', { name: '30D' })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('tab', { name: /^Games/ }).click();
  // The first game row (day headings are rows too).
  await page
    .getByRole('row')
    .filter({ has: page.getByRole('button', { name: /Replay/ }) })
    .first()
    .click();
  await expect(page.getByRole('tab', { name: /^Replay · vs/ })).toHaveAttribute('aria-selected', 'true');
  // Opening a review puts its shareable address in the address bar.
  await expect(page).toHaveURL(/\/r\/c\/demo_player\/\d{4}\/\d{2}\/\d+/);
  // When the analysis is done, the Summary offers "Start review →" in place of the progress bar.
  await expect(page.getByRole('button', { name: 'Start review →' })).toBeVisible({ timeout: 90_000 });

  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.getByRole('tab', { name: 'Insights' }).click();
  // Ply 2 is Black's first move.
  await expect(page.getByText(/1… \S+ (is|was) /)).toBeVisible();
  await page.getByRole('button', { name: 'Last move' }).click();
  await page.getByRole('button', { name: 'Previous move' }).click();
  await expect(page.locator('[aria-current="step"]')).toBeVisible();

  await page.getByRole('link', { name: 'Top players', exact: true }).click();
  await expect(page).toHaveURL('/top-players');
  await expect(page.getByText('20 games loaded')).toBeVisible();

  // Back returns to the review, at the move it was on (?m), and Back again to the games list.
  await page.goBack();
  await expect(page).toHaveURL(/\/r\/c\/demo_player\/.*[?&]m=\d+/);
  await expect(page.getByRole('tab', { name: /^Replay · vs/ })).toHaveAttribute('aria-selected', 'true');
  await page.goBack();
  await expect(page).toHaveURL('/player/demo_player');
  await expect(page.getByRole('tab', { name: /^Games/ })).toHaveAttribute('aria-selected', 'true');
  expect(errors).toEqual([]);
});
