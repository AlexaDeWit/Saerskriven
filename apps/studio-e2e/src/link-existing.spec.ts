import { expect, test, type Locator, type Page } from '@playwright/test';
import { nextFrame } from './frame-time.fixtures.js';
import {
  addProperty,
  addRecord,
  existingField,
  existingList,
  existingOptions,
  expandThreat,
  focusedExisting,
  foundRecords,
  openShopperTakeover,
  openTwoDiagrams,
  panelControl,
  panelField,
  recordFinder,
  runFromMenu,
  selectByKeyboard,
  showDetails,
  storefront,
  threatPanel,
} from './studio.fixtures.js';

const offered = {
  first: {
    name: /^The server prices the basket/u,
    toggle: /^Mitigation 2, The server prices the basket/u,
    description: /^The server prices the basket/u,
  },
  middle: {
    name: /^Write an audit entry/u,
    toggle: /^Mitigation 2, Write an audit entry/u,
    description: /^Write an audit entry/u,
  },
  last: {
    name: /^Reservation expiry/u,
    toggle: /^Mitigation 2, Reservation expiry$/u,
    description: /^A reservation lapses/u,
  },
} as const;

const linkedToggle = (page: Page): Locator =>
  threatPanel(page).getByRole('button', { name: /^Mitigation 2(?:,|$)/u });

const finderField = (page: Page): Locator =>
  recordFinder(page).getByRole('textbox');

const openFinder = async (page: Page): Promise<void> => {
  await panelControl(page, 'Add mitigation').click();
  await expect(finderField(page)).toBeFocused();
};

test(
  'a pointer puts the first, middle and last mitigation found on the threat, picked by name',
  { tag: '@phone' },
  async ({ page }) => {
    await openShopperTakeover(page);
    const linked = linkedToggle(page);

    for (const [place, { name, toggle }] of Object.entries(offered)) {
      await test.step(place, async () => {
        await openFinder(page);
        await expect(recordFinder(page)).toBeInViewport({ ratio: 1 });

        await foundRecords(page)
          .and(page.getByRole('button', { name }))
          .click();

        await expect(recordFinder(page)).toHaveCount(0);
        await expect(linked).toHaveAccessibleName(toggle);
        await expect(linked).toBeFocused();

        await runFromMenu(page, 'Undo');
        await expect(linked).toHaveCount(0);
      });
    }
  },
);

