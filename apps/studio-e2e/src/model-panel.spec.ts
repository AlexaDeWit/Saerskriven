import { expect, test, type Locator, type Page } from '@playwright/test';
import { commandChord, registeredChords } from './chords.fixtures.js';
import { onScreen, screenBoxOf } from './canvas.fixtures.js';
import {
  addRecord,
  allowClipboard,
  attachments,
  canvasSurface,
  chooseInPanel,
  existingList,
  editAnnouncement,
  expandThreat,
  nodeNamed,
  linkRecord,
  modelPanel,
  openModelPanel,
  openShopperTakeover,
  openTwoDiagrams,
  openPlaceholder,
  panelControl,
  panelField,
  recordFound,
  runFromMenu,
  selectByKeyboard,
  selectNode,
  storefront,
  tabToNextControl,
  threatPanel,
  threatSummary,
  toggleAttachment,
  undoOffered,
  runFromPanel,
  openPanelActions,
  menuItem,
  closeMenu,
} from './studio.fixtures.js';

const modelField = (
  page: Page,
  role: 'textbox' | 'combobox',
  name: string,
): Locator => modelPanel(page).getByRole(role, { name, exact: true });

const modelControl = (page: Page, name: string): Locator =>
  modelPanel(page).getByRole('button', { name, exact: true });

const registerLine = (page: Page): Locator =>
  modelPanel(page).getByRole('button', { name: /^Threat register \d/u });

const listedThreats = (page: Page): Locator =>
  modelPanel(page).locator('[data-threat-item]');

const wholeModelHeading = (page: Page): Locator =>
  modelPanel(page).getByRole('heading', {
    name: 'Threats on the whole model',
    exact: true,
  });

const foldedRecord = (page: Page, name: string): Locator =>
  modelPanel(page).getByRole('button', {
    name,
    exact: true,
    expanded: false,
  });

const cardCertification =
  'Assumption 1, The payment provider holds its own card data certification.';

const modelThreat = (page: Page, title: RegExp): Locator =>
  modelPanel(page).getByRole('button', { name: title });

const keptByHand = 'The model is kept true by hand.';

const refundAbuse = /Refund policy abused/u;

const cardData = /Card data disclosed in transit/u;

const forgedCallback = /Forged payment callback/u;

const paymentGateway = /^Payment\s*gateway, process/u;

const wholeModel = 'The whole model';

const attachedTo = (page: Page): Locator => attachments(page, modelPanel(page));

/** Takes the open threat off the one element its list says it is on. */
const takeOffElement = async (page: Page): Promise<void> => {
  if ((await existingList(page).count()) === 0) {
    await attachedTo(page).click();
  }
  await existingList(page)
    .locator('[aria-pressed="true"]')
    .filter({ hasNotText: wholeModel })
    .click();
};

const replaceText = async (field: Locator, text: string): Promise<void> => {
  await field.fill(text);
  await field.press('Tab');
};

const onScreenUnscrolled = async (
  page: Page,
  target: Locator,
): Promise<void> => {
  await onScreen(target);
  const scrolls = await modelPanel(page).evaluate((panel) =>
    [document.documentElement, panel, ...panel.querySelectorAll('*')].some(
      (node) =>
        (node === document.documentElement ||
          ['auto', 'scroll'].includes(getComputedStyle(node).overflowX)) &&
        node.scrollWidth > node.clientWidth,
    ),
  );
  expect(scrolls, 'the page or the panel scrolls horizontally').toBe(false);
};

test('the model panel takes the selection panel location and clears the selection, and a selection brings the selection panel back', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  const node = await selectNode(page, storefront.shopper);
  const threats = await screenBoxOf(threatPanel(page));

  await openModelPanel(page);

  await expect(threatPanel(page)).toHaveCount(0);
  await expect(node).not.toHaveClass(/selected/u);
  const model = await screenBoxOf(modelPanel(page));
  expect(model.x + model.width).toBeCloseTo(threats.x + threats.width, 0);
  expect(model.y).toBeCloseTo(threats.y, 0);

  await selectByKeyboard(page, storefront.shopper);
  await expect(modelPanel(page)).toHaveCount(0);
  await expect(threatPanel(page)).toBeVisible();
});

