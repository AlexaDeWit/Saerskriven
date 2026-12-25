import { expect, test, type Page } from '@playwright/test';
import { boxesOverlap, canvasSettled, screenBoxOf } from './canvas.fixtures.js';
import { commandChord, registeredChords } from './chords.fixtures.js';
import {
  chromeCard,
  editAnnouncement,
  nodeNamed,
  openPlaceholder,
  placeholder,
  refusalLine,
  refuseClipboardWrites,
  selectByKeyboard,
} from './studio.fixtures.js';

const press = async (page: Page, chord: string): Promise<void> => {
  await page.keyboard.press(await commandChord(page, chord));
};

test(
  'a copy the browser blocks draws a line under the card, which lets the pointer through and goes with the next selection',
  { tag: '@phone' },
  async ({ page }) => {
    await openPlaceholder(page);
    await refuseClipboardWrites(page);
    await selectByKeyboard(page, placeholder.actor);
    await canvasSettled(page);
    const card = await screenBoxOf(chromeCard(page));

    await press(page, 'ControlOrMeta+c');

    const line = refusalLine(page);
    await expect(line).toBeVisible();
    await expect(line).toHaveText(
      (await editAnnouncement(page).textContent()) ?? '',
    );
    const drawn = await screenBoxOf(line);
    const width = page.viewportSize()?.width ?? 0;
    expect(drawn.y).toBeGreaterThanOrEqual(card.y + card.height);
    expect(drawn.x).toBeGreaterThanOrEqual(0);
    expect(drawn.x + drawn.width).toBeLessThanOrEqual(width);
    expect(await screenBoxOf(chromeCard(page))).toEqual(card);
    const under = await page.evaluate(
      ({ x, y }) =>
        document.elementFromPoint(x, y)?.closest('.react-flow') instanceof
        Element,
      { x: drawn.x + drawn.width / 2, y: drawn.y + drawn.height / 2 },
    );
    expect(under).toBe(true);

    await selectByKeyboard(page, placeholder.records);

    await expect(line).toHaveCount(0);
  },
);

test('the line of a refusal stands over the open threat register', async ({
  page,
}) => {
  await openPlaceholder(page);
  await refuseClipboardWrites(page);
  await page.keyboard.press(registeredChords['threat-register'][0]);
  const register = page.getByRole('region', { name: 'Threat register' });
  await expect(register).toBeVisible();
  await selectByKeyboard(page, placeholder.actor);

  await press(page, 'ControlOrMeta+c');

  const line = refusalLine(page);
  await expect(line).toBeVisible();
  const drawn = await screenBoxOf(line);
  expect(boxesOverlap(drawn, await screenBoxOf(register))).toBe(true);
  const over = await line.evaluate((node) => {
    node.style.pointerEvents = 'auto';
    const box = node.getBoundingClientRect();
    const at = document.elementFromPoint(
      box.left + 4,
      box.top + box.height / 2,
    );
    node.style.pointerEvents = '';
    return at === node;
  });
  expect(over).toBe(true);
});

test('pasting what no Saerskriven copied, and copying nothing, draw no line', async ({
  page,
}) => {
  await openPlaceholder(page);
  await refuseClipboardWrites(page, 'Words from elsewhere');
  await selectByKeyboard(page, placeholder.actor);

  await press(page, 'ControlOrMeta+v');

  await expect(editAnnouncement(page)).not.toBeEmpty();
  await expect(refusalLine(page)).toHaveCount(0);

  await page.keyboard.press('Escape');
  await expect(nodeNamed(page, placeholder.actor)).not.toHaveClass(/selected/u);
  await press(page, 'ControlOrMeta+c');

  await expect(editAnnouncement(page)).not.toBeEmpty();
  await expect(refusalLine(page)).toHaveCount(0);
});
