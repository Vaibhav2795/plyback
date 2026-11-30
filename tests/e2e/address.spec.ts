import { expect, test, type Page } from '@playwright/test';
// @ts-expect-error -- plain JavaScript test helper
import { mockApi } from '../fixtures/mockApi.mjs';

/** The move on the board and which piece is on each square (not how it is animating). */
const position = (page: Page) =>
  page.evaluate(() => ({
    move: document.querySelector('[aria-current="step"]')?.textContent?.trim() ?? '',
    pieces: [...document.querySelectorAll('[data-testid="board"] > *')].map((square) => square.innerHTML.match(/--piece-(\w\w)/)?.[1] ?? '').join(' '),
  }));

test('the address bar at move 24 opens the same position in a new tab', async ({ context }) => {
  await mockApi(context);
  // Practice mode would stop at mistakes on the way to move 24.
  await context.addInitScript(() => localStorage.setItem('cr:practice', 'false'));
  const errors: string[] = [];
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));

  // A shared link: the review opens at its own address.
  await page.goto('/r/c/demo_player/2026/10/1049');
  await expect(page.getByRole('tab', { name: /^Replay · vs/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/\/r\/c\/demo_player\/2026\/10\/1049(\?side=b)?$/);
  // The replay screen loads just after its tab appears; wait for it before using the keyboard.
  await expect(page.getByRole('button', { name: 'Next move' })).toBeVisible();

  for (let i = 0; i < 24; i++) await page.keyboard.press('ArrowRight');
  // ?m follows the board without adding history entries.
  await expect(page).toHaveURL(/[?&]m=24$/);
  const historyLength = await page.evaluate(() => history.length);
  const here = await position(page);
  expect(here.move).not.toBe('');

  // Copy the address bar into a new tab.
  const copied = page.url();
  const other = await context.newPage();
  other.on('pageerror', (error) => errors.push(error.message));
  await other.goto(copied);
  await expect(other.getByRole('tab', { name: /^Replay · vs/ })).toHaveAttribute('aria-selected', 'true');
  await expect(other.locator('[aria-current="step"]')).toHaveText(here.move);
  expect(await position(other)).toEqual(here);

  // Back to the start removes ?m; stepping never added history entries.
  await page.keyboard.press('Home');
  await expect(page).toHaveURL(/\/1049(\?side=b)?$/);
  expect(await page.evaluate(() => history.length)).toBe(historyLength);
  expect(errors).toEqual([]);
});

test('plyback.xyz/{Lichess id} opens that game as a review', async ({ page, context }) => {
  await mockApi(context);
  await page.goto('/demo0000');
  await expect(page).toHaveURL('/r/l/demo0000');
  await expect(page.getByRole('tab', { name: /^Replay · vs/ })).toHaveAttribute('aria-selected', 'true');
  await page.goto('/demo0000/black');
  await expect(page).toHaveURL(/\/r\/l\/demo0000\?side=b/);
  // Not a Lichess id: the normal 404.
  const response = await page.goto('/not-a-game-id');
  expect(response?.status()).toBe(404);
});
