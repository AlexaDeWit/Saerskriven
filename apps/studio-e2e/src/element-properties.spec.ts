import { drawnAt } from '@saerskriven/model/fixtures';
import { expect, test, type Page } from '@playwright/test';
import { commandChord } from './chords.fixtures.js';
import { audit } from './accessibility.fixtures.js';
import { canvasSettled } from './canvas.fixtures.js';
import {
  chooseByKeyboard,
  chooseInPanel,
  openFile,
  panelControl,
  panelField,
  savedModel,
  selectByKeyboard,
  showDetails,
  storefront,
  threatPanel,
  twoDiagramsFile,
} from './studio.fixtures.js';

async function properties(page: Page, name: RegExp) {
  await selectByKeyboard(page, name);
  await showDetails(page);
  await threatPanel(page)
    .getByRole('button', { name: 'Security properties' })
    .click();
}

test('edits every element kind and preserves security facts through save, undo, redo and reload', async ({
  page,
}) => {
  test.setTimeout(60_000);
  test.info().annotations.push({
    type: 'timeout',
    description:
      'This scenario commits all 16 properties across five element kinds, then saves and reloads.',
  });
  await openFile(page, twoDiagramsFile);
  await properties(page, storefront.shopper);
  const authentication = threatPanel(page).getByRole('combobox', {
    name: 'Provides authentication',
  });
  await expect(authentication).toContainText('Not recorded');
  await authentication.focus();
  await chooseByKeyboard(page, 'ArrowDown');
  await expect(authentication).toContainText('Yes');
  await chooseInPanel(page, 'Provides authentication', 'No');

  await properties(page, storefront.webShop);
  await chooseInPanel(page, 'Handles card payments', 'No');
  await chooseInPanel(page, 'Handles goods or services', 'Yes');
  await chooseInPanel(page, 'Web application', 'No');
  await chooseInPanel(page, 'Privilege level recording', 'Recorded');
  const privilege = threatPanel(page).getByRole('textbox', {
    name: 'Privilege level',
  });
  await privilege.fill('operator');
  await privilege.press('Enter');
  await chooseInPanel(page, 'Privilege level recording', 'Not recorded');
  await page.keyboard.press(await commandChord(page, 'ControlOrMeta+z'));
  await expect(privilege).toHaveValue('operator');
  await page.keyboard.press(await commandChord(page, 'ControlOrMeta+Shift+z'));
  await expect(privilege).toHaveCount(0);
  await chooseInPanel(page, 'Privilege level recording', 'Recorded');
  await expect(privilege).toHaveValue('');

  await properties(page, storefront.catalogue);
  for (const label of [
    'Log store',
    'Encrypted storage',
    'Signed storage',
    'Stores credentials',
    'Stores inventory',
  ]) {
    await chooseInPanel(page, label, 'No');
  }
  await chooseInPanel(page, 'Encrypted storage', 'Yes');

  await properties(page, /^browse the catalogue and fill a basket, flow/u);
  await chooseInPanel(page, 'Encrypted flow', 'Yes');
  await chooseInPanel(page, 'Public network', 'No');
  await chooseInPanel(page, 'Protocol recording', 'Recorded');
  await threatPanel(page)
    .getByRole('textbox', { name: 'Protocol' })
    .fill('HTTPS');
  await threatPanel(page)
    .getByRole('textbox', { name: 'Protocol' })
    .press('Enter');
  await chooseInPanel(page, 'Crossed trust boundaries recording', 'Recorded');
  await chooseInPanel(page, 'Add to crossed trust boundaries', 'Shop network');
  await threatPanel(page)
    .getByRole('group', { name: 'Crossed trust boundaries', exact: true })
    .getByRole('button', { name: 'Add relationship' })
    .click();

  await properties(page, storefront.shopNetwork);
  await chooseInPanel(page, 'Contained elements recording', 'Recorded');
  await chooseInPanel(page, 'Add to contained elements', 'Catalogue');
  await threatPanel(page)
    .getByRole('group', { name: 'Contained elements', exact: true })
    .getByRole('button', { name: 'Add relationship' })
    .click();
  await chooseInPanel(page, 'Crossing flows recording', 'Recorded');
  await chooseInPanel(
    page,
    'Add to crossing flows',
    'browse the catalogue and fill a basket',
  );
  await threatPanel(page)
    .getByRole('group', { name: 'Crossing flows', exact: true })
    .getByRole('button', { name: 'Add relationship' })
    .click();

  const saved = await savedModel(page);
  const elements = drawnAt(saved);
  expect(elements.find((element) => element.id === 'el-shopper')).toMatchObject(
    {
      providesAuthentication: false,
    },
  );
  expect(
    elements.find((element) => element.id === 'el-web-shop'),
  ).toMatchObject({
    handlesCardPayment: false,
    handlesGoodsOrServices: true,
    isWebApplication: false,
    privilegeLevel: '',
  });
  expect(
    elements.find((element) => element.id === 'el-catalogue'),
  ).toMatchObject({
    isALog: false,
    isEncrypted: true,
    isSigned: false,
    storesCredentials: false,
    storesInventory: false,
  });
  expect(elements.find((element) => element.id === 'el-browse')).toMatchObject({
    protocol: 'HTTPS',
    isEncrypted: true,
    isPublicNetwork: false,
    trustBoundaryIds: ['el-shop-network'],
  });
  expect(
    elements.find((element) => element.id === 'el-shop-network'),
  ).toMatchObject({
    containedElements: ['el-catalogue'],
    crossingFlows: ['el-browse'],
  });
  await page.reload();
  await canvasSettled(page);
  await properties(page, /^browse the catalogue and fill a basket, flow/u);
  await expect(
    threatPanel(page).getByRole('textbox', { name: 'Protocol' }),
  ).toHaveValue('HTTPS');
  await expect(
    threatPanel(page).getByRole('combobox', {
      name: 'Crossed trust boundary 1',
      exact: true,
    }),
  ).toContainText('Shop network');
});

