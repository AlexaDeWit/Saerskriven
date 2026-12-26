import { expect, test, type Locator, type Page } from '@playwright/test';
import { softHyphen } from '@saerskriven/model/fixtures';
import { edgesOf, onScreen } from './canvas.fixtures.js';
import { registeredChords } from './chords.fixtures.js';
import {
  diagramSwitcher,
  editAnnouncement,
  nodeNamed,
  modelPanel,
  openModelPanel,
  openMenu,
  menuItem,
  openFallback,
  openTwoDiagrams,
  panelControl,
  pinnedFacts,
  placeholder,
  runFromMenu,
  selectByKeyboard,
  selectNode,
  showDetails,
  storefront,
  threatPanel,
  runFromPanel,
} from './studio.fixtures.js';

const register = (page: Page): Locator =>
  page.getByRole('region', { name: 'Threat register', exact: true });

const rows = (page: Page): Locator =>
  register(page).locator('tbody').getByRole('row');

const row = (page: Page, title: string): Locator =>
  rows(page).filter({
    has: page.getByRole('button', { name: title, exact: true }),
  });

const chooser = (page: Page, title: string): Locator =>
  register(page).getByRole('button', { name: title, exact: true });

const modelSummary = (page: Page, title: RegExp): Locator =>
  modelPanel(page).getByRole('button', { name: title });

const registerLine = (page: Page): Locator =>
  modelPanel(page).getByRole('button', { name: /^Threat register \d/u });

const denied = 'Shopper denies placing an order';

const refund = 'Refund policy abused';

const wholeInModelPane = async (
  page: Page,
  summary: Locator,
): Promise<boolean> => {
  const pane = await edgesOf(
    modelPanel(page).locator(':scope > div:last-child > div:first-child'),
  );
  const drawn = await pinnedFacts(summary);
  return drawn.top >= pane.top - 0.5 && drawn.bottom <= pane.bottom + 0.5;
};

const pressR = async (page: Page): Promise<void> => {
  const [shortcut] = registeredChords['threat-register'];
  await page.keyboard.press(shortcut);
};

test('R opens the register left of the panel, a chosen row opens its threat landed on the model panel beside the register still open, and Escape leaves that panel open', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  await selectNode(page, storefront.shopper);

  await pressR(page);

  await expect(register(page)).toBeVisible();
  await expect(
    chooser(page, 'Account takeover by credential stuffing'),
  ).toBeFocused();
  await expect(rows(page).getByRole('rowheader')).toHaveText([
    '1',
    '10',
    '8',
    '9',
    '11',
    '7',
    '3',
    '4',
    '2',
    '6',
  ]);
  await expect(
    row(page, refund)
      .getByRole('cell')
      .first()
      .getByText('No element', { exact: true }),
  ).toBeVisible();
  const beside = await edgesOf(threatPanel(page));
  const drawn = await edgesOf(register(page));
  expect(drawn.right).toBeLessThan(beside.left);
  expect(drawn.top).toBeCloseTo(beside.top, 0);

  await chooser(page, denied).click();

  const opened = modelSummary(page, storefront.orderDenied);
  await expect(opened).toHaveAttribute('aria-expanded', 'true');
  await expect(modelPanel(page).locator('[data-threat-item]')).toHaveCount(1);
  await expect.poll(() => wholeInModelPane(page, opened)).toBe(true);
  await expect(register(page)).toBeVisible();
  await expect(chooser(page, denied)).toHaveAttribute('aria-current', 'true');
  await expect(chooser(page, denied)).toBeFocused();
  await expect(editAnnouncement(page)).toContainText('6');
  expect((await edgesOf(register(page))).right).toBeLessThan(
    (await edgesOf(modelPanel(page))).left,
  );

  await page.keyboard.press('Escape');

  await expect(register(page)).toHaveCount(0);
  await expect(modelPanel(page)).toBeVisible();
  await expect(opened).toBeFocused();
});

test("the menu opens the register, and an element's name closes it and selects that element on its own diagram", async ({
  page,
}) => {
  await openTwoDiagrams(page);

  await runFromMenu(page, 'Threat register');
  await expect(register(page)).toBeVisible();
  await expect(diagramSwitcher(page)).toContainText('Taking an order');

  await row(page, 'Courier learns more than the address')
    .getByRole('button', { name: 'Courier', exact: true })
    .click();

  await expect(register(page)).toHaveCount(0);
  await expect(diagramSwitcher(page)).toContainText('Shipping an order');
  const courier = nodeNamed(page, /^Courier, actor/u);
  await expect(courier).toHaveClass(/selected/u);
  await expect(courier).toBeFocused();
  await expect(
    threatPanel(page).getByRole('heading', { name: 'Courier', exact: true }),
  ).toBeVisible();
});

