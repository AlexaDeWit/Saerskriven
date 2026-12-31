import { expect, test, type Locator } from '@playwright/test';
import { testDataPath } from '@saerskriven/model/fixtures';
import { audit } from './accessibility.fixtures.js';
import {
  commandChord,
  commandKey,
  registeredChords,
} from './chords.fixtures.js';
import {
  canvasSettled,
  elementNodes,
  viewportTransform,
} from './canvas.fixtures.js';
import {
  beforeCanvas,
  closeMenu,
  expectFileShown,
  menuButton,
  menuItem,
  nodeNamed,
  openFallback,
  openMenu,
  openPlaceholder,
  openTwoDiagrams,
  panelControl,
  panelField,
  placeholder,
  savedByKey,
  savedFromMenu,
  selectNode,
  twoDiagramsFile,
} from './studio.fixtures.js';

test('undo and redo move the history from the keyboard, on either redo chord', async ({
  page,
}) => {
  await openPlaceholder(page);
  const added = nodeNamed(page, /^New actor, actor/u);

  await page.keyboard.press(registeredChords['actor-tool'][0]);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(added).toHaveCount(1);

  await page.keyboard.press(await commandChord(page, registeredChords.undo[0]));
  await expect(added).toHaveCount(0);

  await page.keyboard.press(await commandChord(page, registeredChords.redo[0]));
  await expect(added).toHaveCount(1);

  if ((await commandKey(page)) === 'Control') {
    await page.keyboard.press(
      await commandChord(page, registeredChords.undo[0]),
    );
    await expect(added).toHaveCount(0);
    await page.keyboard.press(registeredChords.redo[1]);
    await expect(added).toHaveCount(1);
  }
});

test('delete removes the selection from outside the canvas, on either key', async ({
  page,
}) => {
  await openPlaceholder(page);

  await selectNode(page, placeholder.actor);
  await beforeCanvas(page).focus();
  await page.keyboard.press(registeredChords.delete[0]);

  await expect(nodeNamed(page, placeholder.actor)).toHaveCount(0);

  await selectNode(page, placeholder.store);
  await beforeCanvas(page).focus();
  await page.keyboard.press(registeredChords.delete[1]);

  await expect(elementNodes(page)).toHaveCount(0);
});

test('zooming and fitting move the viewport and nothing else', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  const fitted = await viewportTransform(page);

  await page.keyboard.press(
    await commandChord(page, registeredChords['zoom-in'][0]),
  );
  await expect.poll(async () => viewportTransform(page)).not.toBe(fitted);
  const closer = await viewportTransform(page);

  await page.keyboard.press(
    await commandChord(page, registeredChords['zoom-out'][0]),
  );
  await expect.poll(async () => viewportTransform(page)).not.toBe(closer);

  await page.keyboard.press(
    await commandChord(page, registeredChords['fit-to-view'][0]),
  );
  await expect.poll(async () => viewportTransform(page)).toBe(fitted);

  await expect(elementNodes(page)).toHaveCount(7);
});

test('saving is one chord, and saving as asks the format the browser cannot', async ({
  page,
}) => {
  await openFallback(page);

  const native = await savedByKey(
    page,
    await commandChord(page, registeredChords.save[0]),
  );

  expect(native.name).toBe('threat-model.yaml');
  expect(native.text).toContain('formatVersion');

  await page.keyboard.press(
    await commandChord(page, registeredChords['save-as'][0]),
  );

  const elsewhere = await savedFromMenu(page, 'Save as Threat Dragon JSON');

  expect(elsewhere.name).toBe('threat-model.json');
  expect(JSON.parse(elsewhere.text)).toMatchObject({ version: '2.6.2' });
});

test('opening is one chord, through the picker the browser offers', async ({
  page,
}) => {
  await openFallback(page);

  const chooser = page.waitForEvent('filechooser');
  await expect(page.getByTestId('file-input')).toHaveCount(1);
  await page.keyboard.press(await commandChord(page, registeredChords.open[0]));
  await (await chooser).setFiles(testDataPath(twoDiagramsFile));

  await expect(page.getByTestId('failure-notice')).toBeEmpty();
  await expectFileShown(page, 'two-diagrams.yaml', 'Saerskriven YAML');
  await canvasSettled(page);
  await expect(elementNodes(page)).toHaveCount(7);
});

