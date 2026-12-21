import { expect, test, type Locator, type Page } from '@playwright/test';
import { softHyphen } from '@saerskriven/model/fixtures';
import {
  type Box,
  canvasSettled,
  onScreen,
  screenBoxOf,
  scrolledAbove,
} from './canvas.fixtures.js';
import {
  addRecord,
  chooseExisting,
  chooseInPanel,
  existingField,
  editAnnouncement,
  expandThreat,
  nodeNamed,
  offeredToLink,
  openShopperTakeover,
  openTwoDiagrams,
  panelControl,
  panelField,
  recordRow,
  runFromMenu,
  scrollPaneTo,
  selectByKeyboard,
  selectNode,
  expandPane,
  showDetails,
  storefront,
  threatPanel,
  threatSummary,
  twoDiagrams,
  undoOffered,
  runFromPanel,
  openPanelActions,
  menuItem,
  closeMenu,
} from './studio.fixtures.js';
import { commandChord, registeredChords } from './chords.fixtures.js';

const describedNumbers = (control: Locator): Promise<readonly number[]> =>
  control.evaluate((element) =>
    (
      document
        .getElementById(element.getAttribute('aria-describedby') ?? '')
        ?.textContent.match(/\d+/gu) ?? []
    ).map(Number),
  );

const middle = (box: Box): number => box.y + box.height / 2;

const openRecord = async (page: Page, name: string): Promise<void> => {
  const toggle = panelControl(page, name);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
};

const mitigationOffered = (page: Page, label: string): Promise<boolean> =>
  offeredToLink(page, existingField(page, 'Existing mitigation'), label);

test(
  'a record shared with another threat starts folded and says so, takes a status folded, and stays open until its threat closes',
  { tag: '@phone' },
  async ({ page }) => {
    await openTwoDiagrams(page);
    await page.keyboard.press(registeredChords['next-diagram'][0]);
    await canvasSettled(page);
    await selectNode(page, twoDiagrams.second.drawn);
    await expandPane(page);
    const picker = threatSummary(page, /Picker overrides a dispatch hold/u);
    await expandThreat(page, /Picker overrides a dispatch hold/u);
    await expect(picker.locator('[data-on-elements]')).toContainText('Picker');

    const reservation = panelControl(page, 'Mitigation 1, Reservation expiry');
    await expect(reservation).toHaveAttribute('aria-expanded', 'false');
    const record = recordRow(page, 'Mitigation 1, Reservation expiry');
    await expect(record.locator('p')).toContainText('1');
    await chooseInPanel(page, 'Mitigation 1 status', 'Implemented');
    await expect(reservation).toHaveAttribute('aria-expanded', 'false');

    await openRecord(page, 'Mitigation 1, Reservation expiry');
    await expect(panelField(page, 'textbox', 'Mitigation 1 title')).toHaveValue(
      'Reservation expiry',
    );
    await expect(record.locator('p')).toContainText('8');
    await expect(panelControl(page, 'Unlink mitigation 1')).toBeVisible();

    await picker.click();
    await expandThreat(page, /Picker overrides a dispatch hold/u);
    await expect(reservation).toHaveAttribute('aria-expanded', 'false');
  },
);

test('a folded record with a long headline leaves its status whole, as tall as a short one', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  await selectNode(page, storefront.webShop);
  await expandPane(page);
  await expandThreat(page, storefront.basketPrice);

  const statuses = [1, 2].map((number) =>
    panelField(page, 'combobox', `Mitigation ${String(number)} status`),
  );
  await expect(statuses[0]).toBeVisible();
  const heights = await Promise.all(
    statuses.map(async (status) => (await screenBoxOf(status)).height),
  );

  expect(Math.abs(heights[0] - heights[1])).toBeLessThanOrEqual(1);
});

