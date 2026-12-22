import { expect, test, type Locator, type Page } from '@playwright/test';
import { boxesOverlap, screenBoxOf } from './canvas.fixtures.js';
import { registeredChords } from './chords.fixtures.js';
import {
  featureCompleteFile,
  flowTargets,
  openFile,
  openTwoDiagrams,
  runFromSwitcher,
  selectByKeyboard,
  startFlow,
  storefront,
  threatPanel,
} from './studio.fixtures.js';

const cards = [
  {
    name: 'Web shop Position and size',
    open: async (page: Page): Promise<void> => {
      await page.keyboard.press(registeredChords['edit-geometry'][0]);
    },
  },
  { name: 'Flow from Web shop to', open: startFlow },
];

const expectBeside = async (
  page: Page,
  card: Locator,
  element: Locator,
): Promise<void> => {
  const drawn = await screenBoxOf(card);
  const window = page.viewportSize() ?? { width: 0, height: 0 };
  expect(drawn.x).toBeGreaterThanOrEqual(0);
  expect(drawn.x + drawn.width).toBeLessThanOrEqual(window.width);
  expect(drawn.y + drawn.height).toBeLessThanOrEqual(window.height);
  expect(boxesOverlap(drawn, await screenBoxOf(threatPanel(page)))).toBe(false);
  expect(boxesOverlap(drawn, await screenBoxOf(element))).toBe(false);
};

for (const { name, open } of cards) {
  test(`${name} opens beside the element and clear of the panel, and follows the element as the view zooms`, async ({
    page,
  }) => {
    await openTwoDiagrams(page);
    const element = await selectByKeyboard(page, storefront.webShop);
    const card = page.getByRole('region', { name, exact: true });

    await open(page);

    await expectBeside(page, card, element);
    const before = await screenBoxOf(element);
    await page.mouse.move(20, 400);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, 200);
    await page.keyboard.up('Control');
    await expect
      .poll(async () => (await screenBoxOf(element)).width)
      .toBeLessThan(before.width);
    await expect(async () => {
      await expectBeside(page, card, element);
    }).toPass({ timeout: 5_000 });
  });
}

test(
  'the card stays inside a phone window, above the bar of the folded pane',
  { tag: '@phone-only' },
  async ({ page }) => {
    await openTwoDiagrams(page);
    const element = await selectByKeyboard(page, storefront.webShop);

    for (const { name, open } of cards) {
      await open(page);
      const drawn = await screenBoxOf(
        page.getByRole('region', { name, exact: true }),
      );
      const bar = await screenBoxOf(threatPanel(page));
      expect(drawn.x).toBeGreaterThanOrEqual(0);
      expect(drawn.x + drawn.width).toBeLessThanOrEqual(
        page.viewportSize()?.width ?? 0,
      );
      expect(drawn.y + drawn.height).toBeLessThanOrEqual(bar.y);
      expect(boxesOverlap(drawn, await screenBoxOf(element))).toBe(false);
      await page.keyboard.press('Escape');
    }
  },
);

test('the card keeps its height while the notices of an opened file hang under the chrome card', async ({
  page,
}) => {
  await openFile(page, featureCompleteFile);
  await expect(page.getByTestId('loss-report')).not.toBeEmpty();
  await selectByKeyboard(page, /^Booking service, process/u);

  await page.keyboard.press(registeredChords['edit-geometry'][0]);

  const card = page.getByRole('region', { name: 'Position and size' });
  await expect(
    card.getByRole('button', { name: 'Apply geometry' }),
  ).toBeInViewport({ ratio: 1 });
  expect((await screenBoxOf(card)).height).toBeGreaterThan(150);
});

test('a picker under the chrome card takes the press where an open card stands over it', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  await selectByKeyboard(page, storefront.webShop);
  await page.keyboard.press(registeredChords['edit-geometry'][0]);
  await expect(
    page.getByRole('region', { name: 'Position and size' }),
  ).toBeVisible();

  await runFromSwitcher(page, 'Add existing element');

  const picker = page.getByRole('region', { name: 'Add existing element' });
  const filter = picker.getByRole('textbox');
  await expect(filter).toBeVisible();
  await filter.click();
  await expect(filter).toBeFocused();
});

test('the flow a list is on is drawn before it is chosen, and goes on Escape', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  const webShop = await selectByKeyboard(page, storefront.webShop);
  const preview = page.getByTestId('flow-preview');

  await startFlow(page);
  await flowTargets(page).getByRole('button', { name: 'Catalogue' }).hover();
  await expect(preview).toBeAttached();
  expect(
    boxesOverlap(
      await screenBoxOf(preview.locator('rect')),
      await screenBoxOf(
        page.getByRole('group', { name: storefront.catalogue }),
      ),
    ),
  ).toBe(true);

  await page.keyboard.press('Escape');
  await expect(preview).toHaveCount(0);
  await expect(webShop).toBeFocused();
});