test('a shortcut waits while a name is being typed, and saving and undo do not', async ({
  page,
}) => {
  await openFallback(page);
  await selectNode(page, placeholder.actor);
  await panelControl(page, 'Add threat').click();
  const name = panelField(page, 'textbox', 'Find or write a threat');
  await expect(name).toBeFocused();

  await page.keyboard.type('actor');
  await page.keyboard.press(registeredChords['shortcut-reference'][0]);
  await expect(name).toHaveValue('actor?');
  await expect(
    page.getByRole('region', { name: 'Keyboard shortcuts' }),
  ).toHaveCount(0);
  await page.keyboard.press(registeredChords['shortcut-reference'][1]);
  await expect(
    page.getByRole('region', { name: 'Keyboard shortcuts' }),
  ).toHaveCount(0);
  await page.keyboard.press(registeredChords.delete[0]);

  await expect(name).toHaveValue('actor?');
  await expect(elementNodes(page)).toHaveCount(2);

  await page.keyboard.press('Enter');
  const title = panelField(page, 'textbox', 'Title');
  await expect(title).toHaveValue('actor?');
  await title.focus();
  await page.keyboard.type('!');

  const written = await savedByKey(
    page,
    await commandChord(page, registeredChords.save[0]),
  );
  expect(written.name).toBe('threat-model.yaml');

  await title.focus();
  await page.keyboard.press(await commandChord(page, registeredChords.undo[0]));

  await expect(title).toHaveValue('actor?');
  await expect(menuButton(page)).toHaveAccessibleName(/unsaved changes/u);
  await title.focus();
  await page.keyboard.press(await commandChord(page, registeredChords.undo[0]));

  await expect(title).toHaveCount(0);
  await expectFileShown(page, 'threat-model.yaml', 'Saerskriven YAML');
});

test('every control says which key runs it: beside a menu item, and as a note beside a bare button', async ({
  page,
}) => {
  await openPlaceholder(page);

  const actor = page.getByRole('button', { name: 'Actor', exact: true });
  await actor.focus();
  await expect(page.getByRole('tooltip')).toBeVisible();
  await expect(actor).toHaveAttribute('aria-keyshortcuts', 'A 2');

  await openMenu(page);

  await expect(menuItem(page, 'Save')).toBeVisible();
  await expect(menuItem(page, 'Save')).toHaveAttribute(
    'aria-keyshortcuts',
    `${await commandKey(page)}+S`,
  );
  await expect(menuItem(page, 'Undo')).toHaveAttribute(
    'aria-keyshortcuts',
    `${await commandKey(page)}+Z`,
  );
});