test('a kept record keeps its toggle, Added mark, status and Unlink on one name row at the default pane width', async ({
  page,
}) => {
  await openShopperTakeover(page);
  await panelControl(page, 'Add mitigation').click();
  await page.keyboard.type('Strip caller tokens at the edge');
  await page.keyboard.press('Enter');

  const record = recordRow(
    page,
    'Mitigation 2, Strip caller tokens at the edge',
  );
  await expect(record.locator('[data-added]')).toBeVisible();
  const toggle = await screenBoxOf(record.locator('[data-record-toggle]'));
  const added = await screenBoxOf(record.locator('[data-added]'));
  expect(added.x - (toggle.x + toggle.width)).toBeLessThanOrEqual(12);
  for (const control of [
    record.getByRole('combobox', { name: 'Mitigation 2 status' }),
    record.getByRole('button', { name: 'Unlink mitigation 2' }),
  ]) {
    expect(
      Math.abs(middle(await screenBoxOf(control)) - middle(toggle)),
    ).toBeLessThanOrEqual(4);
  }
});

test(
  'a mitigation added from the empty row is one undo step, and its status changes in place',
  { tag: '@phone' },
  async ({ page }) => {
    await openTwoDiagrams(page);
    await selectNode(page, storefront.ledger);
    await expandPane(page);
    await expandThreat(page, storefront.orderDenied);
    const threatStatus = panelField(page, 'combobox', 'Status');
    const before = await threatStatus.textContent();

    const add = panelControl(page, 'Add mitigation');
    await onScreen(add);
    await add.click();

    const title = panelField(page, 'textbox', 'Mitigation 2 title');
    await expect(title).toBeFocused();
    await onScreen(title);
    await page.keyboard.type('Sign every ledger entry');
    await page.keyboard.press('Tab');
    await expect(
      panelField(page, 'textbox', 'Mitigation 2 description'),
    ).toBeFocused();

    const status = panelField(page, 'combobox', 'Mitigation 2 status');
    await onScreen(status);
    await expect(status).toContainText(/proposed/iu);
    await onScreen(panelControl(page, 'Unlink mitigation 2'));

    for (const chosen of ['Implemented', 'Verified']) {
      await chooseInPanel(page, 'Mitigation 2 status', chosen);
      await expect(status).toContainText(chosen);
      await expect(threatStatus).toHaveText(before ?? '');
    }

    await runFromMenu(page, 'Undo');
    await expect(status).toContainText(/implemented/iu);
    await runFromMenu(page, 'Undo');
    await runFromMenu(page, 'Undo');
    await expect(title).toHaveCount(0);
    await runFromMenu(page, 'Redo');
    await expect(title).toHaveValue('Sign every ledger entry');
  },
);

test('Tab out of a new record keeps it and reaches Add, and undoing the record from its status keeps focus in its group', async ({
  page,
}) => {
  await openShopperTakeover(page);

  await panelControl(page, 'Add assumption').click();
  await page.keyboard.type('Callers rotate their tokens.');
  await page.keyboard.press('Tab');

  await expect(panelControl(page, 'Add assumption')).toBeFocused();
  const status = panelField(page, 'combobox', 'Assumption 1 status');
  await status.focus();

  await page.keyboard.press(await commandChord(page, registeredChords.undo[0]));

  await expect(status).toHaveCount(0);
  await expect(panelControl(page, 'Add assumption')).toBeFocused();
});

test('a click on Add right after typing in a new row keeps the record and opens the next row', async ({
  page,
}) => {
  await openShopperTakeover(page);

  const add = panelControl(page, 'Add mitigation');
  await add.click();
  await page.keyboard.type('Strip caller tokens at the edge');
  await add.click();

  await expect(panelField(page, 'textbox', 'Mitigation 2 title')).toHaveValue(
    'Strip caller tokens at the edge',
  );
  await expect(panelField(page, 'textbox', 'Mitigation 3 title')).toBeFocused();
});