test('the Register opens an unattached threat alone in the editor and its edit is one undo step', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  await selectNode(page, storefront.shopper);

  await openModelPanel(page, refundAbuse);

  await expect(listedThreats(page)).toHaveCount(1);
  await expect(wholeModelHeading(page)).toHaveCount(0);
  const loose = modelThreat(page, refundAbuse);
  await expect(loose).toHaveAccessibleName(/On no element$/u);
  await expect(loose).toHaveAttribute('aria-expanded', 'true');
  await expect(modelField(page, 'textbox', 'Title')).toHaveValue(
    'Refund policy abused',
  );
  await chooseInPanel(page, 'Severity', 'Critical', modelPanel(page));
  await expect(loose).toContainText('Critical');

  await runFromMenu(page, 'Undo');
  await expect(loose).toContainText('Low');
  expect(await undoOffered(page)).toBe(false);
});

test("detaching a threat's last element from the model's list removes the threat, and one undo brings it back", async ({
  page,
}) => {
  await openTwoDiagrams(page);
  await openModelPanel(page, forgedCallback);
  const callback = modelThreat(page, forgedCallback);
  await expect(callback).toHaveAttribute('aria-expanded', 'true');

  await takeOffElement(page);

  await expect(callback).toHaveCount(0);
  await expect(registerLine(page)).toContainText('Threat register 9');
  await expect(editAnnouncement(page)).toContainText('7');

  await runFromMenu(page, 'Undo');
  await openModelPanel(page, forgedCallback);
  await expect(callback).toBeVisible();
  await expect(registerLine(page)).toContainText('Threat register 10');
});

test('a threat written on the model panel applies to the whole model, opened on its description, and one undo takes it back', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  await openModelPanel(page);
  await expect(wholeModelHeading(page)).toBeVisible();
  await expect(listedThreats(page)).toHaveCount(1);

  await addRecord(
    page,
    'threat',
    'A backup is never restored',
    undefined,
    modelPanel(page),
  );

  await expect(modelField(page, 'textbox', 'Description')).toBeFocused();
  await expect(modelField(page, 'textbox', 'Title')).toHaveValue(
    'A backup is never restored',
  );
  await expect(listedThreats(page)).toHaveCount(2);
  await expect(registerLine(page)).toContainText('Threat register 11');
  await expect(
    modelPanel(page).getByRole('button', { name: /^12 /u, expanded: true }),
  ).toHaveAccessibleName(/Applies to the whole model$/u);
  await expect(attachedTo(page)).toHaveText(
    new RegExp(`^Attached elements ${wholeModel}`, 'u'),
  );

  await runFromMenu(page, 'Undo');
  await expect(listedThreats(page)).toHaveCount(1);
  await expect(registerLine(page)).toContainText('Threat register 10');
  expect(await undoOffered(page)).toBe(false);
});

test('a threat applied to the whole model stays when its last element is detached, and goes when it stops applying, one undo bringing it back', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  await openModelPanel(page, forgedCallback);
  const callback = modelThreat(page, forgedCallback);
  await expect(callback).toHaveAttribute('aria-expanded', 'true');
  await expect(attachedTo(page)).not.toContainText(wholeModel);

  await toggleAttachment(page, wholeModel, modelPanel(page));
  await expect(callback).toHaveAccessibleName(
    /Applies to the whole model On /u,
  );
  await takeOffElement(page);

  await expect(callback).toHaveAccessibleName(/Applies to the whole model$/u);
  await expect(registerLine(page)).toContainText('Threat register 10');
  await expect(editAnnouncement(page)).toContainText('7');

  await toggleAttachment(page, wholeModel);
  await expect(callback).toHaveCount(0);
  await expect(registerLine(page)).toContainText('Threat register 9');
  await expect(editAnnouncement(page)).toContainText('7');
  const next = modelThreat(page, cardData);
  await expect(next).toBeFocused();
  await expect(next).toHaveAttribute('aria-expanded', 'false');

  await runFromMenu(page, 'Undo');
  await openModelPanel(page, forgedCallback);
  await expect(callback).toHaveAccessibleName(/Applies to the whole model$/u);
  await modelControl(page, 'Close model panel').click();
  await openModelPanel(page);
  await expect(wholeModelHeading(page)).toBeVisible();
  await expect(listedThreats(page)).toHaveCount(2);
  await expect(callback).toBeVisible();
});

