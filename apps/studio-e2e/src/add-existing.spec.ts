import { expect, test, type Page } from '@playwright/test';
import { canvasInteractionClassNames } from '@saerskriven/canvas';
import type { ModelInput } from '@saerskriven/model';
import { sharedModelInput } from '@saerskriven/model/fixtures';
import { screenBoxOf } from './canvas.fixtures.js';
import {
  clickInsideCorner,
  diagramChoice,
  diagramSwitcher,
  nodeNamed,
  openModelDocument,
  openSwitcher,
  runFromMenu,
  selectByKeyboard,
  selectNode,
  tabTo,
  threatPanel,
  threatSummary,
  runFromSwitcher,
} from './studio.fixtures.js';

const picker = (page: Page) =>
  page.getByRole('region', { name: 'Add existing element' });

const paymentsApi = /^Payments API, process/u;

const flowBlocks = (page: Page): Promise<string> =>
  page.locator(`.${canvasInteractionClassNames.flowBlockSurface}`).innerHTML();

const chargeOnOneDiagram: ModelInput = {
  ...sharedModelInput,
  diagrams: sharedModelInput.diagrams.map((diagram) =>
    diagram.id === 'payments'
      ? {
          ...diagram,
          placements: diagram.placements.filter(
            ({ element }) => element !== 'charge',
          ),
        }
      : diagram,
  ),
};

test('Add existing element picks by keyboard and adds the picks to the diagram on screen as one undo step', async ({
  page,
}) => {
  await openModelDocument(page, sharedModelInput);
  await expect(nodeNamed(page, /^Card vault, store/u)).toHaveCount(0);

  await page.keyboard.press('e');
  const vault = picker(page).getByRole('button', { name: 'Card vault' });
  await expect(vault).toBeFocused();
  await expect(vault).toHaveAccessibleDescription(/Payments/u);
  await expect(picker(page).getByRole('button', { name: 'Score' })).toHaveCount(
    0,
  );
  await page.keyboard.press('Space');
  await expect(vault).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Enter');
  await expect(vault).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Enter');
  await expect(vault).toHaveAttribute('aria-pressed', 'true');
  const add = picker(page).getByRole('button', { name: 'Add 1' });
  await tabTo(page, add, vault);
  await page.keyboard.press('Enter');

  await expect(picker(page)).toHaveCount(0);
  await expect(
    nodeNamed(page, /^Card vault, store, also on Payments$/u),
  ).toBeFocused();
  await expect(
    nodeNamed(page, /^Charge, flow, from Payments API to Card vault,/u),
  ).toHaveCount(1);
  await expect(nodeNamed(page, /^Score, flow/u)).toHaveCount(0);

  await runFromMenu(page, 'Undo');

  await expect(nodeNamed(page, /^Card vault, store/u)).toHaveCount(0);
  await expect(
    nodeNamed(page, /^Charge, flow, .*Card vault on another diagram/u),
  ).toHaveCount(1);
});

test('a pick connected to the diagram brings its flow, and the box that says so keeps it off', async ({
  page,
}) => {
  await openModelDocument(page, sharedModelInput);
  const fraudCheck = picker(page).getByRole('button', { name: 'Fraud check' });
  const flows = picker(page).getByRole('button', {
    name: 'Bring 1 connecting flow',
  });
  const score = nodeNamed(page, /^Score, flow, from Fraud check to Payments/u);

  await runFromSwitcher(page, 'Add existing element');
  await expect(flows).toHaveCount(0);
  await fraudCheck.click();
  await expect(flows).toHaveAttribute('aria-pressed', 'true');
  await flows.click();
  await expect(flows).toHaveAttribute('aria-pressed', 'false');
  await picker(page).getByRole('button', { name: 'Add 1' }).click();
  await expect(nodeNamed(page, /^Fraud check, process/u)).toHaveCount(1);
  await expect(score).toHaveCount(0);

  await runFromMenu(page, 'Undo');
  await runFromSwitcher(page, 'Add existing element');
  await fraudCheck.click();
  await picker(page).getByRole('button', { name: 'Add 1' }).click();
  await expect(score).toHaveCount(1);
});

test('a flow deleted from one diagram is put back between the elements it left there, with its threats', async ({
  page,
}) => {
  await openModelDocument(page, sharedModelInput);
  const charge = nodeNamed(page, /^Charge, flow, .*also on High level$/u);
  await openSwitcher(page);
  await diagramChoice(page, 'Payments').click();
  await expect(charge).toHaveCount(1);
  await selectByKeyboard(page, /^Charge, flow/u);
  const replayed = threatSummary(page, /Charge replayed/u);
  await expect(replayed).toHaveCount(1);
  await page.keyboard.press('Delete');
  await expect(charge).toHaveCount(0);

  await page.keyboard.press('e');
  const box = picker(page).getByRole('button', { name: 'Charge' });
  await expect(box).toHaveAttribute('aria-pressed', 'false');
  await expect(box).toHaveAccessibleDescription(
    'from Payments API to Card vault, on High level',
  );
  await box.click();
  await picker(page).getByRole('button', { name: 'Add 1' }).click();

  await expect(charge).toHaveClass(/selected/u);
  await expect(replayed).toHaveCount(1);
});

