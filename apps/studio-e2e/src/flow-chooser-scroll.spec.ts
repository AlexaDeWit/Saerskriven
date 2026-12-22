import { expect, test, type Page } from '@playwright/test';
import {
  elementOf,
  placementOf,
  type DrawnElement,
  type Model,
} from '@saerskriven/model';
import { committedModel, elementId } from '@saerskriven/model/fixtures';
import { edgesOf } from './canvas.fixtures.js';
import {
  flowTargets,
  focusedExisting,
  openModelDocument,
  selectByKeyboard,
  startFlow,
  storefront,
} from './studio.fixtures.js';

const crowd = 40;

const extraActor = (index: number): DrawnElement => ({
  kind: 'actor',
  id: elementId(`el-extra-${String(index)}`),
  name: `Extra ${String(index)}`,
  description: '',
  outOfScope: false,
  reasonOutOfScope: '',
  position: { x: 0, y: 600 },
  size: { width: 140, height: 80 },
});

const crowdedModel = (): Model => {
  const model = committedModel('two-diagrams.model.json');
  const extras = Array.from({ length: crowd }, (_, index) => extraActor(index));
  return {
    ...model,
    elements: [...extras.map(elementOf), ...model.elements],
    diagrams: model.diagrams.map((diagram, index) =>
      index === 0
        ? {
            ...diagram,
            placements: [...extras.map(placementOf), ...diagram.placements],
          }
        : diagram,
    ),
  };
};

const listCapsAndScrolls = async (page: Page): Promise<void> => {
  await openModelDocument(page, crowdedModel());
  await selectByKeyboard(page, storefront.webShop);
  await startFlow(page);
  const card = page.getByRole('region', { name: 'Flow from Web shop to' });
  const window = page.viewportSize() ?? { width: 0, height: 0 };
  const drawn = await edgesOf(card);
  expect(drawn.left).toBeGreaterThanOrEqual(0);
  expect(drawn.right).toBeLessThanOrEqual(window.width);
  expect(drawn.bottom).toBeLessThanOrEqual(window.height);

  for (const key of ['End', 'Home']) {
    await page.keyboard.press(key);
    await expect(focusedExisting(page)).toBeInViewport({ ratio: 1 });
  }

  await page.keyboard.type('catal');
  await expect(flowTargets(page).getByRole('listitem')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(card).toHaveCount(0);
};

test.describe('in a short window', () => {
  test.use({ viewport: { width: 1280, height: 400 } });

  test('the list of flow targets stays inside the window, and keeps the keyboard cursor in view', async ({
    page,
  }) => {
    await listCapsAndScrolls(page);
  });
});

test(
  'the list of flow targets stays inside a phone window and keeps the keyboard cursor in view',
  { tag: '@phone' },
  async ({ page }) => {
    await listCapsAndScrolls(page);
  },
);