test('a threat applied to the whole model in one tab reads so in another, and an undo there takes it back in both', async ({
  context,
  page,
}) => {
  const other = await context.newPage();
  await openTwoDiagrams(page);
  await openTwoDiagrams(other);
  await openModelPanel(other, forgedCallback);
  const there = modelThreat(other, forgedCallback);
  await expect(there).not.toHaveAccessibleName(/Applies to the whole model/u);

  await openModelPanel(page, forgedCallback);
  const here = modelThreat(page, forgedCallback);
  await toggleAttachment(page, wholeModel, modelPanel(page));
  await page.keyboard.press('Escape');

  await expect(there).toHaveAccessibleName(/Applies to the whole model On /u);
  await runFromMenu(other, 'Undo');
  await expect(here).not.toHaveAccessibleName(/Applies to the whole model/u);
  await expect(attachedTo(page)).not.toContainText(wholeModel);
});

test('cutting an element of a threat that applies to the whole model and pasting it leaves one threat under its number', async ({
  context,
  page,
}) => {
  await allowClipboard(context);
  await openTwoDiagrams(page);
  await selectByKeyboard(page, paymentGateway);

  await page.keyboard.press(await commandChord(page, 'ControlOrMeta+x'));
  await expect(nodeNamed(page, paymentGateway)).toHaveCount(0);
  await page.keyboard.press(await commandChord(page, 'ControlOrMeta+v'));

  await expect(nodeNamed(page, paymentGateway)).toHaveCount(1);
  await expect(threatSummary(page, cardData)).toHaveAccessibleName(/^4 /u);
  await openModelPanel(page, cardData);
  await expect(registerLine(page)).toContainText('Threat register 10');
  await expect(modelThreat(page, cardData)).toHaveCount(1);
  await expect(modelThreat(page, cardData)).toHaveAccessibleName(
    /Applies to the whole model On /u,
  );
});

test('the model panel opens on its register line, and Escape, Close or M returns focus to the canvas', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  await openModelPanel(page);
  await expect(registerLine(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(modelPanel(page)).toHaveCount(0);
  await expect(canvasSurface(page)).toBeFocused();

  await openModelPanel(page);
  await modelControl(page, 'Close model panel').click();
  await expect(modelPanel(page)).toHaveCount(0);
  await expect(canvasSurface(page)).toBeFocused();

  await openModelPanel(page);
  await expect(registerLine(page)).toBeFocused();
  await page.keyboard.press(registeredChords['model-panel'][0]);
  await expect(modelPanel(page)).toHaveCount(0);
  await expect(canvasSurface(page)).toBeFocused();
});

test('M types into the model title, and closes the model panel again from outside a text field', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  const [shortcut] = registeredChords['model-panel'];
  await page.keyboard.press(shortcut);
  await expect(registerLine(page)).toBeFocused();

  const title = modelField(page, 'textbox', 'Model title');
  const before = await title.inputValue();
  await title.focus();
  await page.keyboard.press('End');
  await page.keyboard.press(shortcut);
  await expect(title).toHaveValue(`${before}m`);
  await page.keyboard.press('Backspace');
  await expect(title).toHaveValue(before);

  await modelControl(page, 'Add assumption').focus();
  await page.keyboard.press(shortcut);
  await expect(modelPanel(page)).toHaveCount(0);
  await expect(canvasSurface(page)).toBeFocused();
  expect(await undoOffered(page)).toBe(false);

  await page.keyboard.press(shortcut);
  await expect(registerLine(page)).toBeFocused();
});

