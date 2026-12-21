import { expect, test, type Page } from '@playwright/test';
import { sharedModelInput } from '@saerskriven/model/fixtures';
import {
  attachments,
  existingField,
  existingList,
  existingOptions,
  expandPane,
  expandThreat,
  nodeNamed,
  openModelDocument,
  openTwoDiagrams,
  panelControl,
  runFromMenu,
  runFromThreat,
  selectByKeyboard,
  selectNode,
  storefront,
  threatSummary,
  toggleAttachment,
} from './studio.fixtures.js';

const unattached = 'Refund policy abused';

const listings = /Unpublished listings readable/u;

const onCatalogue = async (page: Page): Promise<void> => {
  await openTwoDiagrams(page);
  await selectNode(page, storefront.catalogue);
};

test('the threat attached to nothing is offered first, and attaching it is one undo step', async ({
  page,
}) => {
  await onCatalogue(page);
  const trigger = existingField(page, 'Existing threat');
  await trigger.scrollIntoViewIfNeeded();
  await trigger.click();
  await expect(existingOptions(page).first()).toHaveAccessibleName(
    `${unattached} threat 11, Severity: Low, Status: Open, attached to no element`,
  );

  await existingOptions(page).first().click();
  await expect(existingList(page)).toHaveCount(0);
  await panelControl(page, 'Attach existing threat').click();
  await expect(threatSummary(page, /Refund policy abused/u)).toBeVisible();

  await runFromMenu(page, 'Undo');

  await expect(threatSummary(page, /Refund policy abused/u)).toHaveCount(0);
});

test('an element put on a threat from its line can be taken off again', async ({
  page,
}) => {
  await onCatalogue(page);
  await expandThreat(page, listings);
  const line = attachments(page);
  await expect(line).not.toContainText('Order ledger');

  await toggleAttachment(page, 'Order ledger');
  const option = existingOptions(page).filter({
    has: page.getByText('Order ledger', { exact: true }),
  });
  await expect(option).toHaveAttribute('aria-pressed', 'true');
  await expect(line).toContainText('Order ledger');

  await toggleAttachment(page, 'Order ledger');
  await expect(option).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Escape');

  await expect(existingList(page)).toHaveCount(0);
  await expect(line).toBeFocused();
  await expect(line).not.toContainText('Order ledger');
  await expect(threatSummary(page, listings)).toBeVisible();
});

test("the threat's own menu takes it off this element and leaves it on the other", async ({
  page,
}) => {
  await onCatalogue(page);
  await expandThreat(page, listings);

  await runFromThreat(page, 'Take off this element');

  await expect(threatSummary(page, listings)).toHaveCount(0);
  await selectByKeyboard(page, /^read the product listings, flow/u);
  await expect(threatSummary(page, listings)).toBeVisible();
});

test('taking a threat off its last element removes it, and undo restores it', async ({
  page,
}) => {
  await onCatalogue(page);
  await expandThreat(page, listings);
  await toggleAttachment(page, 'read the product listings');
  await expect(attachments(page)).toHaveText(/Catalogue/u);

  await toggleAttachment(page, 'Catalogue');

  await expect(threatSummary(page, listings)).toHaveCount(0);

  await runFromMenu(page, 'Undo');

  await expect(threatSummary(page, listings)).toBeVisible();
});

test(
  'an element with no threat shows its first options whole in the short panel, and Backspace on the closed field removes nothing',
  { tag: '@phone' },
  async ({ page }) => {
    await openModelDocument(page, sharedModelInput);
    const customer = /^Customer, actor/u;
    await selectNode(page, customer);
    await expandPane(page);
    const field = existingField(page, 'Existing threat');
    await field.focus();
    await page.keyboard.press('Backspace');
    await expect(nodeNamed(page, customer)).toHaveCount(1);

    await field.click();

    await expect(existingOptions(page).first()).toBeInViewport({ ratio: 1 });
    const clipped = await existingList(page).evaluate(
      (list) =>
        list.clientHeight <
        (list.firstElementChild?.getBoundingClientRect().height ?? Infinity),
    );
    expect(clipped).toBe(false);
  },
);