test("a flow's card under the register is off the Tab path, and Change flow source closes the register to open its card", async ({
  page,
}) => {
  await openFallback(page);
  await selectByKeyboard(page, placeholder.records);
  const card = page.getByRole('region', { name: 'Reconnect flow' });
  await expect(card).toBeVisible();

  await pressR(page);
  await expect(register(page)).toBeVisible();
  for (const control of [
    register(page).getByRole('button', {
      name: 'Close threat register',
      exact: true,
    }),
    register(page).getByRole('combobox', { name: 'Status' }),
    register(page).getByRole('combobox', { name: 'Severity' }),
    register(page).getByRole('textbox', { name: 'Find' }),
  ]) {
    await page.keyboard.press('Shift+Tab');
    await expect(control).toBeFocused();
  }
  await page.keyboard.press('Shift+Tab');
  expect(
    await card.evaluate((section) => section.contains(document.activeElement)),
  ).toBe(false);

  await pressR(page);
  await page.keyboard.press(registeredChords['reconnect-source'][0]);

  await expect(register(page)).toHaveCount(0);
  const endpoint = page.getByRole('region', {
    name: 'Change flow source',
  });
  await expect(endpoint).toBeVisible();
  await expect
    .poll(() =>
      endpoint.evaluate((section) => section.contains(document.activeElement)),
    )
    .toBe(true);
});

test('Escape hands focus back to the card control under the register that R was pressed from', async ({
  page,
}) => {
  await openFallback(page);
  await selectByKeyboard(page, placeholder.records);
  const reverse = page
    .getByRole('region', { name: 'Reconnect flow' })
    .getByRole('button', { name: 'Reverse flow', exact: true });
  await reverse.focus();

  await pressR(page);
  await expect(register(page)).toBeVisible();
  await page.keyboard.press('Escape');

  await expect(register(page)).toHaveCount(0);
  await expect(reverse).toBeFocused();
});

test('R typed into a field stays in the field', async ({ page }) => {
  await openTwoDiagrams(page);
  await openModelPanel(page);
  const title = modelPanel(page).getByRole('textbox', {
    name: 'Model title',
    exact: true,
  });
  const before = await title.inputValue();
  await title.focus();
  await page.keyboard.press('End');

  await pressR(page);

  await expect(title).toHaveValue(`${before}r`);
  await expect(register(page)).toHaveCount(0);
});

test(
  'the register stays inside the window, and Close closes it',
  { tag: '@phone' },
  async ({ page }) => {
    await openTwoDiagrams(page);

    await pressR(page);

    const drawn = await edgesOf(register(page));
    const width = page.viewportSize()?.width ?? 0;
    expect(drawn.left).toBeGreaterThanOrEqual(0);
    expect(drawn.right).toBeLessThanOrEqual(width);
    const close = register(page).getByRole('button', {
      name: 'Close threat register',
      exact: true,
    });
    await onScreen(close);
    await onScreen(chooser(page, 'Account takeover by credential stuffing'));

    await close.click();

    await expect(register(page)).toHaveCount(0);
  },
);

test(
  'a chosen row closes a register that hides the model panel, with focus on its threat shown there, and is marked as the register opens again',
  { tag: '@phone-only' },
  async ({ page }) => {
    await openTwoDiagrams(page);
    await pressR(page);

    await chooser(page, denied).click();

    await expect(register(page)).toHaveCount(0);
    const opened = modelSummary(page, storefront.orderDenied);
    await expect(opened).toHaveAttribute('aria-expanded', 'true');
    await expect(opened).toBeFocused();
    await expect.poll(() => wholeInModelPane(page, opened)).toBe(true);
    await onScreen(opened);
    await expect(editAnnouncement(page)).toContainText('6');

    await pressR(page);

    await expect(chooser(page, denied)).toHaveAttribute('aria-current', 'true');
    await expect(chooser(page, denied)).toBeFocused();
  },
);