test('Tab runs from the model title through the pane controls, the description, the owner, the contributors, the register line and the threats on the whole model to the assumptions', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  await openModelPanel(page);
  await modelField(page, 'textbox', 'Model title').focus();

  for (const next of [
    modelControl(page, 'Actions for Two diagrams'),
    modelControl(page, 'Close model panel'),
    modelField(page, 'textbox', 'Model description'),
    modelField(page, 'textbox', 'Model owner'),
    modelField(page, 'textbox', 'Model contributors'),
    registerLine(page),
    modelThreat(page, cardData),
    foldedRecord(page, cardCertification),
  ]) {
    await tabToNextControl(page);
    await expect(next).toBeFocused();
  }
  await expect(
    modelPanel(page).getByRole('group', {
      name: /^Assumptions that apply to the model 2$/u,
    }),
  ).toBeVisible();
});

test('an owner typed and left by a press on Contributors opens the contributors', async ({
  page,
}) => {
  await openPlaceholder(page);
  await openModelPanel(page);
  await modelControl(page, 'Add owner').click();
  await page.keyboard.type('Robin');

  await modelControl(page, 'Add contributors').click();

  await expect(modelField(page, 'textbox', 'Model owner')).toHaveValue('Robin');
  await expect(modelField(page, 'textbox', 'Model contributors')).toBeFocused();
});

test(
  'the title and the description commit as one undo step each',
  { tag: '@phone' },
  async ({ page }) => {
    await openTwoDiagrams(page);
    await openModelPanel(page);
    const title = modelField(page, 'textbox', 'Model title');
    const description = modelField(page, 'textbox', 'Model description');
    const before = {
      title: await title.inputValue(),
      description: await description.inputValue(),
    };

    await replaceText(title, 'Two diagrams, retitled');
    await expect(
      modelPanel(page).getByRole('heading', { name: 'Two diagrams, retitled' }),
    ).toHaveCount(1);
    await replaceText(description, 'A small shop.');

    await runFromMenu(page, 'Undo');
    await expect(description).toHaveValue(before.description);
    await expect(title).toHaveValue('Two diagrams, retitled');
    await runFromMenu(page, 'Undo');
    await expect(title).toHaveValue(before.title);
    expect(await undoOffered(page)).toBe(false);
  },
);

test(
  'an assumption written on the model panel applies to the model, its status changes in place, and one undo takes each back',
  { tag: '@phone' },
  async ({ page }) => {
    await openTwoDiagrams(page);
    expect(await undoOffered(page)).toBe(false);
    await openModelPanel(page);

    const add = modelControl(page, 'Add assumption');
    await onScreenUnscrolled(page, add);
    await add.click();
    const finder = modelField(page, 'textbox', 'Find or write an assumption');
    await expect(finder).toBeFocused();
    await onScreenUnscrolled(page, finder);

    await page.keyboard.type(keptByHand);
    await page.keyboard.press('Enter');
    await expect(finder).toHaveCount(0);
    await expect(
      modelPanel(page).getByRole('button', {
        name: `Assumption 3, ${keptByHand}`,
        exact: true,
        expanded: true,
      }),
    ).toBeFocused();
    const prose = modelField(page, 'textbox', 'Assumption 3');
    await expect(prose).toHaveValue(keptByHand);
    await onScreenUnscrolled(page, prose);
    const status = modelField(page, 'combobox', 'Assumption 3 status');
    await expect(status).toContainText(/unconfirmed/iu);
    await onScreenUnscrolled(page, status);
    await onScreenUnscrolled(page, modelControl(page, 'Unlink assumption 3'));

    await chooseInPanel(page, 'Assumption 3 status', 'Valid', modelPanel(page));
    await expect(status).toContainText(/valid/iu);
    await onScreenUnscrolled(page, status);

    await runFromMenu(page, 'Undo');
    await expect(status).toContainText(/unconfirmed/iu);
    await runFromMenu(page, 'Undo');
    await expect(prose).toHaveCount(0);
    expect(await undoOffered(page)).toBe(false);
  },
);

