import { expect, test, type Locator, type Page } from '@playwright/test';
import { screenBoxOf } from './canvas.fixtures.js';
import { nextFrame } from './frame-time.fixtures.js';
import {
  expandThreat,
  existingField,
  existingList,
  existingOptions,
  focusedExisting,
  openShopperTakeover,
  panelControl,
  panelField,
  runFromMenu,
  selectByKeyboard,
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

const openPicker = async (page: Page) => {
  await openShopperTakeover(page);
  const trigger = existingField(page, 'Existing mitigation');
  await trigger.scrollIntoViewIfNeeded();
  await expect(trigger).toBeInViewport({ ratio: 1 });
  await page.mouse.move(0, 0);
  return trigger;
};

test(
  'a pointer links the first, middle and last mitigation offered, picked by name',
  { tag: '@phone' },
  async ({ page }) => {
    const trigger = await openPicker(page);
    const linked = linkedToggle(page);

    for (const [place, { name, toggle }] of Object.entries(offered)) {
      await test.step(place, async () => {
        await trigger.scrollIntoViewIfNeeded();
        await trigger.click();
        const list = existingList(page);
        await expect(list).toBeInViewport({ ratio: 1 });

        await list.getByRole('button', { name }).click();
        await expect(list).toHaveCount(0);
        await panelControl(page, 'Link existing mitigation').click();

        await expect(linked).toHaveAccessibleName(toggle);
        await expect(linked).toBeFocused();

        await runFromMenu(page, 'Undo');
        await expect(linked).toHaveCount(0);
      });
    }
  },
);

test('the keyboard links the last mitigation offered', async ({ page }) => {
  const trigger = await openPicker(page);
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(existingList(page)).toBeVisible();
  await page.keyboard.press('End');
  await expect(focusedExisting(page)).toHaveAccessibleName(offered.last.name);
  await page.keyboard.press('Enter');
  await expect(existingList(page)).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');

  const linked = linkedToggle(page);
  await expect(linked).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(
    panelField(page, 'textbox', 'Mitigation 2 description'),
  ).toHaveValue(offered.last.description);
});

const filterField = (page: Page): Locator =>
  page.getByRole('dialog').getByRole('textbox', { name: 'Filter' });

test(
  'an opened list takes no text focus until something is typed, finds a mitigation through a slip in the middle of its title, and links it',
  { tag: '@phone' },
  async ({ page }) => {
    const trigger = await openPicker(page);
    await trigger.click();
    await expect(focusedExisting(page)).toHaveAccessibleName(
      offered.first.name,
    );

    const { y } = await screenBoxOf(filterField(page));
    await page.keyboard.type('expirt');
    await expect(filterField(page)).toBeFocused();
    await expect(filterField(page)).toHaveValue('expirt');
    await expect(existingOptions(page)).toHaveCount(1);
    expect((await screenBoxOf(filterField(page))).y).toBeCloseTo(y, 0);
    await page.keyboard.press('ArrowDown');
    await expect(focusedExisting(page)).toHaveAccessibleName(offered.last.name);
    await page.keyboard.press('Backspace');
    await expect(filterField(page)).toBeFocused();
    await expect(filterField(page)).toHaveValue('expir');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');

    await expect(existingList(page)).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await panelControl(page, 'Link existing mitigation').click();
    await expect(linkedToggle(page)).toHaveAccessibleName(offered.last.toggle);
  },
);

test('a list opened again scrolls to the option chosen, and Escape leaves the panel open', async ({
  page,
}) => {
  const trigger = await openPicker(page);
  await trigger.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');

  await expect(focusedExisting(page)).toHaveAccessibleName(offered.last.name);
  await expect(focusedExisting(page)).toBeInViewport({ ratio: 1 });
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

test('a list scrolled to its end from the first mitigation offered stays at its end, and the last mitigation links from there', async ({
  page,
}) => {
  const trigger = await openPicker(page);
  await trigger.focus();
  await page.keyboard.press('Enter');
  const list = existingList(page);
  await expect(focusedExisting(page)).toHaveAccessibleName(offered.first.name);
  const last = list.getByRole('button', { name: offered.last.name });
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
  await expect(list).toHaveCount(0);
  await panelControl(page, 'Link existing mitigation').click();
  await expect(linkedToggle(page)).toHaveAccessibleName(offered.last.toggle);
});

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
  expect(inner.y).toBeGreaterThanOrEqual(label.y + label.height);
  expect(inner.y).toBeGreaterThanOrEqual(outer.y);
  expect(inner.y + inner.height).toBeLessThanOrEqual(outer.y + outer.height);
  return (await suffix.textContent()) ?? '';
};

test('two mitigations whose first lines match past the cut stay told apart in the list and the trigger', async ({
  page,
}) => {
  const shared =
    'Callers forward a bearer token that the proxy holds in memory for the life of the request, and the proxy never writes it to a log, a span or a cache.';
  await openShopperTakeover(page);
  for (const row of [2, 3]) {
    await panelControl(page, 'Add mitigation').click();
    await page.keyboard.insertText(shared);
    await page.keyboard.press('Tab');
    await expect(
      panelField(page, 'textbox', `Mitigation ${String(row)} description`),
    ).toBeFocused();
  }

  await selectByKeyboard(page, storefront.webShop);
  await expandThreat(page, storefront.basketPrice);
  const trigger = existingField(page, 'Existing mitigation');
  await trigger.scrollIntoViewIfNeeded();
  await trigger.click();
  const alike = existingOptions(page).filter({ hasText: shared });
  await expect(alike).toHaveCount(2);
  const suffixes = [];
  for (const option of await alike.all()) {
    await option.scrollIntoViewIfNeeded();
    suffixes.push(await suffixShownIn(option));
  }
  expect(new Set(suffixes).size).toBe(2);

  await alike.last().click();
  await expect(existingList(page)).toHaveCount(0);
  expect(await suffixShownIn(trigger)).toBe(suffixes[1]);
});
