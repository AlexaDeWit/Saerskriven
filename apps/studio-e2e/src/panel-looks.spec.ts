import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { commandChord, registeredChords } from './chords.fixtures.js';
import {
  addProperty,
  attachments,
  closeMenu,
  existingList,
  expandPane,
  expandThreat,
  flowTargets,
  foundRecords,
  openFile,
  openMenu,
  openModelPanel,
  openPanelActions,
  openPlaceholder,
  openTwoDiagrams,
  panelControl,
  recordFinder,
  refusalLine,
  refuseClipboardWrites,
  runFromMenu,
  selectionToolbar,
  selectNode,
  showDetails,
  startFlow,
  storefront,
  threatPanel,
  tmbomFile,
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
  "the menus, the shortcut list, an element's pane, the model's and the register open, and are drawn on one sheet",
  { tag: '@phone' },
  async ({ page }, testInfo) => {
    testInfo.setTimeout(60_000);
    testInfo.annotations.push({
      type: 'timeout',
      description:
        'This scenario opens and photographs about twenty panels, then draws them on one sheet.',
    });
    const { looks, keep } = looksOf(page);

    await openPlaceholder(page);
    await page.keyboard.press(await commandChord(page, 'ControlOrMeta+a'));
    await expect(selectionToolbar(page, 3)).toBeVisible();
    await keep('Several elements selected');
    await openPanelActions(page, selectionToolbar(page, 3));
    await keep('Their menu');
    await closeMenu(page);
    await refuseClipboardWrites(page);
    await page.keyboard.press(await commandChord(page, 'ControlOrMeta+c'));
    await expect(refusalLine(page)).toBeVisible();
    await keep('A copy the browser blocked');

    await openTwoDiagrams(page);
    await openMenu(page);
    await keep('The menu');
    await closeMenu(page);

    await page.keyboard.press(registeredChords['shortcut-reference'][0]);
    await expect(page.getByTestId('shortcut-reference')).toBeVisible();
    await keep('Keyboard shortcuts');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('shortcut-reference')).toHaveCount(0);

    const webShop = await selectNode(page, storefront.webShop);
    await keep('An element selected');
    await webShop.press('Shift+F10');
    await expect(page.getByRole('menu')).toBeVisible();
    await keep('Right-click menu of an element');
    await closeMenu(page);
    await page.keyboard.press(registeredChords['edit-geometry'][0]);
    await expect(
      page.getByRole('region', { name: 'Position and size' }),
    ).toBeVisible();
    await keep('Position and size');
    await page.keyboard.press('Escape');
    await startFlow(page);
    await page.keyboard.press('ArrowDown');
    await keep('Drawing a flow');
    await page.keyboard.press('Escape');
    await expect(flowTargets(page)).toHaveCount(0);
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
    await closeMenu(page);

    await showDetails(page);
    await addProperty(page, 'Out of scope');
    await keep('Details of an element');
    await panelControl(page, 'Add property').click();
    await expect(
      threatPanel(page).getByRole('list', { name: 'Properties to add' }),
    ).toBeVisible();
    await keep('Adding a property');
    await page.keyboard.press('Escape');

    await openModelPanel(page);
    await keep('The model');
    await runFromMenu(page, 'Threat register');
    await expect(
      page.getByRole('region', { name: 'Threat register' }),
    ).toBeVisible();
    await keep('Threat register');
    const register = page.getByRole('region', { name: 'Threat register' });
    await register.getByRole('textbox', { name: 'Find' }).fill('proposed');
    await expect(register.locator('[data-found-record]').first()).toBeVisible();
    await keep('Finding a mitigation in the register');

    await openTwoDiagrams(page);
    await page.keyboard.press(registeredChords['add-existing'][0]);
    const picker = page.getByRole('region', { name: 'Add existing element' });
    await picker.getByRole('button', { name: 'Stock' }).click();
    await picker.getByRole('button', { name: 'Dispatch' }).click();
    await expect(
      picker.getByRole('button', { name: 'Bring 1 connecting flow' }),
    ).toBeVisible();
    await keep('Adding elements and their flow');
    await picker
      .getByRole('button', { name: 'Bring 1 connecting flow' })
      .click();
    await picker.getByRole('button', { name: 'Add 2' }).click();
    await page.keyboard.press(registeredChords['add-existing'][0]);
    await picker
      .getByRole('button', { name: 'reserve the stock for the order' })
      .click();
    await keep('Putting a flow back');
    await page.keyboard.press('Escape');

    await openFile(page, tmbomFile);
    const report = page.getByTestId('loss-report');
    await expect(report.locator('summary').first()).toBeVisible();
    await keep('What opening a file changed');
    await report.locator('summary').first().click();
    await expect(report.locator('details[open] li').first()).toBeVisible();
    await keep('One kind of change, opened');

    const width = testInfo.project.name === 'phone' ? 'phone' : 'desktop';
    await drawSheet(
      page,
      looks,
      join(testInfo.project.outputDir, '..', 'looks', `panels-${width}.png`),
    );
  },
);
