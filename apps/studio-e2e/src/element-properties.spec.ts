import { drawnAt } from '@saerskriven/model/fixtures';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { commandChord } from './chords.fixtures.js';
import { audit } from './accessibility.fixtures.js';
import { canvasSettled } from './canvas.fixtures.js';
import {
  addProperty,
  chooseByKeyboard,
  chooseInPanel,
  existingField,
  existingList,
  existingOptions,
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

const browsing = 'browse the catalogue and fill a basket';

const browse = /^browse the catalogue and fill a basket, flow/u;

const details = async (page: Page, name: RegExp): Promise<void> => {
  await selectByKeyboard(page, name);
  await showDetails(page);
};

const toAdd = (page: Page): Locator =>
  threatPanel(page)
    .getByRole('list', { name: 'Properties to add' })
    .getByRole('button');

const recordFlag = async (
  page: Page,
  label: string,
  answer: 'Yes' | 'No',
): Promise<void> => {
  await addProperty(page, label);
  const flag = panelField(page, 'combobox', label);
  await expect(flag).toBeFocused();
  await expect(flag).toContainText('Yes');
  if (answer === 'No') {
    await chooseInPanel(page, label, 'No');
    await expect(flag).toContainText('No');
  }
};

const recordRelationship = async (
  page: Page,
  label: string,
  target: string,
): Promise<void> => {
  await addProperty(page, label);
  const field = existingField(page, label);
  await expect(field).toBeFocused();
  await expect(field).toContainText('None');
  await field.click();
  const option = existingOptions(page).filter({
    has: page.getByText(target, { exact: true }),
  });
  await option.click();
  await expect(option).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(existingList(page)).toHaveCount(0);
  await expect(field).toContainText(target);
};

test('edits every element kind and preserves security facts through save, undo, redo and reload', async ({
  page,
}) => {
  test.setTimeout(60_000);
  test.info().annotations.push({
    type: 'timeout',
    description:
      'This scenario records all 16 properties across five element kinds, then saves and reloads.',
  });
  await openFile(page, twoDiagramsFile);
  await details(page, storefront.shopper);
  const authentication = panelField(
    page,
    'combobox',
    'Provides authentication',
  );
  await expect(authentication).toHaveCount(0);
  await panelControl(page, 'Add property').focus();
  await page.keyboard.press('Enter');
  await expect(panelControl(page, 'Provides authentication')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(authentication).toBeFocused();
  await expect(authentication).toContainText('Yes');
  await chooseByKeyboard(page, 'ArrowDown');
  await expect(authentication).toContainText('No');

  await details(page, storefront.webShop);
  await recordFlag(page, 'Handles card payments', 'No');
  await recordFlag(page, 'Handles goods or services', 'Yes');
  await recordFlag(page, 'Web application', 'No');
  await addProperty(page, 'Privilege level');
  const privilege = panelField(page, 'textbox', 'Privilege level');
  await expect(privilege).toBeFocused();
  await privilege.fill('operator');
  await privilege.press('Enter');
  await panelControl(page, 'Remove Privilege level').click();
  await expect(privilege).toHaveCount(0);
  await expect(panelControl(page, 'Add property')).toBeFocused();
  await page.keyboard.press(await commandChord(page, 'ControlOrMeta+z'));
  await expect(privilege).toHaveValue('operator');
  await page.keyboard.press(await commandChord(page, 'ControlOrMeta+Shift+z'));
  await expect(privilege).toHaveCount(0);
  await addProperty(page, 'Privilege level');
  await expect(privilege).toHaveValue('');

  await details(page, storefront.catalogue);
  for (const label of [
    'Log store',
    'Encrypted storage',
    'Signed storage',
    'Stores credentials',
    'Stores inventory',
  ]) {
    await recordFlag(page, label, 'No');
  }
  await chooseInPanel(page, 'Encrypted storage', 'Yes');

  await details(page, browse);
  await recordFlag(page, 'Encrypted flow', 'Yes');
  await recordFlag(page, 'Public network', 'No');
  await addProperty(page, 'Protocol');
  const protocol = panelField(page, 'textbox', 'Protocol');
  await protocol.fill('HTTPS');
  await protocol.press('Enter');
  await recordRelationship(page, 'Crossed trust boundaries', 'Shop network');

  await details(page, storefront.shopNetwork);
  await recordRelationship(page, 'Contained elements', 'Catalogue');
  await recordRelationship(page, 'Crossing flows', browsing);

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
  await details(page, browse);
  await expect(protocol).toHaveValue('HTTPS');
  await expect(existingField(page, 'Crossed trust boundaries')).toContainText(
    'Shop network',
  );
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
  for (const word of [
    'Add property',
    'Add assumption',
    'Add link',
    'Add tag',
  ]) {
    await expect(panelControl(page, word)).toBeFocused();
    await page.keyboard.press('Tab');
  }
  await expect(flag).toHaveCount(0);
  await expect(reason).toHaveCount(0);
  await addProperty(page, 'Out of scope');
  await expect(flag).toBeFocused();
  await expect(flag).toContainText('Yes');
  await reason.fill('Run by the payment provider.');
  await reason.press('Tab');
  await chooseInPanel(page, 'Out of scope', 'No');
  await expect(flag).toHaveCount(0);
  await expect(reason).toHaveValue('Run by the payment provider.');
  await expect(panelControl(page, 'Add property')).toBeFocused();
  await page.keyboard.press(await commandChord(page, 'ControlOrMeta+z'));
  await expect(flag).toContainText('Yes');

  await selectByKeyboard(page, /^Card numbers never reach the shop\., note/u);
  await showDetails(page);
  const note = panelField(
    page,
    'textbox',
    'Description of Card numbers never reach the shop.',
  );
  await note.fill('Agreed with the payments team.');
  await note.press('Tab');
  await panelControl(page, 'Add property').click();
  await expect(toAdd(page)).toHaveText(['Out of scope']);
  await toAdd(page).click();
  await expect(flag).toContainText('Yes');
  await expect(panelControl(page, 'Add property')).toHaveCount(0);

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
  await details(page, browse);
  await recordFlag(page, 'Encrypted flow', 'No');
  await addProperty(page, 'Protocol');
  await recordRelationship(page, 'Crossed trust boundaries', 'Shop network');
  await expect(panelField(page, 'combobox', 'Public network')).toHaveCount(0);
  await expect(panelField(page, 'textbox', 'Protocol')).toHaveValue('');
  await panelControl(page, 'Add property').click();
  await expect(toAdd(page)).toHaveText(['Public network', 'Out of scope']);
  await audit(
    page,
    'showing recorded properties and those to add at desktop width',
    '[data-testid="threat-panel"]',
  );
  await page.keyboard.press('Escape');
  await expect(toAdd(page)).toHaveCount(0);
  await expect(panelControl(page, 'Add property')).toBeFocused();

  await page.setViewportSize({ width: 390, height: 844 });
  await details(page, storefront.shopNetwork);
  await addProperty(page, 'Contained elements');
  await expect(existingField(page, 'Crossing flows')).toHaveCount(0);
  const contained = existingField(page, 'Contained elements');
  await expect(contained).toBeFocused();
  await page.keyboard.press('Enter');
  const dispatch = existingOptions(page).filter({
    has: page.getByText('Dispatch', { exact: true }),
  });
  await expect(dispatch).toHaveCount(1);
  await expect(dispatch).toHaveAccessibleName('Dispatch Shipping an order');
  await expect(
    existingOptions(page).filter({
      has: page.getByText('Shop network', { exact: true }),
    }),
  ).toHaveCount(0);
  await audit(
    page,
    'showing what a trust boundary can contain at phone width',
    '[role="dialog"]',
  );
  await page.keyboard.press('Escape');
  await expect(existingList(page)).toHaveCount(0);
  await expect(contained).toBeFocused();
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
  await details(page, browse);
  await recordRelationship(page, 'Crossed trust boundaries', 'Shop network');
  await details(page, storefront.shopNetwork);
  await recordRelationship(page, 'Contained elements', 'Catalogue');
  await recordRelationship(page, 'Crossing flows', browsing);

  await selectByKeyboard(page, storefront.catalogue);
  await page.keyboard.press('Delete');
  await details(page, storefront.shopNetwork);
  const contained = existingField(page, 'Contained elements');
  await expect(contained).toContainText('None');
  await page.keyboard.press(await commandChord(page, 'ControlOrMeta+z'));
  await expect(contained).toContainText('Catalogue');
  await page.keyboard.press(await commandChord(page, 'ControlOrMeta+Shift+z'));
  await expect(contained).toContainText('None');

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
