import { expect, test } from '@playwright/test';
import { commandChord, registeredChords } from './chords.fixtures.js';
import {
  chooseFile,
  openFallback,
  panelField,
  readBack,
  savedByKey,
  selectNode,
  showDetails,
  storefront,
  twoDiagramsFile,
  undoOffered,
} from './studio.fixtures.js';

const typed = ' Paid by card alone.';

test('a save takes the text still being typed, and undo takes back only the typing', async ({
  page,
}) => {
  await openFallback(page);
  await chooseFile(page, twoDiagramsFile);
  await selectNode(page, storefront.webShop);
  await showDetails(page);
  const description = panelField(page, 'textbox', 'Description of Web shop');
  const stored = await description.inputValue();

  await description.click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type(typed);
  await expect(description).toHaveValue(`${stored}${typed}`);

  await expect(async () => {
    await page.keyboard.press(
      await commandChord(page, registeredChords.undo[0]),
    );
    await expect(description).toHaveValue(stored, { timeout: 200 });
  }).toPass();
  expect(await undoOffered(page)).toBe(false);

  await description.click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type(typed);
  const { text } = await savedByKey(
    page,
    await commandChord(page, registeredChords.save[0]),
  );

  await expect(description).toBeFocused();
  expect(
    readBack(text).model.elements.find(({ name }) => name === 'Web shop')
      ?.description,
  ).toBe(`${stored}${typed}`);
});
