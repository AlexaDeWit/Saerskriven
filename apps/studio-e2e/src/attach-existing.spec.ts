import { expect, test, type Page } from '@playwright/test';
import { sharedModelInput } from '@saerskriven/model/fixtures';
import {
  chooseExisting,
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
  selectNode,
  storefront,
  threatSummary,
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

test('an element attached from the threat editor can be detached again', async ({
  page,
}) => {
  await onCatalogue(page);
  await expandThreat(page, listings);
  const attached = panelControl(page, 'Detach Order ledger');
  await expect(attached).toHaveCount(0);

  await chooseExisting(page, 'Existing element', 'Order ledger');
  await panelControl(page, 'Attach existing element').click();
  await expect(attached).toBeVisible();

  await attached.click();

  await expect(attached).toHaveCount(0);
  await expect(threatSummary(page, listings)).toBeVisible();
});

test('detaching the last element removes the threat, and undo restores it', async ({
  page,
}) => {
  await onCatalogue(page);
  await expandThreat(page, listings);
  await panelControl(page, 'Detach read the product listings').click();
  await expect(panelControl(page, 'Detach Catalogue')).toBeVisible();

  await panelControl(page, 'Detach Catalogue').click();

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