test('the keyboard puts the last mitigation found on the threat', async ({
  page,
}) => {
  await openShopperTakeover(page);
  await panelControl(page, 'Add mitigation').focus();
  await page.keyboard.press('Enter');
  await expect(finderField(page)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(focusedExisting(page)).toHaveAccessibleName(offered.first.name);
  await page.keyboard.press('End');
  await expect(focusedExisting(page)).toHaveAccessibleName(offered.last.name);
  await page.keyboard.press('Enter');

  const linked = linkedToggle(page);
  await expect(linked).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(
    panelField(page, 'textbox', 'Mitigation 2 description'),
  ).toHaveValue(offered.last.description);
});

test(
  'the field finds a mitigation through a slip in the middle of its title, offers the text as a new one after it, and types on from the list',
  { tag: '@phone' },
  async ({ page }) => {
    await openShopperTakeover(page);
    await openFinder(page);

    await page.keyboard.type('expirt');
    await expect(foundRecords(page)).toHaveCount(1);
    await expect(
      recordFinder(page).getByRole('button', {
        name: 'New mitigation “expirt”',
        exact: true,
      }),
    ).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await expect(focusedExisting(page)).toHaveAccessibleName(offered.last.name);
    await page.keyboard.press('Backspace');
    await expect(finderField(page)).toBeFocused();
    await expect(finderField(page)).toHaveValue('expir');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');

    await expect(recordFinder(page)).toHaveCount(0);
    await expect(linkedToggle(page)).toHaveAccessibleName(offered.last.toggle);
  },
);

const openPicker = async (page: Page): Promise<Locator> => {
  await openTwoDiagrams(page);
  await selectByKeyboard(page, storefront.shopNetwork);
  await showDetails(page);
  await addProperty(page, 'Contained elements');
  const trigger = existingField(page, 'Contained elements');
  await expect(trigger).toBeFocused();
  await expect(trigger).toBeInViewport({ ratio: 1 });
  await page.mouse.move(0, 0);
  return trigger;
};

test('a list opened again scrolls to the option chosen, and Escape leaves the panel open', async ({
  page,
}) => {
  const trigger = await openPicker(page);
  await page.keyboard.press('Enter');
  await expect(existingOptions(page).first()).toBeFocused();
  const chosen = existingOptions(page).last();
  await page.keyboard.press('End');
  await expect(chosen).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(chosen).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(existingList(page)).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(chosen).toBeFocused();
  await expect(chosen).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');

  await expect(existingList(page)).toHaveCount(0);
  await expect(threatPanel(page)).toBeVisible();
  await expect(trigger).toBeFocused();
});

const scrollOf = async (
  option: Locator,
  toEnd: boolean,
): Promise<{ readonly top: number; readonly end: number }> =>
  option.evaluate((row, scroll) => {
    let box = row.parentElement;
    while (box !== null && box.scrollHeight <= box.clientHeight) {
      box = box.parentElement;
    }
    if (box === null) {
      return { top: Number.NaN, end: Number.NaN };
    }
    if (scroll) {
      box.scrollTop = box.scrollHeight;
    }
    return { top: box.scrollTop, end: box.scrollHeight - box.clientHeight };
  }, toEnd);

test('a list scrolled to its end from the first element offered stays at its end, and the last element is chosen from there', async ({
  page,
}) => {
  const trigger = await openPicker(page);
  await page.keyboard.press('Enter');
  await expect(existingOptions(page).first()).toBeFocused();
  const last = existingOptions(page).last();
  const name = await last.locator('[data-option-label]').innerText();
  await expect(last).not.toBeInViewport({ ratio: 1 });

  const { end } = await scrollOf(last, true);
  expect(end).toBeGreaterThan(0);
  await nextFrame(page);
  await nextFrame(page);
  expect(Math.ceil((await scrollOf(last, false)).top)).toBeGreaterThanOrEqual(
    Math.floor(end),
  );
  await expect(last).toBeInViewport({ ratio: 1 });

  await last.click();
  await expect(last).toHaveAttribute('aria-pressed', 'true');
  await expect(trigger).toContainText(name);
});

/** What single-precision layout rounding can move an edge by, in pixels. */
const layoutRounding = 0.01;

const suffixShownIn = async (holder: Locator): Promise<string> => {
  const suffix = holder.locator('[data-option-suffix]');
  await expect(suffix).toBeVisible();
  const [outer, label, inner] = await holder.evaluate((option) =>
    [
      option,
      option.querySelector('[data-option-label]'),
      option.querySelector('[data-option-suffix]'),
    ].map((part) => {
      const rect = part?.getBoundingClientRect();
      return { y: rect?.y ?? Number.NaN, height: rect?.height ?? 0 };
    }),
  );
  expect(inner.height).toBeGreaterThan(0);
  expect(inner.y).toBeGreaterThanOrEqual(
    label.y + label.height - layoutRounding,
  );
  expect(inner.y).toBeGreaterThanOrEqual(outer.y - layoutRounding);
  expect(inner.y + inner.height).toBeLessThanOrEqual(
    outer.y + outer.height + layoutRounding,
  );
  return (await suffix.textContent()) ?? '';
};

test('two mitigations whose first lines match past the cut stay told apart in the list', async ({
  page,
}) => {
  const shared =
    'Callers forward a bearer token that the proxy holds in memory for the life of the request, and the proxy never writes it to a log, a span or a cache.';
  await openShopperTakeover(page);
  for (const row of [2, 3]) {
    await addRecord(page, 'mitigation', shared);
    await expect(
      panelField(page, 'textbox', `Mitigation ${String(row)} description`),
    ).toBeFocused();
  }

  await selectByKeyboard(page, storefront.webShop);
  await expandThreat(page, storefront.basketPrice);
  await openFinder(page);
  const alike = foundRecords(page).filter({ hasText: shared });
  await expect(alike).toHaveCount(2);
  const suffixes = [];
  for (const option of await alike.all()) {
    await option.scrollIntoViewIfNeeded();
    suffixes.push(await suffixShownIn(option));
  }
  expect(new Set(suffixes).size).toBe(2);
});