test('edits the description and scope of a process and a note through undo, save and reload', async ({
  page,
}) => {
  await openFile(page, twoDiagramsFile);
  await selectByKeyboard(page, storefront.webShop);
  await showDetails(page);
  const description = panelField(page, 'textbox', 'Description of Web shop');
  const flag = panelField(page, 'combobox', 'Out of scope');
  const reason = panelField(page, 'textbox', 'Reason out of scope');
  await description.fill('Takes orders from the browser.');
  await description.press('Tab');
  await expect(panelControl(page, 'Add link')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(panelField(page, 'textbox', 'New tag')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(panelControl(page, 'Add tag')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(flag).toBeFocused();
  await expect(flag).toContainText('No');
  await expect(reason).toHaveCount(0);
  await chooseInPanel(page, 'Out of scope', 'Yes');
  await reason.fill('Run by the payment provider.');
  await reason.press('Tab');
  await chooseInPanel(page, 'Out of scope', 'No');
  await expect(reason).toHaveValue('Run by the payment provider.');
  await page.keyboard.press(await commandChord(page, 'ControlOrMeta+z'));
  await expect(flag).toContainText('Yes');

  await selectByKeyboard(page, /^Card note, text/u);
  await showDetails(page);
  await expect(
    threatPanel(page).getByRole('button', { name: 'Security properties' }),
  ).toHaveCount(0);
  const note = panelField(page, 'textbox', 'Description of Card note');
  await note.fill('Agreed with the payments team.');
  await note.press('Tab');
  await chooseInPanel(page, 'Out of scope', 'Yes');

  const elements = drawnAt(await savedModel(page));
  expect(
    elements.find((element) => element.id === 'el-web-shop'),
  ).toMatchObject({
    description: 'Takes orders from the browser.',
    outOfScope: true,
    reasonOutOfScope: 'Run by the payment provider.',
  });
  expect(
    elements.find((element) => element.id === 'el-card-note'),
  ).toMatchObject({
    description: 'Agreed with the payments team.',
    outOfScope: true,
    reasonOutOfScope: '',
  });
  await page.reload();
  await canvasSettled(page);
  await selectByKeyboard(page, storefront.webShop);
  await showDetails(page);
  await expect(description).toHaveValue('Takes orders from the browser.');
  await description.fill(
    Array.from(
      { length: 40 },
      (_, index) => `Line ${String(index)} of the web shop's description.`,
    ).join('\n'),
  );
  expect(
    await description.evaluate(
      (node) => node.scrollHeight <= node.clientHeight + 1,
    ),
    'the description grows to fit its text rather than scrolling inside',
  ).toBe(true);
  await expect(reason).toHaveValue('Run by the payment provider.');
});

test('shows recorded and absent states at wide and narrow widths with accessible keyboard controls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 1000 });
  await openFile(page, twoDiagramsFile);
  await properties(page, /^browse the catalogue and fill a basket, flow/u);
  await chooseInPanel(page, 'Encrypted flow', 'No');
  await chooseInPanel(page, 'Protocol recording', 'Recorded');
  await chooseInPanel(page, 'Crossed trust boundaries recording', 'Recorded');
  await chooseInPanel(page, 'Add to crossed trust boundaries', 'Shop network');
  await threatPanel(page)
    .getByRole('button', { name: 'Add relationship' })
    .click();
  await expect(
    threatPanel(page).getByRole('combobox', { name: 'Public network' }),
  ).toContainText('Not recorded');
  await expect(
    threatPanel(page).getByRole('textbox', { name: 'Protocol' }),
  ).toHaveValue('');
  await audit(
    page,
    'showing security properties at desktop width',
    '[data-testid="threat-panel"]',
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await properties(page, storefront.shopNetwork);
  await chooseInPanel(page, 'Contained elements recording', 'Recorded');
  await expect(
    threatPanel(page).getByRole('combobox', {
      name: 'Crossing flows recording',
    }),
  ).toContainText('Not recorded');
  const target = threatPanel(page).getByRole('combobox', {
    name: 'Add to contained elements',
  });
  await target.focus();
  await page.keyboard.press('Enter');
  await expect(
    page
      .getByRole('option')
      .filter({ has: page.getByText('Shop network', { exact: true }) }),
  ).toHaveCount(0);
  const dispatch = page.getByRole('option', {
    name: 'Dispatch Shipping an order',
    exact: true,
  });
  await expect(dispatch).toHaveCount(1);
  await expect(dispatch).toHaveAccessibleName('Dispatch Shipping an order');
  await audit(
    page,
    'showing a relationship listbox at phone width',
    '[role="listbox"]',
  );
  await page.keyboard.press('Escape');
  await expect(target).toBeFocused();
  const bounds = await threatPanel(page).boundingBox();
  expect(bounds).not.toBeNull();
  expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(390);
  expect(
    await threatPanel(page).evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
});

test('deletion and copying update declared relationships through the editor', async ({
  page,
}) => {
  await openFile(page, twoDiagramsFile);
  await properties(page, /^browse the catalogue and fill a basket, flow/u);
  await chooseInPanel(page, 'Crossed trust boundaries recording', 'Recorded');
  await chooseInPanel(page, 'Add to crossed trust boundaries', 'Shop network');
  await threatPanel(page)
    .getByRole('button', { name: 'Add relationship' })
    .click();
  await properties(page, storefront.shopNetwork);
  await chooseInPanel(page, 'Contained elements recording', 'Recorded');
  await chooseInPanel(page, 'Add to contained elements', 'Catalogue');
  await threatPanel(page)
    .getByRole('group', { name: 'Contained elements', exact: true })
    .getByRole('button', { name: 'Add relationship' })
    .click();
  await chooseInPanel(page, 'Crossing flows recording', 'Recorded');
  await chooseInPanel(
    page,
    'Add to crossing flows',
    'browse the catalogue and fill a basket',
  );
  await threatPanel(page)
    .getByRole('group', { name: 'Crossing flows', exact: true })
    .getByRole('button', { name: 'Add relationship' })
    .click();

  await selectByKeyboard(page, storefront.catalogue);
  await page.keyboard.press('Delete');
  await properties(page, storefront.shopNetwork);
  const contained = threatPanel(page).getByRole('combobox', {
    name: 'Contained element 1',
    exact: true,
  });
  await expect(contained).toHaveCount(0);
  await page.keyboard.press(await commandChord(page, 'ControlOrMeta+z'));
  await expect(contained).toContainText('Catalogue');
  await page.keyboard.press(await commandChord(page, 'ControlOrMeta+Shift+z'));
  await expect(contained).toHaveCount(0);

  const boundary = page.locator('.react-flow__node[data-id="el-shop-network"]');
  await boundary.focus();
  await page.keyboard.press(await commandChord(page, 'ControlOrMeta+d'));
  const copied = drawnAt(await savedModel(page));
  const boundaries = copied.filter(
    (element) =>
      element.kind === 'trust-boundary' && element.name === 'Shop network',
  );
  expect(boundaries).toHaveLength(2);
  expect(
    boundaries.find((element) => element.id === 'el-shop-network'),
  ).toMatchObject({ containedElements: [], crossingFlows: ['el-browse'] });
  expect(
    boundaries.find((element) => element.id !== 'el-shop-network'),
  ).toMatchObject({ containedElements: [], crossingFlows: [] });

  await boundary.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Delete');
  const removed = await savedModel(page);
  expect(
    drawnAt(removed).find((element) => element.id === 'el-browse'),
  ).toMatchObject({ trustBoundaryIds: [] });
});