test('Shift+Tab from Existing reaches Add after a new row became a record', async ({
  page,
}) => {
  await openShopperTakeover(page);
  await panelControl(page, 'Add mitigation').click();
  await page.keyboard.type('Bound every upstream response');
  await page.keyboard.press('Tab');

  await selectByKeyboard(page, storefront.webShop);
  await expandPane(page);
  await expandThreat(page, storefront.basketPrice);
  await panelControl(page, 'Add mitigation').click();
  await page.keyboard.type('Price the basket on the server');
  const existing = existingField(page, 'Existing mitigation');
  await existing.focus();
  await expect(panelField(page, 'textbox', 'Mitigation 3 title')).toHaveValue(
    'Price the basket on the server',
  );
  await page.keyboard.press('Shift+Tab');

  await expect(panelControl(page, 'Add mitigation')).toBeFocused();
});

test(
  'Discard on a new row with typed text leaves no record and nothing to undo',
  { tag: '@phone' },
  async ({ page, isMobile }) => {
    await openShopperTakeover(page);

    const add = panelControl(page, 'Add mitigation');
    await add.click();
    await page.keyboard.type('Strip caller tokens at the edge');
    const discard = panelControl(page, 'Discard mitigation 2');
    await (isMobile ? discard.tap() : discard.click());

    await expect(panelField(page, 'textbox', 'Mitigation 2 title')).toHaveCount(
      0,
    );
    await expect(add).toBeFocused();
    expect(await undoOffered(page)).toBe(false);
  },
);

test('leaving the empty row leaves no record and nothing to undo', async ({
  page,
}) => {
  await openShopperTakeover(page);

  const add = panelControl(page, 'Add assumption');
  await add.click();
  const prose = panelField(page, 'textbox', 'Assumption 1');
  await expect(prose).toBeFocused();
  await page.keyboard.press('Tab');

  await expect(add).toBeFocused();
  await expect(prose).toHaveCount(0);
  expect(await undoOffered(page)).toBe(false);
});

test('a linked record names the other threats that hold it by number, and unlinking culls it only from its last threat', async ({
  page,
}) => {
  await openShopperTakeover(page);

  const bound = 'Bound every upstream response';
  await panelControl(page, 'Add mitigation').click();
  await page.keyboard.type(bound);
  await page.keyboard.press('Tab');
  await expect(
    panelField(page, 'textbox', 'Mitigation 2 description'),
  ).toBeFocused();
  expect(await mitigationOffered(page, bound)).toBe(false);

  await selectByKeyboard(page, storefront.webShop);
  await expandPane(page);
  await expandThreat(page, storefront.basketPrice);
  expect(await mitigationOffered(page, bound)).toBe(true);
  await chooseExisting(page, 'Existing mitigation', bound);
  await panelControl(page, 'Link existing mitigation').click();

  const linked = panelControl(page, `Mitigation 3, ${bound}`);
  await expect(linked).toBeFocused();
  await expect(linked).toHaveAttribute('aria-expanded', 'false');
  expect(await mitigationOffered(page, bound)).toBe(false);
  await openRecord(page, `Mitigation 3, ${bound}`);
  await expect(panelField(page, 'textbox', 'Mitigation 3 title')).toHaveValue(
    bound,
  );
  await expect
    .poll(() => describedNumbers(panelControl(page, 'Unlink mitigation 3')))
    .toEqual([1]);

  await panelControl(page, 'Unlink mitigation 3').click();
  await expect(panelField(page, 'textbox', 'Mitigation 3 title')).toHaveCount(
    0,
  );
  expect(await mitigationOffered(page, bound)).toBe(true);

  await selectByKeyboard(page, storefront.shopper);
  await expandPane(page);
  await expandThreat(page, storefront.takeover);
  await openRecord(page, `Mitigation 2, ${bound}`);
  const kept = panelField(page, 'textbox', 'Mitigation 2 title');
  await expect(kept).toHaveValue(bound);
  await expect
    .poll(() => describedNumbers(panelControl(page, 'Unlink mitigation 2')))
    .toEqual([]);

  await panelControl(page, 'Unlink mitigation 2').click();
  await expect(kept).toHaveCount(0);
  expect(await mitigationOffered(page, bound)).toBe(false);

  await runFromMenu(page, 'Undo');
  await expect(kept).toHaveValue(bound);
});