test(
  'a row the model panel refuses closes a register that hides it, with focus on the field holding the refused text, and the register opens again with no row marked',
  { tag: '@phone-only' },
  async ({ page }) => {
    await openTwoDiagrams(page);
    await pressR(page);
    await chooser(page, denied).click();
    const held = modelPanel(page).getByRole('textbox', {
      name: 'Description',
      exact: true,
    });
    await held.fill(`Draft${softHyphen}text`);
    await held.press('Tab');
    await expect(held).toHaveAttribute('aria-invalid', 'true');

    await pressR(page);
    await chooser(page, refund).click();

    await expect(register(page)).toHaveCount(0);
    await expect(held).toBeFocused();
    await expect(held).toHaveValue(`Draft${softHyphen}text`);
    await expect(held).toHaveAttribute('aria-invalid', 'true');
    await onScreen(held);
    await expect(modelSummary(page, storefront.refundAbuse)).toHaveCount(0);

    await test.step('no row is marked as the register opens again, and a row refused then keeps the refused text', async () => {
      await runFromMenu(page, 'Threat register');
      await expect(register(page)).toBeVisible();
      await expect(register(page).locator('[aria-current]')).toHaveCount(0);

      await chooser(page, refund).click();

      await expect(register(page)).toHaveCount(0);
      await expect(held).toBeFocused();
      await expect(held).toHaveValue(`Draft${softHyphen}text`);
    });

    await test.step('a row refused while the model panel is closed opens the panel on the refused text', async () => {
      await modelPanel(page)
        .getByRole('button', { name: 'Close model panel', exact: true })
        .click();
      await expect(modelPanel(page)).toHaveCount(0);
      await runFromMenu(page, 'Threat register');

      await chooser(page, refund).click();

      await expect(register(page)).toHaveCount(0);
      await expect(held).toBeFocused();
      await expect(held).toHaveValue(`Draft${softHyphen}text`);
    });
  },
);

test(
  'the model panel under a register as wide as the window is off the Tab path until the register closes',
  { tag: '@phone-only' },
  async ({ page }) => {
    await openTwoDiagrams(page);
    await openModelPanel(page);
    await expect(registerLine(page)).toBeFocused();
    await pressR(page);
    const covered = page.getByRole('region', {
      name: 'Model',
      exact: true,
      includeHidden: true,
    });
    await expect(covered).toHaveCount(1);
    await expect(covered).toBeHidden();
    const inModelPanel = (): Promise<boolean> =>
      covered.evaluate((section) => section.contains(document.activeElement));

    await rows(page).last().getByRole('button').last().focus();
    await page.keyboard.press('Tab');

    expect(await inModelPanel()).toBe(false);

    await chooser(page, refund).focus();
    await page.keyboard.press('Escape');
    await expect(register(page)).toHaveCount(0);
    await expect(covered).toBeVisible();
    await expect(registerLine(page)).toBeFocused();
  },
);

test(
  'the register line of the model panel opens the register on its first row, and Close returns focus to the line',
  { tag: '@phone' },
  async ({ page }) => {
    await openTwoDiagrams(page);
    await openModelPanel(page);
    const line = registerLine(page);
    await expect(line).toBeFocused();
    await expect(line).toContainText('Threat register 10');
    await expect(line).toContainText('Open 6');

    await page.keyboard.press('Enter');

    await expect(register(page)).toBeVisible();
    await expect(
      chooser(page, 'Account takeover by credential stuffing'),
    ).toBeFocused();
    await expect(rows(page)).toHaveCount(10);

    await register(page)
      .getByRole('button', { name: 'Close threat register', exact: true })
      .click();

    await expect(register(page)).toHaveCount(0);
    await expect(line).toBeFocused();
  },
);

test(
  'a row folds its severity and status under its title, and the register has no sideways scrolling',
  { tag: '@phone-only' },
  async ({ page }) => {
    await openTwoDiagrams(page);
    await pressR(page);
    await expect(rows(page)).toHaveCount(10);

    const scroller = await register(page)
      .getByRole('table')
      .evaluate((table) => {
        let pane = table.parentElement;
        while (pane !== null && getComputedStyle(pane).overflowY !== 'auto') {
          pane = pane.parentElement;
        }
        return {
          content: pane?.scrollWidth ?? Number.NaN,
          room: pane?.clientWidth ?? Number.NaN,
        };
      });
    expect(scroller.content).toBeLessThanOrEqual(scroller.room);

    const title = await edgesOf(chooser(page, denied));
    for (const mark of ['[data-severity]', '[data-status]']) {
      const drawn = await edgesOf(row(page, denied).locator(mark));
      expect(drawn.top).toBeGreaterThanOrEqual(title.bottom);
    }
  },
);