test(
  'a folded assumption keeps its status on one line beside a text that takes two',
  { tag: '@phone' },
  async ({ page }) => {
    await openTwoDiagrams(page);
    await openModelPanel(page);
    const headline = foldedRecord(page, cardCertification);
    await expect(headline).toBeVisible();
    expect(
      await headline
        .locator('span')
        .evaluate(
          (line) =>
            line.clientHeight >
            Number.parseFloat(getComputedStyle(line).lineHeight) * 1.5,
        ),
      'the text takes a second line',
    ).toBe(true);

    const lines = await modelField(page, 'combobox', 'Assumption 1 status')
      .locator('[data-option-label]')
      .evaluate((label) => {
        const range = document.createRange();
        range.selectNodeContents(label);
        return range.getClientRects().length;
      });

    expect(lines).toBe(1);
  },
);

test("applying a threat's assumption to the model keeps its threat link, and each unlink culls it only from its last reference", async ({
  page,
}) => {
  await openShopperTakeover(page);
  const threatStatus = await panelField(
    page,
    'combobox',
    'Status',
  ).textContent();
  const rotate = 'Callers rotate their tokens.';
  await addRecord(page, 'assumption', rotate);

  await openModelPanel(page);
  await linkRecord(page, 'assumption', rotate, modelPanel(page));
  await expect(foldedRecord(page, `Assumption 3, ${rotate}`)).toBeFocused();
  expect(await recordFound(page, 'assumption', rotate, modelPanel(page))).toBe(
    false,
  );
  await foldedRecord(page, `Assumption 3, ${rotate}`).click();
  await expect(modelField(page, 'textbox', 'Assumption 3')).toHaveValue(rotate);
  await expect(
    modelControl(page, 'Unlink assumption 3'),
  ).toHaveAccessibleDescription(/1/u);
  await chooseInPanel(
    page,
    'Assumption 3 status',
    'Invalidated',
    modelPanel(page),
  );

  await selectByKeyboard(page, storefront.shopper);
  await expandThreat(page, storefront.takeover);
  await expect(panelField(page, 'combobox', 'Status')).toHaveText(
    threatStatus ?? '',
  );
  await threatPanel(page)
    .getByRole('button', {
      name: `Assumption 1, ${rotate}`,
      exact: true,
      expanded: false,
    })
    .click();
  const unlinkHere = panelControl(page, 'Unlink assumption 1');
  await expect(unlinkHere).not.toHaveAccessibleDescription('');
  await unlinkHere.click();
  await expect(panelField(page, 'textbox', 'Assumption 1')).toHaveCount(0);

  await openModelPanel(page);
  await foldedRecord(page, `Assumption 3, ${rotate}`).click();
  const kept = modelField(page, 'textbox', 'Assumption 3');
  await expect(kept).toHaveValue(rotate);
  await expect(
    modelControl(page, 'Unlink assumption 3'),
  ).toHaveAccessibleDescription('');
  await modelControl(page, 'Unlink assumption 3').click();
  await expect(kept).toHaveCount(0);
  expect(await recordFound(page, 'assumption', rotate, modelPanel(page))).toBe(
    false,
  );

  await runFromMenu(page, 'Undo');
  await expect(kept).toHaveValue(rotate);
});