test(
  'unlinking a record with a long first line announces a bounded name, and the pane header stays usable under it',
  { tag: '@phone' },
  async ({ page }) => {
    await openShopperTakeover(page);
    await panelControl(page, 'Add mitigation').click();
    await page.keyboard.insertText(
      'The shop signs every basket token with a key that it rotates each day, and it refuses a basket whose token was signed with a key it has retired.',
    );
    await page.keyboard.press('Tab');
    const unlink = panelControl(page, 'Unlink mitigation 2');
    await onScreen(unlink);
    await unlink.click();

    const said = editAnnouncement(page);
    await expect(said).toContainText('The shop signs every');
    expect((await said.textContent())?.length ?? 0).toBeLessThan(160);

    const collapse = panelControl(page, 'Collapse pane');
    if (await collapse.isVisible()) {
      await collapse.click();
      await panelControl(page, 'Expand pane').click();
    } else {
      await onScreen(
        threatPanel(page).getByRole('button', { name: /^Actions for /u }),
      );
      await runFromPanel(page, 'Widen pane');
      await openPanelActions(page);
      await expect(menuItem(page, 'Restore pane width')).toBeVisible();
      await closeMenu(page);
    }
    await expect(said).not.toBeEmpty();

    const close = panelControl(page, 'Close threats');
    await onScreen(close);
    await close.click();
    await expect(threatPanel(page)).toHaveCount(0);
  },
);

test(
  'the pane and its record fields stay where they are when an unlink is announced and when the next keystroke clears it',
  { tag: '@phone' },
  async ({ page }) => {
    await openShopperTakeover(page);
    await panelControl(page, 'Add mitigation').click();
    await page.keyboard.type('Strip caller tokens at the edge');
    await page.keyboard.press('Tab');
    const description = panelField(page, 'textbox', 'Mitigation 2 description');
    await expect(description).toBeFocused();

    await openRecord(page, 'Mitigation 1, Sign-in throttling');
    const top = (await screenBoxOf(threatPanel(page))).y;
    const unlink = panelControl(page, 'Unlink mitigation 1');
    await onScreen(unlink);
    await unlink.click();
    await expect(editAnnouncement(page)).not.toBeEmpty();
    expect((await screenBoxOf(threatPanel(page))).y).toBe(top);

    const remaining = panelField(page, 'textbox', 'Mitigation 1 title');
    await remaining.focus();
    await remaining.press('End');
    const field = (await screenBoxOf(remaining)).y;
    await page.keyboard.type('s');
    await page.keyboard.press('Enter');
    await expect(remaining).toHaveValue('Strip caller tokens at the edges');
    await expect(editAnnouncement(page)).toBeEmpty();
    expect((await screenBoxOf(threatPanel(page))).y).toBe(top);
    expect((await screenBoxOf(remaining)).y).toBe(field);
  },
);

const settledBox = async (target: Locator): Promise<Box> => {
  let before = '';
  let box = await screenBoxOf(target);
  await expect
    .poll(async () => {
      box = await screenBoxOf(target);
      const now = JSON.stringify(box);
      const settled = now === before;
      before = now;
      return settled;
    })
    .toBe(true);
  return box;
};

test(
  'an unlink keeps the pane scrolled where it was while the next Unlink is on screen',
  { tag: '@phone' },
  async ({ page }) => {
    await openShopperTakeover(page);
    await panelField(page, 'textbox', 'Description').fill(
      'A detail of the threat.\n'.repeat(20),
    );
    await page.keyboard.press('Tab');
    await addRecord(page, 'mitigation', 'Strip caller tokens at the edge');
    await addRecord(
      page,
      'mitigation',
      'Rotate the upstream token hourly',
      'Issue tokens per caller.\nExpire them within the hour.\nRefuse a replay.\nLog each rotation.\nAlert on a failed rotation.',
    );
    await openRecord(page, 'Mitigation 1, Sign-in throttling');

    const unlink = panelControl(page, 'Unlink mitigation 1');
    await onScreen(unlink);
    const add = panelControl(page, 'Add mitigation');
    const scrolled = await scrolledAbove(add);
    await unlink.click();

    await expect(panelField(page, 'textbox', 'Mitigation 1 title')).toHaveValue(
      'Strip caller tokens at the edge',
    );
    await expect(unlink).toBeFocused();
    await expect(unlink).toBeInViewport({ ratio: 1 });
    expect(await scrolledAbove(add)).toBe(scrolled);
  },
);

