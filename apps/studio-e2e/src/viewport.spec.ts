import { expect, test, type Locator, type Page } from '@playwright/test';
import { boxAt, modelWith } from '@saerskriven/model/fixtures';
import { commandKey } from './chords.fixtures.js';
import {
  boxesOverlap,
  canvasContainer,
  canvasSettled,
  screenBoxOf,
  viewportTransform,
  viewportZoom,
} from './canvas.fixtures.js';
import {
  chromeCard,
  nodeNamed,
  openFile,
  openModelDocument,
  openPlaceholder,
  openTwoDiagrams,
  placeholder,
  twoDiagramsFile,
} from './studio.fixtures.js';

const furthestAcross = /^Payment\sgateway, process/u;

const furthestDown = /^Card numbers never reach the shop\., note/u;

const clearanceOf = async (
  page: Page,
  name: RegExp,
): Promise<Record<string, number>> => {
  const canvas = await screenBoxOf(canvasContainer(page), 'the canvas');
  const node = await screenBoxOf(nodeNamed(page, name), name.source);
  return {
    left: node.x - canvas.x,
    top: node.y - canvas.y,
    right: canvas.x + canvas.width - (node.x + node.width),
    bottom: canvas.y + canvas.height - (node.y + node.height),
  };
};

const drawnInside = async (page: Page, name: RegExp): Promise<void> => {
  const clear = await clearanceOf(page, name);
  expect(
    Math.min(...Object.values(clear)),
    `${name.source} sits inside the canvas: ${JSON.stringify(clear)}`,
  ).toBeGreaterThan(0);
};

const clusterRegion = (page: Page): Locator =>
  page.getByRole('region', { name: 'Zoom and fit' });

const clearOfTheCluster = async (page: Page, name: RegExp): Promise<void> => {
  const cluster = await screenBoxOf(clusterRegion(page), 'the cluster');
  const node = await screenBoxOf(nodeNamed(page, name), name.source);

  expect(
    cluster.y - (node.y + node.height),
    `${name.source} clears the cluster the padding keeps room for`,
  ).toBeGreaterThan(0);
};

test('a real model opens fitted, so the elements at its far corners are drawn inside the canvas', async ({
  page,
}) => {
  await openTwoDiagrams(page);

  await drawnInside(page, furthestAcross);
  await drawnInside(page, furthestDown);
  await clearOfTheCluster(page, furthestDown);
});

test(
  'a tall diagram whose top element is centred opens with that element clear of the card',
  { tag: '@phone' },
  async ({ page }) => {
    const box = { width: 160, height: 80 };
    await openModelDocument(
      page,
      modelWith({
        elements: [
          boxAt('column-top', 0, 0, 'actor', box, 'Top'),
          boxAt('column-bottom', 0, 900, 'actor', box, 'Bottom'),
        ],
      }),
    );

    const card = await screenBoxOf(chromeCard(page), 'the card');
    const top = await screenBoxOf(nodeNamed(page, /^Top, actor/u), 'Top');
    expect(top.x).toBeGreaterThan(card.x);
    expect(top.x + top.width).toBeLessThan(card.x + card.width);
    expect(top.y).toBeGreaterThanOrEqual(card.y + card.height);
    await drawnInside(page, /^Bottom, actor/u);
  },
);

test('the placeholder opens fitted as well', async ({ page }) => {
  await openPlaceholder(page);

  await drawnInside(page, placeholder.store);
  expect(
    await viewportZoom(page),
    'the placeholder is drawn larger than life, which only a fit does',
  ).toBeGreaterThan(1);
  const cluster = await screenBoxOf(clusterRegion(page), 'the zoom cluster');
  for (const [name, called] of [
    [placeholder.actor, 'the actor'],
    [placeholder.store, 'the store'],
  ] as const) {
    expect(
      boxesOverlap(cluster, await screenBoxOf(nodeNamed(page, name), called)),
      `the zoom cluster covers ${called}`,
    ).toBe(false);
  }
});

test('selecting an element at the edge does not snap the viewport to centre it', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  const node = nodeNamed(page, furthestAcross);
  const before = await viewportTransform(page);

  await node.click();
  await expect(node).toHaveClass(/selected/u);
  await expect.poll(() => viewportTransform(page)).toBe(before);
});

test('a script focus on an off-screen element, with no Tab before it, does not pan the viewport', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  const node = nodeNamed(page, furthestAcross);
  const canvas = await canvasContainer(page).boundingBox();
  expect(canvas).not.toBeNull();
  const from = {
    x: (canvas?.x ?? 0) + (canvas?.width ?? 0) / 2,
    y: (canvas?.y ?? 0) + (canvas?.height ?? 0) / 2,
  };

  await page.keyboard.down('Space');
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 400, from.y, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up('Space');
  await canvasSettled(page);
  const drawn = await node.boundingBox();
  expect(drawn).not.toBeNull();
  expect((drawn?.x ?? 0) > (canvas?.x ?? 0) + (canvas?.width ?? 0)).toBe(true);
  const before = await viewportTransform(page);

  await node.focus();
  await page.keyboard.press('Enter');
  await expect(node).toHaveClass(/selected/u);
  await canvasSettled(page);
  expect(await viewportTransform(page)).toBe(before);
});

test('a file opened over the model on screen is fitted again', async ({
  page,
}) => {
  await openFile(page, twoDiagramsFile);

  await drawnInside(page, furthestAcross);
  await drawnInside(page, furthestDown);
});

test('the cluster floats over the bottom right corner of the canvas', async ({
  page,
}) => {
  await openPlaceholder(page);

  const canvas = await screenBoxOf(canvasContainer(page), 'the canvas');
  const cluster = await screenBoxOf(clusterRegion(page), 'the cluster');

  expect(cluster.x).toBeGreaterThan(canvas.x + canvas.width / 2);
  expect(cluster.y).toBeGreaterThan(canvas.y + canvas.height / 2);
  expect(cluster.x + cluster.width).toBeLessThanOrEqual(
    canvas.x + canvas.width,
  );
  expect(cluster.y + cluster.height).toBeLessThanOrEqual(
    canvas.y + canvas.height,
  );
});

test('the cluster zooms and fits by pointer, and says which chord does the same', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  const fitted = await viewportTransform(page);

  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(async () => viewportTransform(page)).not.toBe(fitted);
  const closer = await viewportTransform(page);

  await page.getByRole('button', { name: 'Zoom out' }).click();
  await expect.poll(async () => viewportTransform(page)).not.toBe(closer);

  await page.getByRole('button', { name: 'Fit to view' }).click();
  await expect.poll(async () => viewportTransform(page)).toBe(fitted);
  await drawnInside(page, furthestAcross);
});

test('each control in the cluster says which chord runs it, to a pointer and to a reader alike', async ({
  page,
}) => {
  await openPlaceholder(page);
  const tooltip = page.getByRole('tooltip');
  const fit = page.getByRole('button', { name: 'Fit to view' });

  await expect(fit).toHaveAttribute(
    'aria-keyshortcuts',
    `${await commandKey(page)}+0`,
  );
  await fit.hover();
  await expect(tooltip).toContainText(
    (await commandKey(page)) === 'Meta' ? '⌘0' : 'Ctrl+0',
  );

  await page.mouse.move(0, 0);
  await expect(tooltip).toHaveCount(0);

  await page.getByRole('button', { name: 'Zoom in' }).focus();

  await expect(tooltip).toContainText(
    (await commandKey(page)) === 'Meta' ? '⌘=' : 'Ctrl+=',
  );
});
