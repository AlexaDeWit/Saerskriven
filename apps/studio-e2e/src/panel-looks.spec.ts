import { expect, test, type Page, type TestInfo } from '@playwright/test';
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
} from './studio.fixtures.js';

/** Keeps the screen as a picture in the run's report, where a change to a menu or a panel can be looked at. */
const keep = async (
  page: Page,
  testInfo: TestInfo,
  name: string,
): Promise<void> => {
  await testInfo.attach(`look-${testInfo.project.name}-${name}.png`, {
    body: await page.screenshot({ animations: 'disabled' }),
    contentType: 'image/png',
  });
};

test(
  'the menu, the menu of one element and the shortcut list open, each kept as a picture',
  { tag: '@phone' },
  async ({ page }, testInfo) => {
    await openTwoDiagrams(page);
    await openMenu(page);
    await keep(page, testInfo, 'menu');
    await closeMenu(page);

    await selectNode(page, storefront.webShop);
    await expandPane(page);
    await openPanelActions(page);
    await keep(page, testInfo, 'element-menu');
    await closeMenu(page);

    await page.keyboard.press(registeredChords['shortcut-reference'][0]);
    await expect(page.getByTestId('shortcut-reference')).toBeVisible();
    await keep(page, testInfo, 'shortcuts');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('shortcut-reference')).toHaveCount(0);
  },
);

test(
  'the toolbar of several selected elements and its menu, each kept as a picture',
  { tag: '@phone' },
  async ({ page }, testInfo) => {
    await openPlaceholder(page);
    await page.keyboard.press(await commandChord(page, 'ControlOrMeta+a'));
    await expect(selectionToolbar(page, 3)).toBeVisible();
    await keep(page, testInfo, 'several');
    await openPanelActions(page, selectionToolbar(page, 3));
    await keep(page, testInfo, 'several-menu');
  },
);

test(
  "an element's threats, one open, a record being found and what the threat is on, each kept as a picture",
  { tag: '@phone' },
  async ({ page }, testInfo) => {
    await openTwoDiagrams(page);
    await selectNode(page, storefront.webShop);
    await expandPane(page);
    await keep(page, testInfo, 'threats');

    await expandThreat(page, storefront.basketPrice);
    await keep(page, testInfo, 'open-threat');

    await panelControl(page, 'Add mitigation').click();
    await recordFinder(page).getByRole('textbox').fill('sign');
    await expect(foundRecords(page).first()).toBeVisible();
    await keep(page, testInfo, 'finding-a-mitigation');
    await page.keyboard.press('Escape');

    await attachments(page).click();
    await expect(existingList(page)).toBeVisible();
    await keep(page, testInfo, 'what-a-threat-is-on');
  },
);