test(
  "an unlink at the pane's lower edge puts the next record's Unlink in its place, scrolling nothing",
  { tag: '@phone' },
  async ({ page }) => {
    await openShopperTakeover(page);
    await panelField(page, 'textbox', 'Description').fill(
      'A detail of the threat.\n'.repeat(20),
    );
    await page.keyboard.press('Tab');
    await addRecord(page, 'mitigation', 'Strip caller tokens at the edge');
    await addRecord(
      page,
      'mitigation',
      'Rotate the upstream token hourly',
      'Issue tokens per caller.\nExpire them within the hour.\nRefuse a replay.\nLog each rotation.\nAlert on a failed rotation.',
    );

    const unlink = panelControl(page, 'Unlink mitigation 2');
    expect(await scrollPaneTo(unlink, 'bottom')).toBe(true);
    const pressed = await screenBoxOf(unlink);
    const add = panelControl(page, 'Add mitigation');
    const scrolled = await scrolledAbove(add);
    await unlink.click();

    await expect(panelField(page, 'textbox', 'Mitigation 2 title')).toHaveValue(
      'Rotate the upstream token hourly',
    );
    await expect(unlink).toBeFocused();
    await expect(unlink).toBeInViewport({ ratio: 1 });
    expect(await scrolledAbove(add)).toBe(scrolled);
    expect(
      Math.abs((await screenBoxOf(unlink)).y - pressed.y),
    ).toBeLessThanOrEqual(1);
  },
);

test('a record arriving from another tab above the rows in view leaves those rows where they are', async ({
  browserName,
  context,
  page,
}) => {
  test.skip(
    browserName === 'webkit',
    'Safari has no scroll anchoring, so rows in view move when another tab adds a record above them.',
  );
  const other = await context.newPage();
  await openTwoDiagrams(page);
  await openTwoDiagrams(other);
  await selectNode(page, storefront.shopper);
  await expandPane(page);
  await expandThreat(page, storefront.takeover);
  await addRecord(page, 'assumption', 'Callers rotate their tokens.');
  await addRecord(page, 'assumption', 'The edge strips unknown headers.');
  await addRecord(page, 'assumption', 'Upstream logs never hold tokens.');
  const addMitigation = panelControl(page, 'Add mitigation');
  expect(await scrollPaneTo(addMitigation, 'top')).toBe(true);
  const drawn = await settledBox(addMitigation);

  await selectNode(other, storefront.shopper);
  await expandThreat(other, storefront.takeover);
  await addRecord(other, 'mitigation', 'Strip caller tokens at the edge');

  await expect(
    panelControl(page, 'Mitigation 2, Strip caller tokens at the edge'),
  ).toBeVisible();
  expect(await settledBox(addMitigation)).toEqual(drawn);
});

test(
  'a long refusal stays available to screen readers without taking space above the phone pane',
  { tag: '@phone-only' },
  async ({ page }) => {
    await openTwoDiagrams(page);
    await selectByKeyboard(page, storefront.catalogue);
    await expandPane(page);
    await expect(threatPanel(page)).toBeVisible();
    await nodeNamed(page, storefront.catalogue).focus();

    await page.keyboard.press('Enter');
    await page.keyboard.press('End');
    await page.keyboard.insertText(softHyphen);
    await page.keyboard.press('Enter');
    const said = editAnnouncement(page);
    await expect(said).toContainText('Catalogue');

    expect((await said.boundingBox())?.height).toBe(0);
    await onScreen(panelControl(page, 'Close threats'));
  },
);

