import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { commandChord, registeredChords } from './chords.fixtures.js';
import {
  attachments,
  closeMenu,
  existingList,
  expandPane,
  expandThreat,
  foundRecords,
  openMenu,
  openPanelActions,
  openPlaceholder,
  openTwoDiagrams,
  panelControl,
  recordFinder,
  selectionToolbar,
  selectNode,
  storefront,
  threatPanel,
} from './studio.fixtures.js';

type Look = { readonly name: string; readonly picture: string };

const looksOf = (page: Page) => {
  const looks: Look[] = [];
  return {
    looks,
    keep: async (name: string): Promise<void> => {
      const picture = await page.screenshot({ animations: 'disabled' });
      looks.push({ name, picture: picture.toString('base64') });
    },
  };
};

const drawSheet = async (
  page: Page,
  looks: readonly Look[],
  path: string,
): Promise<void> => {
  const tile = page.viewportSize() ?? { width: 1280, height: 720 };
  const columns = tile.width < tile.height ? 5 : 2;
  const gap = 24;
  await page.goto('about:blank');
  await page.setViewportSize({
    width: columns * (tile.width + gap) + gap,
    height: tile.height,
  });
  await page.setContent(
    `<meta name="viewport" content="width=device-width">
     <style>
       body { display: flex; flex-wrap: wrap; gap: ${String(gap)}px; margin: ${String(gap)}px; font: 20px sans-serif; background: #ddd; }
       figure { margin: 0; }
       img { display: block; width: ${String(tile.width)}px; }
     </style>
     ${looks
       .map(
         ({ name, picture }) =>
           `<figure><figcaption>${name}</figcaption><img alt="" src="data:image/png;base64,${picture}"></figure>`,
       )
       .join('')}`,
  );
  await page.screenshot({ path, fullPage: true });
};

test(
  "the menus, the shortcut list and an element's threats open, and are drawn on one sheet",
  { tag: '@phone' },
  async ({ page }, testInfo) => {
    const { looks, keep } = looksOf(page);

    await openPlaceholder(page);
    await page.keyboard.press(await commandChord(page, 'ControlOrMeta+a'));
    await expect(selectionToolbar(page, 3)).toBeVisible();
    await keep('Several elements selected');
    await openPanelActions(page, selectionToolbar(page, 3));
    await keep('Their menu');

    await openTwoDiagrams(page);
    await openMenu(page);
    await keep('The menu');
    await closeMenu(page);

    await page.keyboard.press(registeredChords['shortcut-reference'][0]);
    await expect(page.getByTestId('shortcut-reference')).toBeVisible();
    await keep('Keyboard shortcuts');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('shortcut-reference')).toHaveCount(0);

    await selectNode(page, storefront.webShop);
    await expandPane(page);
    await keep('Threats of an element');
    await openPanelActions(page);
    await keep('Menu of an element');
    await closeMenu(page);

    await expandThreat(page, storefront.basketPrice);
    await keep('An open threat');
    await panelControl(page, 'Add mitigation').click();
    await recordFinder(page).getByRole('textbox').fill('sign');
    await expect(foundRecords(page).first()).toBeVisible();
    await keep('Adding a mitigation');
    await page.keyboard.press('Escape');
    await expect(recordFinder(page)).toHaveCount(0);

    await attachments(page).click();
    await expect(existingList(page)).toBeVisible();
    await keep('What a threat is on');
    await page.keyboard.press('Escape');
    await expect(existingList(page)).toHaveCount(0);

    await threatPanel(page)
      .getByRole('button', { name: /^Actions for threat \d+$/u })
      .click();
    await expect(page.getByRole('menu')).toBeVisible();
    await keep('Menu of a threat');

    const width = testInfo.project.name === 'phone' ? 'phone' : 'desktop';
    await drawSheet(
      page,
      looks,
      join(testInfo.project.outputDir, '..', 'looks', `panels-${width}.png`),
    );
  },
);