test(
  'the explicitly opened menu takes pointer input above the register and editor',
  { tag: '@phone' },
  async ({ page }) => {
    await openTwoDiagrams(page);
    await pressR(page);
    await openMenu(page);
    const item = menuItem(page, 'Threat register');
    await expect(item).toBeVisible();
    await onScreen(item);
    await item.click();
    await expect(register(page)).toBeVisible();

    await chooser(page, refund).click();
    if (await register(page).isVisible()) {
      await page.keyboard.press('Escape');
    }
    const actions = modelPanel(page).getByRole('button', {
      name: /^Actions for (?!threat \d)/u,
    });
    if (await actions.isVisible()) {
      await runFromPanel(page, 'Widen pane', modelPanel(page));
    }
    await openMenu(page);
    await onScreen(item);
    await item.click();
    await expect(register(page)).toBeVisible();
    await expect(rows(page)).toHaveCount(10);
  },
);

test(
  "a tag added on an element's Details tab is offered by the register's Tag filter, which keeps the threats on that element",
  { tag: '@phone' },
  async ({ page }) => {
    await openTwoDiagrams(page);
    await selectNode(page, storefront.shopper);
    await showDetails(page);
    await panelControl(page, 'Add tag').click();
    const tags = threatPanel(page).getByRole('group', { name: /^Tags/u });
    await tags.getByRole('textbox', { name: 'New tag' }).fill('  web v2 ');
    await tags.getByRole('textbox', { name: 'New tag' }).press('Enter');
    await expect(tags.getByText('web v2', { exact: true })).toBeVisible();

    await runFromMenu(page, 'Threat register');
    const filter = register(page).getByRole('combobox', { name: 'Tag' });
    await onScreen(filter);
    await filter.selectOption('web v2');

    await expect(rows(page)).toHaveCount(1);
    await expect(
      chooser(page, 'Account takeover by credential stuffing'),
    ).toBeVisible();
    await expect(register(page).getByRole('heading')).toContainText('1 of');

    await filter.selectOption('');
    await expect(rows(page)).not.toHaveCount(1);
  },
);

test(
  'the register finds threats by a word of a row and by status, and offers every threat back where none is left',
  { tag: '@phone' },
  async ({ page }) => {
    await openTwoDiagrams(page);
    await runFromMenu(page, 'Threat register');
    const all = await rows(page).count();
    const find = register(page).getByRole('textbox', { name: 'Find' });

    await find.fill('stufing');
    await expect(rows(page)).toHaveCount(1);
    await expect(
      chooser(page, 'Account takeover by credential stuffing'),
    ).toBeVisible();
    await find.fill('');
    await register(page)
      .getByRole('combobox', { name: 'Status' })
      .selectOption('Open');
    const open = await rows(page).count();
    expect(open).toBeGreaterThan(0);
    expect(open).toBeLessThan(all);

    await find.fill('zzz');
    await expect(rows(page)).toHaveCount(0);
    const clear = register(page).getByRole('button', {
      name: 'Clear the filters',
    });
    await expect(clear).toBeInViewport({ ratio: 1 });
    await clear.click();

    await expect(rows(page)).toHaveCount(all);
    await expect(find).toBeFocused();
  },
);

test(
  'Find reaches a threat through its mitigation, and names it on a line that a press opens the threat from',
  { tag: '@phone' },
  async ({ page }) => {
    await openTwoDiagrams(page);
    await runFromMenu(page, 'Threat register');
    const line = register(page).locator('[data-found-record]');
    await expect(line).toHaveCount(0);

    await register(page)
      .getByRole('textbox', { name: 'Find' })
      .fill('proposed');
    await expect(rows(page)).toHaveCount(2);
    await expect(line).toHaveText([
      'Proposed mitigation: Sign-in throttling',
      'Proposed mitigation: Write an audit entry with each ledger change.',
    ]);
    for (const drawn of await line.all()) {
      await expect(drawn).toBeInViewport({ ratio: 1 });
    }

    await line.first().scrollIntoViewIfNeeded();
    const box = await line.first().boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(
      (box?.x ?? 0) + (box?.width ?? 0) / 2,
      (box?.y ?? 0) + (box?.height ?? 0) / 2,
    );
    await expect(
      modelSummary(page, /Account takeover by credential stuffing/u),
    ).toBeVisible();
  },
);