test('a record edit in one tab reaches another, which keeps its own selection', async ({
  context,
  page,
}) => {
  const other = await context.newPage();
  await openTwoDiagrams(page);
  await openTwoDiagrams(other);
  const catalogue = await selectNode(other, storefront.catalogue);

  await selectNode(page, storefront.shopper);
  await expandPane(page);
  await expandThreat(page, storefront.takeover);
  await panelControl(page, 'Add mitigation').click();
  await page.keyboard.type('Strip caller tokens at the edge');
  await page.keyboard.press('Tab');
  await expect(
    panelField(page, 'combobox', 'Mitigation 2 status'),
  ).toBeVisible();

  await expect.poll(() => undoOffered(other)).toBe(true);
  await expect(catalogue).toHaveClass(/selected/u);
  await expect(
    threatPanel(other).getByRole('heading', { name: /Catalogue/u }),
  ).toBeVisible();

  await selectByKeyboard(other, storefront.shopper);
  await expandThreat(other, storefront.takeover);
  await expect(
    panelControl(other, 'Mitigation 2, Strip caller tokens at the edge'),
  ).toBeVisible();
  await chooseInPanel(other, 'Mitigation 2 status', 'Verified');

  await expect(
    panelField(page, 'combobox', 'Mitigation 2 status'),
  ).toContainText(/verified/iu);
  await expect(nodeNamed(page, storefront.shopper)).toHaveClass(/selected/u);
});

test(
  "an element's Details tab adds an assumption on the element, counts it while unconfirmed, and unlinking it from the element removes it",
  { tag: '@phone' },
  async ({ page }) => {
    await openTwoDiagrams(page);
    await selectNode(page, storefront.shopper);
    await showDetails(page);
    const details = threatPanel(page).getByRole('tab', {
      name: /^Details/u,
    });
    await expect(details).toHaveText('Details');

    await addRecord(page, 'assumption', 'The shopper signs in with a passkey.');

    await expect(panelControl(page, 'Add assumption')).toBeFocused();
    await expect(details).toHaveAccessibleName(
      'Details, 1 unconfirmed assumption',
    );
    await chooseInPanel(page, 'Assumption 1 status', 'Valid');
    await expect(details).toHaveText('Details');

    await panelControl(page, 'Unlink assumption 1').click();
    await expect(
      panelField(page, 'combobox', 'Assumption 1 status'),
    ).toHaveCount(0);
    await expect(panelControl(page, 'Add assumption')).toBeFocused();
  },
);

test(
  "an element's Details tab adds a link that opens in a new tab under its host, refuses an address that is not web, and removes it",
  { tag: '@phone' },
  async ({ page }) => {
    await openTwoDiagrams(page);
    await selectNode(page, storefront.shopper);
    await showDetails(page);
    const links = threatPanel(page).getByRole('group', { name: /^Links/u });

    await links.getByRole('button', { name: 'Add link' }).click();
    await expect(panelField(page, 'textbox', 'Label')).toBeFocused();
    await panelField(page, 'textbox', 'Label').fill('Sign-in design');
    await panelField(page, 'textbox', 'Web address').fill(
      'ftp://files.example.com/sign-in',
    );
    await panelControl(page, 'Save link').click();
    await expect(
      links.getByText(
        'Use an address that starts with http:// or https://, with no spaces.',
      ),
    ).toBeVisible();
    await expect(panelField(page, 'textbox', 'Web address')).toBeFocused();
    await expect(panelField(page, 'textbox', 'Web address')).toHaveAttribute(
      'aria-invalid',
      'true',
    );

    await panelField(page, 'textbox', 'Web address').fill(
      'https://wiki.example.com/sign-in',
    );
    await page.keyboard.press('Enter');
    const opened = links.getByRole('link', {
      name: 'Sign-in design, wiki.example.com, opens in a new tab',
    });
    await expect(opened).toHaveAttribute(
      'href',
      'https://wiki.example.com/sign-in',
    );
    await expect(opened).toHaveAttribute('target', '_blank');
    await expect(opened).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(links.getByRole('button', { name: 'Add link' })).toBeFocused();
    expect(await undoOffered(page)).toBe(true);

    await panelControl(page, 'Remove link Sign-in design').click();
    await expect(opened).toHaveCount(0);
    await expect(links.getByRole('button', { name: 'Add link' })).toBeFocused();
  },
);
