import { expect, test } from '@playwright/test';
import { audit } from './accessibility.fixtures.js';
import {
  canvasSettled,
  centreOf,
  screenBoxOf,
  touchDown,
  touchSession,
  touchUp,
} from './canvas.fixtures.js';
import {
  menuItem,
  nameField,
  nodeNamed,
  openTwoDiagrams,
  selectByKeyboard,
  storefront,
} from './studio.fixtures.js';

test('a right click opens the menu of an element at the pointer, and Escape hands focus back to it', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  const webShop = nodeNamed(page, storefront.webShop);
  await canvasSettled(page);
  const at = await centreOf(webShop);

  await webShop.click({ button: 'right' });

  const menu = page.getByRole('menu', { name: 'Actions for Web shop' });
  await expect(menu).toBeVisible();
  await expect(webShop).toHaveClass(/selected/u);
  const drawn = await screenBoxOf(menu);
  expect(Math.abs(drawn.x - at.x)).toBeLessThan(12);
  expect(Math.abs(drawn.y - at.y)).toBeLessThan(12);
  await audit(page, 'showing the menu of an element');

  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(webShop).toBeFocused();
});

test('Shift+F10 opens it from the keyboard, and Rename puts the name in its field', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  const webShop = await selectByKeyboard(page, storefront.webShop);

  await webShop.press('Shift+F10');
  await menuItem(page, 'Rename').click();

  await expect(nameField(page, 'Web shop')).toBeFocused();
});

test('a long press opens it, and lifting the finger leaves it open', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  await canvasSettled(page);
  const session = await touchSession(page);
  const at = await centreOf(nodeNamed(page, storefront.webShop));

  await touchDown(session, at, at);
  await expect(page.getByRole('menu')).toBeVisible();
  await touchUp(session);

  await expect(page.getByRole('menu')).toBeVisible();
  await expect(menuItem(page, 'Rename')).toBeVisible();
});
