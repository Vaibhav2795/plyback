// Searching for a player on a slow connection: the loading screen at once, straight to their page,
// never the homepage again; problems on the player's page; no second download.
import { expect, test, type Page } from '@playwright/test';
// @ts-expect-error -- plain JavaScript test helper
import { mockApi } from '../fixtures/mockApi.mjs';

/** Chess.com answers 800ms late, like a slow phone connection. */
async function slowChesscom(page: Page) {
  const requests: string[] = [];
  await page.route('https://api.chess.com/**', async (route) => {
    requests.push(route.request().url());
    await new Promise((resolve) => setTimeout(resolve, 800));
    await route.fallback();
  });
  return requests;
}

/** Watches the page for the homepage's headline from now until `until` holds. */
async function homepageSeenUntil(page: Page, until: () => Promise<boolean>) {
  const hero = page.getByRole('heading', { name: 'Review every game you play.' });
  let seen = false;
  for (let i = 0; i < 200 && !(await until()); i++) {
    if (await hero.isVisible().catch(() => false)) seen = true;
    await page.waitForTimeout(25);
  }
  return seen;
}

test('a search on a slow connection goes straight to the player, with no homepage in between', async ({ page, context }) => {
  await mockApi(context);
  await page.clock.setFixedTime(new Date('2026-11-29T12:00:00Z'));
  const requests = await slowChesscom(page);
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Chess.com username' }).fill('demo_player');
  await page.getByRole('button', { name: 'Analyse', exact: true }).click();

  // At once: the loading screen and the player's address, before Chess.com has answered.
  await expect(page.getByRole('status').getByText('Finding player')).toBeVisible({ timeout: 500 });
  await expect(page).toHaveURL('/player/demo_player', { timeout: 1000 });
  const dashboard = page.getByRole('tab', { name: 'Overview' });
  expect(await homepageSeenUntil(page, () => dashboard.isVisible()), 'the homepage showed again while loading').toBe(false);
  await expect(dashboard).toBeVisible();
  const asked = requests.length;

  // Back to the homepage in the app, then the same player from a recent-player chip: shown at
  // once, with no loading screen and nothing fetched again.
  await page.goBack();
  await expect(page).toHaveURL('/');
  await page.getByRole('button', { name: 'demo_player', exact: true }).click();
  await expect(page).toHaveURL('/player/demo_player');
  await expect(dashboard).toBeVisible({ timeout: 500 });
  await expect(page.getByText('Finding player')).toHaveCount(0);
  expect(requests.length, 'the player was downloaded again').toBe(asked);
});

test('a player who can’t be found is reported on their page, with a search box', async ({ page, context }) => {
  await mockApi(context);
  await slowChesscom(page);
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Chess.com username' }).fill('nobody_here');
  await page.getByRole('button', { name: 'Analyse', exact: true }).click();
  await expect(page).toHaveURL('/player/nobody_here', { timeout: 1000 });
  await expect(page.getByRole('heading', { name: "Couldn't load nobody_here from Chess.com" })).toBeVisible();
  await expect(page.getByText('No Chess.com player called “nobody_here”')).toBeVisible();
  // Still on their page, with a search box to try another name.
  await expect(page).toHaveURL('/player/nobody_here');
  await expect(page.getByRole('textbox', { name: 'Chess.com username' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});

test('a name no site allows is caught before asking', async ({ page, context }) => {
  await mockApi(context);
  const requests = await slowChesscom(page);
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Chess.com username' }).fill('two words');
  await page.getByRole('button', { name: 'Analyse', exact: true }).click();
  await expect(page).toHaveURL('/player/two%20words');
  await expect(page.getByText("isn't a Chess.com username")).toBeVisible();
  expect(requests.filter((url) => url.includes('two'))).toEqual([]);
});