test('an older assumption linked after an added one lands after it, and leaves and returns there on undo and redo', async ({
  page,
}) => {
  const older = 'Callers rotate their tokens.';
  await openShopperTakeover(page);
  await addRecord(page, 'assumption', older);

  await openModelPanel(page);
  await addRecord(page, 'assumption', keptByHand, undefined, modelPanel(page));
  await linkRecord(page, 'assumption', older, modelPanel(page));

  const rows = modelPanel(page).locator('[data-record-row]');
  const first = modelField(page, 'textbox', 'Assumption 3');
  const second = rows.nth(3).getByRole('button', {
    name: `Assumption 4, ${older}`,
    exact: true,
    expanded: false,
  });
  await expect(rows).toHaveCount(4);
  await expect(first).toHaveValue(keptByHand);
  await expect(second).toBeFocused();

  await runFromMenu(page, 'Undo');
  await expect(rows).toHaveCount(3);
  await expect(first).toHaveValue(keptByHand);
  await runFromMenu(page, 'Redo');
  await expect(first).toHaveValue(keptByHand);
  await expect(second).toBeVisible();
});

test('the model edited in one tab reaches another, which keeps its own selection and open panel', async ({
  context,
  page,
}) => {
  const other = await context.newPage();
  await openTwoDiagrams(page);
  await openTwoDiagrams(other);
  const selected = await selectNode(other, storefront.catalogue);

  await openModelPanel(page);
  await replaceText(
    modelField(page, 'textbox', 'Model title'),
    'Two diagrams, shared',
  );
  await addRecord(
    page,
    'assumption',
    'Both tabs read one model.',
    undefined,
    modelPanel(page),
  );

  await expect.poll(() => undoOffered(other)).toBe(true);
  await expect(selected).toHaveClass(/selected/u);
  await expect(
    threatPanel(other).getByRole('heading', { name: /Catalogue/u }),
  ).toBeVisible();
  await expect(modelPanel(other)).toHaveCount(0);

  await openModelPanel(other);
  await expect(
    modelPanel(other).getByRole('heading', { name: 'Two diagrams, shared' }),
  ).toHaveCount(1);
  await expect(modelField(other, 'textbox', 'Model title')).toHaveValue(
    'Two diagrams, shared',
  );
  await expect(
    foldedRecord(other, 'Assumption 3, Both tabs read one model.'),
  ).toBeVisible();
  await replaceText(
    modelField(other, 'textbox', 'Model description'),
    'Edited in the other tab.',
  );

  await expect(modelField(page, 'textbox', 'Model description')).toHaveValue(
    'Edited in the other tab.',
  );
  await expect(modelPanel(page)).toBeVisible();
  await expect(nodeNamed(page, storefront.shopper)).not.toHaveClass(
    /selected/u,
  );
});

test(
  'the model panel header stays usable while an unlink announcement shows',
  { tag: '@phone' },
  async ({ page }) => {
    await openTwoDiagrams(page);
    await openModelPanel(page);
    await addRecord(
      page,
      'assumption',
      'Every caller of the proxy presents a token that it scopes to one tenant, and the proxy never forwards it.',
      undefined,
      modelPanel(page),
    );

    const unlink = modelControl(page, 'Unlink assumption 3');
    await onScreen(unlink);
    await unlink.click();
    const said = editAnnouncement(page);
    await expect(said).toContainText('Every caller');
    expect((await said.textContent())?.length ?? 0).toBeLessThan(160);

    const actions = modelPanel(page).getByRole('button', {
      name: /^Actions for (?!threat \d)/u,
    });
    if (await actions.isVisible()) {
      await onScreen(actions);
      await runFromPanel(page, 'Widen pane', modelPanel(page));
      await openPanelActions(page, modelPanel(page));
      await expect(menuItem(page, 'Restore pane width')).toBeVisible();
      await closeMenu(page);
    }
    await expect(said).not.toBeEmpty();

    const close = modelControl(page, 'Close model panel');
    await onScreen(close);
    await close.click();
    await expect(modelPanel(page)).toHaveCount(0);
  },
);