test('the complete shortcut reference opens by menu or key and returns focus', async ({
  page,
}) => {
  await openPlaceholder(page);
  await openMenu(page);
  const entry = menuItem(page, 'Keyboard shortcuts');

  await expect(entry).toHaveText(/\? or F1/u);
  await expect(entry).toHaveAttribute('aria-keyshortcuts', '? F1');
  await entry.click();

  const reference = page.getByRole('region', { name: 'Keyboard shortcuts' });
  const heading = reference.getByRole('heading', {
    level: 2,
    name: 'Keyboard shortcuts',
  });
  const situation = (name: string): Locator =>
    reference.getByRole('tab', { name, exact: true });
  await expect(reference).toBeVisible();
  await expect(heading).toBeFocused();
  await expect(situation('Anywhere')).toHaveAttribute('aria-selected', 'true');
  await expect(
    reference
      .locator('[data-command-id="save"]')
      .getByText((await commandKey(page)) === 'Meta' ? '⌘S' : 'Ctrl+S'),
  ).toBeVisible();

  const filter = reference.getByRole('textbox', { name: 'Filter' });
  await page.keyboard.press('Tab');
  await expect(filter).toBeFocused();
  await page.keyboard.type('bend');
  await expect(reference.locator('[data-command-id="add-bend"]')).toBeVisible();
  await expect(reference.locator('[data-command-id="save"]')).toHaveCount(0);
  await filter.fill('');

  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(situation('Anywhere')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(situation('Tools')).toBeFocused();
  await expect(situation('Tools')).toHaveAttribute('aria-selected', 'true');
  await expect(reference.locator('[data-command-id="save"]')).toHaveCount(0);

  await audit(
    page,
    'showing the shortcut reference',
    '[data-testid="shortcut-reference"]',
  );
  await page.keyboard.press('Escape');
  await expect(reference).toHaveCount(0);
  await expect(menuButton(page)).toBeFocused();

  await page.setViewportSize({ width: 480, height: 720 });
  await page.keyboard.press(registeredChords['shortcut-reference'][1]);
  await expect(reference).toBeVisible();
  await expect(heading).toBeFocused();
  await expect(heading).toHaveCSS('outline-style', 'none');
  const narrowPanel = await reference.boundingBox();
  expect(narrowPanel?.height).toBeLessThanOrEqual(432);
  expect(narrowPanel?.y).toBeGreaterThan(250);
  await situation('On the diagram').click();
  await expect(
    reference.locator('[data-contextual-id="focus-canvas-item"]'),
  ).toBeVisible();
  expect(
    await reference.evaluate((node) => node.scrollWidth <= node.clientWidth),
  ).toBe(true);
  await page.keyboard.press(registeredChords['shortcut-reference'][0]);
  await expect(reference).toHaveCount(0);
});

test('shortcut alternatives stack without squeezing the action label', async ({
  page,
}) => {
  await openPlaceholder(page);
  await page.keyboard.press('F1');
  const reference = page.getByRole('region', { name: 'Keyboard shortcuts' });
  const show = (name: string): Promise<void> =>
    reference.getByRole('tab', { name, exact: true }).click();

  for (const width of [1280, 480, 320]) {
    await page.setViewportSize({ width, height: 720 });
    await show('An element selected');
    const move = reference.locator('[data-contextual-id="move-selection"]');
    const row = await move.boundingBox();
    const label = await move.locator(':scope > span').first().boundingBox();
    expect(row).not.toBeNull();
    expect(label?.width).toBeGreaterThan((row?.width ?? 0) / 2);

    for (const [name, selector] of [
      ['On the diagram', '[data-contextual-id="select-canvas-item"]'],
      ['Anywhere', '[data-command-id="redo"]'],
      ['Placing and drawing', '[data-contextual-id="choose-bend-segment"]'],
    ] as const) {
      await show(name);
      const keys = reference.locator(selector).locator('kbd');
      await expect(keys).toHaveCount(
        selector === '[data-command-id="redo"]' &&
          (await commandKey(page)) === 'Meta'
          ? 1
          : 2,
      );
      if ((await keys.count()) === 1) {
        continue;
      }
      const first = await keys.nth(0).boundingBox();
      const second = await keys.nth(1).boundingBox();
      expect(first).not.toBeNull();
      expect(second?.y).toBeGreaterThanOrEqual(
        (first?.y ?? 0) + (first?.height ?? 0),
      );
    }
    expect(
      await reference.evaluate((node) =>
        [...node.querySelectorAll('li, kbd')].every(
          (entry) => entry.scrollWidth <= entry.clientWidth,
        ),
      ),
    ).toBe(true);
  }
});

test('macOS uses Command shortcuts and Shift-Command-Z for redo', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'platform', { value: 'MacIntel' });
    Object.defineProperty(navigator, 'userAgentData', {
      value: { platform: 'macOS' },
    });
  });
  await openPlaceholder(page);
  await openMenu(page);
  await expect(menuItem(page, 'Undo')).toHaveAttribute(
    'aria-keyshortcuts',
    'Meta+Z',
  );
  await expect(menuItem(page, 'Redo')).toHaveAttribute(
    'aria-keyshortcuts',
    'Shift+Meta+Z',
  );
  await expect(menuItem(page, 'Save')).toHaveAttribute(
    'aria-keyshortcuts',
    'Meta+S',
  );
  await expect(menuItem(page, 'Copy')).toHaveCount(0);
  await expect(menuItem(page, 'Delete selection')).toHaveCount(0);
  await closeMenu(page);
  await page.getByRole('application', { name: 'Diagram' }).focus();

  await page.keyboard.press('p');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  const added = nodeNamed(page, /^New process, process/u);
  await expect(added).toHaveCount(1);
  await page.keyboard.press('Control+z');
  await expect(added).toHaveCount(1);
  await page.keyboard.press('Meta+z');
  await expect(added).toHaveCount(0);
  await page.keyboard.press('Meta+y');
  await expect(added).toHaveCount(0);
  await page.keyboard.press('Meta+Shift+z');
  await expect(added).toHaveCount(1);
  await added.focus();
  await page.keyboard.press('Backspace');
  await expect(added).toHaveCount(0);
  await page.keyboard.press('Meta+z');
  await expect(added).toHaveCount(1);
  const beforeZoom = await viewportTransform(page);
  await page.keyboard.press('Meta+-');
  await expect.poll(() => viewportTransform(page)).not.toBe(beforeZoom);
  const zoomedOut = await viewportTransform(page);
  await page.keyboard.press('Meta+Shift++');
  await expect.poll(() => viewportTransform(page)).not.toBe(zoomedOut);
  const flow = nodeNamed(page, placeholder.records);
  await flow.focus();
  await page.keyboard.press('Enter');
  const unfitted = await viewportTransform(page);
  await page.keyboard.press(registeredChords['fit-selection'][0]);
  await expect.poll(() => viewportTransform(page)).not.toBe(unfitted);
  await page.keyboard.press(registeredChords['reconnect-source'][0]);
  await expect(
    page
      .getByRole('region', { name: 'Change flow source' })
      .getByRole('combobox', { name: 'Source' }),
  ).toBeFocused();
  await page.keyboard.press('Escape');
  await page.keyboard.press(registeredChords['reconnect-target'][0]);
  await expect(
    page
      .getByRole('region', { name: 'Change flow target' })
      .getByRole('combobox', { name: 'Target' }),
  ).toBeFocused();
  await page.keyboard.press('Escape');
  await page.keyboard.press('?');
  const reference = page.getByRole('region', { name: 'Keyboard shortcuts' });
  await reference.getByRole('tab', { name: 'Anywhere', exact: true }).click();
  await expect(reference.locator('[data-command-id="redo"] kbd')).toHaveText(
    '⇧⌘Z',
  );
  await reference
    .getByRole('tab', { name: 'An element selected', exact: true })
    .click();
  await expect(reference.locator('[data-command-id="delete"]')).toBeVisible();
});
