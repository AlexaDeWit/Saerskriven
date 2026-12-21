import { expect, test } from '@playwright/test';
import {
  downloaded,
  featureCompleteFile,
  menuItem,
  openFile,
  openMenu,
  readBack,
  savedFromMenu,
  selectNode,
  showDetails,
  threatPanel,
} from './studio.fixtures.js';

const convert = 'Convert to a Saerskriven model';

test(
  'opens a Threat Dragon file with the offer to convert, and leaves off what it cannot keep',
  { tag: '@phone' },
  async ({ page }) => {
    await openFile(page, featureCompleteFile);

    const offer = page.getByTestId('convert-offer');
    await expect(offer).toContainText('Threat Dragon JSON');
    await expect(offer).toContainText('assumptions');
    await expect(page.getByTestId('accent-bar')).toHaveCount(0);
    await offer
      .getByRole('button', { name: 'Dismiss conversion offer' })
      .click();
    await expect(offer).toBeEmpty();
    await page.getByRole('button', { name: 'Dismiss report' }).click();

    await selectNode(page, /^Paper archive/u);
    await showDetails(page);
    const panel = threatPanel(page);
    await expect(panel.getByRole('button', { name: 'Add link' })).toHaveCount(
      0,
    );
    await expect(panel.getByTestId('not-kept').first()).toContainText(
      'Not kept in a Threat Dragon JSON file',
    );
    await expect(
      panel.getByRole('button', { name: convert }).first(),
    ).toBeVisible();
  },
);

test('converts from the File menu, saving Saerskriven YAML under the file name, and turns every control on', async ({
  page,
}) => {
  await openFile(page, featureCompleteFile);
  await openMenu(page);

  const written = await downloaded(page, () => menuItem(page, convert).click());

  expect(written.name).toBe('feature-complete.yaml');
  expect(readBack(written.text).format).toBe('saerskriven-yaml');
  await expect(page.getByTestId('convert-offer')).toBeEmpty();
  await expect(page.getByTestId('accent-bar')).toBeVisible();
  await expect(page.getByTestId('loss-report')).toBeEmpty();
  await selectNode(page, /^Paper archive/u);
  await showDetails(page);
  await expect(
    threatPanel(page).getByRole('button', { name: 'Add link' }),
  ).toBeVisible();
  await openMenu(page);
  await expect(menuItem(page, convert)).toHaveCount(0);
});

test('converts from the offer with the keyboard', async ({ page }) => {
  await openFile(page, featureCompleteFile);
  const button = page
    .getByTestId('convert-offer')
    .getByRole('button', { name: convert });
  await button.focus();

  const written = await downloaded(page, () => page.keyboard.press('Enter'));

  expect(written.name).toBe('feature-complete.yaml');
});

test('takes the offer away once Save as writes the file as Saerskriven YAML', async ({
  page,
}) => {
  await openFile(page, featureCompleteFile);
  const offer = page.getByTestId('convert-offer');
  await expect(offer).toContainText('Threat Dragon JSON');
  await openMenu(page);
  await menuItem(page, 'Save as').click();

  const written = await savedFromMenu(page, 'Save as Saerskriven YAML');

  expect(written.name).toBe('feature-complete.yaml');
  await expect(offer).toBeEmpty();
  await expect(page.getByRole('button', { name: convert })).toHaveCount(0);
  await expect(page.getByTestId('accent-bar')).toBeVisible();
});