test('a click anywhere on a box of Add existing element picks it, and a second puts it back', async ({
  page,
}) => {
  await openModelDocument(page, sharedModelInput);
  await runFromSwitcher(page, 'Add existing element');
  const vault = picker(page).getByRole('button', { name: 'Card vault' });
  expect((await screenBoxOf(vault)).height).toBeGreaterThanOrEqual(44);

  await clickInsideCorner(vault);
  await expect(vault).toHaveAttribute('aria-pressed', 'true');
  await expect(
    picker(page).getByRole('button', { name: 'Add 1' }),
  ).toBeVisible();
  await clickInsideCorner(vault);

  await expect(vault).toHaveAttribute('aria-pressed', 'false');
});

const manyOffered: ModelInput = {
  ...sharedModelInput,
  elements: [
    ...sharedModelInput.elements,
    ...Array.from({ length: 24 }, (_, index) => ({
      kind: 'process' as const,
      id: `worker-${String(index + 1)}`,
      name: `Queue worker ${String(index + 1)}`,
      description: '',
      outOfScope: false,
      reasonOutOfScope: '',
    })),
  ],
  diagrams: sharedModelInput.diagrams.map((diagram) =>
    diagram.id === 'payments'
      ? {
          ...diagram,
          placements: [
            ...diagram.placements,
            ...Array.from({ length: 24 }, (_, index) => ({
              element: `worker-${String(index + 1)}`,
              position: { x: 1000 + index * 200, y: 0 },
              size: { width: 120, height: 120 },
            })),
          ],
        }
      : diagram,
  ),
};

test(
  'a long list is one Tab stop from Add, keeps the room around the text of its boxes, and finds two elements one after the other by typing',
  { tag: '@phone' },
  async ({ page }) => {
    await openModelDocument(page, manyOffered);
    await page.keyboard.press('e');
    const vault = picker(page).getByRole('button', { name: 'Card vault' });
    await expect(vault).toBeFocused();
    const box = await screenBoxOf(vault);
    const detail = await screenBoxOf(
      vault.getByText('store, on Payments', { exact: true }),
    );
    expect(box.y + box.height - (detail.y + detail.height)).toBeGreaterThan(6);

    await page.keyboard.press('Tab');
    await expect(
      picker(page).getByRole('button', { name: 'Add', exact: true }),
    ).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.type('worker 17');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Space');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('valut');
    await page.keyboard.press('ArrowDown');
    await expect(vault).toBeFocused();
    await page.keyboard.press('Space');
    await expect(
      picker(page).getByRole('button', { name: /^Queue worker/u }),
    ).toHaveAttribute('aria-pressed', 'true');
    await picker(page).getByRole('button', { name: 'Add 2' }).click();

    await expect(nodeNamed(page, /^Queue worker 17, process/u)).toHaveCount(1);
    await expect(nodeNamed(page, /^Card vault, store/u)).toHaveCount(1);
  },
);

test('Escape puts the picker away with nothing added', async ({ page }) => {
  await openModelDocument(page, sharedModelInput);
  await runFromSwitcher(page, 'Add existing element');
  await expect(
    picker(page).getByRole('button', { name: 'Card vault' }),
  ).toBeFocused();

  await page.keyboard.press('Space');
  await page.keyboard.press('Escape');

  await expect(picker(page)).toHaveCount(0);
  await expect(nodeNamed(page, /^Card vault, store/u)).toHaveCount(0);
});

test('a flow on two diagrams draws the name blocks it draws on one, its name alone saying where else it is', async ({
  baseURL,
  browser,
  page,
}) => {
  await openModelDocument(page, sharedModelInput);
  await expect(
    nodeNamed(page, /^Charge, flow, .*also on Payments$/u),
  ).toHaveCount(1);
  const shared = await flowBlocks(page);

  const alone = await browser.newPage({
    baseURL,
    locale: 'en-CA',
    viewport: page.viewportSize(),
  });
  await openModelDocument(alone, chargeOnOneDiagram);
  await expect(nodeNamed(alone, /^Charge, flow/u)).toHaveCount(1);
  await expect(nodeNamed(alone, /^Charge, flow, .*also on/u)).toHaveCount(0);
  const single = await flowBlocks(alone);
  await alone.close();

  expect(shared).toContain('Charge');
  expect(single).toBe(shared);
});

test('a name on the Also on line shows that diagram with the element selected, by keyboard', async ({
  page,
}) => {
  await openModelDocument(page, sharedModelInput);
  await selectNode(page, paymentsApi);
  const show = threatPanel(page).getByRole('button', {
    name: 'Show on Payments',
  });
  await expect(show).toBeVisible();

  await show.focus();
  await page.keyboard.press('Enter');

  await expect(diagramSwitcher(page)).toHaveText('Payments');
  const there = nodeNamed(
    page,
    /^Payments API, process, .*also on High level$/u,
  );
  await expect(there).toBeFocused();
  await expect(there).toHaveClass(/selected/u);
  await expect(
    threatPanel(page).getByRole('button', { name: 'Show on High level' }),
  ).toBeVisible();
});
