import { expect, test, type Locator, type Page } from '@playwright/test';
import { placeOf } from './canvas.fixtures.js';
import { commandKey } from './chords.fixtures.js';
import {
  canvasSurface,
  diagramSwitcher,
  menuButton,
  nodeNamed,
  openPlaceholder,
  placeholder,
  selectByKeyboard,
} from './studio.fixtures.js';

const toolsRow = (page: Page): Locator =>
  page.getByRole('toolbar', { name: 'Tools', exact: true });

const accentRow = (page: Page): Locator =>
  page.getByRole('toolbar', { name: 'Accent', exact: true });

const inRow = (row: Locator, name: string): Locator =>
  row.getByRole('button', { name, exact: true });

const inDiagram = (page: Page): Promise<boolean> =>
  page.evaluate(() => document.activeElement?.closest('.react-flow') !== null);

/** Presses Tab from the menu button until focus is in the diagram, and answers how many presses that took. */
const pressesToDiagram = async (page: Page): Promise<number> => {
  await menuButton(page).focus();
  let presses = 0;
  while (presses < 20 && !(await inDiagram(page))) {
    await page.keyboard.press('Tab');
    presses += 1;
  }
  return presses;
};

/** Tabs from the menu button to the accent bar, the card's third stop while something is selected. */
const tabToAccents = async (page: Page): Promise<void> => {
  await menuButton(page).focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(inRow(accentRow(page), 'No accent')).toBeFocused();
};

test('Tab crosses the card in one press a row, and one more for the accent bar while something is selected', async ({
  page,
}) => {
  await openPlaceholder(page);
  expect(await pressesToDiagram(page)).toBe(3);

  await selectByKeyboard(page, placeholder.actor);
  expect(await pressesToDiagram(page)).toBe(4);
});

test('Shift+Tab from the diagram reaches the accent bar, then the tools, then the diagram switcher', async ({
  page,
}) => {
  await openPlaceholder(page);
  await selectByKeyboard(page, placeholder.actor);
  await tabToAccents(page);
  await page.keyboard.press('Tab');
  expect(await inDiagram(page)).toBe(true);

  await page.keyboard.press('Shift+Tab');
  await expect(inRow(accentRow(page), 'No accent')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(inRow(toolsRow(page), 'Select')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(diagramSwitcher(page)).toBeFocused();
});

test('the arrow keys, Home and End move inside the tools row and leave the selection, its place and the tool alone', async ({
  page,
}) => {
  await openPlaceholder(page);
  const actor = await selectByKeyboard(page, placeholder.actor);
  const before = await placeOf(actor);
  const tools = toolsRow(page);
  await inRow(tools, 'Select').focus();

  await page.keyboard.press('ArrowRight');
  await expect(inRow(tools, 'Actor')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(inRow(tools, 'Delete selection')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('End');
  await expect(inRow(tools, 'Hand')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(inRow(tools, 'Delete selection')).toBeFocused();

  await expect(actor).toHaveClass(/selected/u);
  expect(await placeOf(actor)).toBe(before);
  await expect(inRow(tools, 'Select')).toHaveAttribute('aria-pressed', 'true');
});

test('the trash hands focus to the diagram when its press leaves nothing selected', async ({
  page,
}) => {
  await openPlaceholder(page);
  await selectByKeyboard(page, placeholder.actor);
  await inRow(toolsRow(page), 'Delete selection').focus();

  await page.keyboard.press('Enter');

  await expect(nodeNamed(page, placeholder.actor)).toHaveCount(0);
  await expect(canvasSurface(page)).toBeFocused();
});

test('a swatch hands focus to the diagram when Escape clears the selection, once its tooltip is closed', async ({
  page,
}) => {
  await openPlaceholder(page);
  const actor = await selectByKeyboard(page, placeholder.actor);
  await tabToAccents(page);
  await expect(page.getByRole('tooltip')).toHaveCount(1);

  await page.keyboard.press('Escape');
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await expect(inRow(accentRow(page), 'No accent')).toBeFocused();
  await page.keyboard.press('Escape');

  await expect(actor).not.toHaveClass(/selected/u);
  await expect(canvasSurface(page)).toBeFocused();
});

test('a swatch hands focus to the diagram when Delete removes the selection, and when Undo takes away what was selected', async ({
  page,
}) => {
  await openPlaceholder(page);
  await selectByKeyboard(page, placeholder.actor);
  await tabToAccents(page);

  await page.keyboard.press('Delete');
  await expect(nodeNamed(page, placeholder.actor)).toHaveCount(0);
  await expect(canvasSurface(page)).toBeFocused();

  await page.keyboard.press(`${await commandKey(page)}+Z`);
  await selectByKeyboard(page, placeholder.actor);
  await page.keyboard.press(`${await commandKey(page)}+D`);
  await expect(nodeNamed(page, placeholder.actor)).toHaveCount(2);
  await tabToAccents(page);

  await page.keyboard.press(`${await commandKey(page)}+Z`);
  await expect(nodeNamed(page, placeholder.actor)).toHaveCount(1);
  await expect(canvasSurface(page)).toBeFocused();
});
