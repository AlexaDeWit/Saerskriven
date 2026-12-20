import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  canvasClassNames,
  canvasInteractionClassNames,
} from '@saerskriven/canvas';
import {
  clickSvgText,
  canvasSettled,
  centreOf,
  dragBy,
  dragOnto,
  flowBlockOf,
  halfwayAlong,
  lineOf,
  placeOf,
  reachesAt,
} from './canvas.fixtures.js';
import {
  beforeCanvas,
  beforeCanvasOverSelection,
  canvasSurface,
  handleOn,
  nodeNamed,
  openPlaceholder,
  openTwoDiagrams,
  placeholder,
  runFromMenu,
  selectNode,
  storefront,
  toolButton,
} from './studio.fixtures.js';

const insideTheFrame = 6;

const boundaryHandlePoint = async (
  boundary: Locator,
  side: 'top' | 'bottom',
): Promise<{ readonly x: number; readonly y: number }> =>
  centreOf(handleOn(boundary, side));

const expectBoundaryHitTarget = async (
  page: Page,
  at: { readonly x: number; readonly y: number },
): Promise<void> => {
  await page.mouse.move(at.x, at.y);
  const target = await page.evaluate(
    ({ x, y }) => document.elementFromPoint(x, y)?.getAttribute('class') ?? '',
    at,
  );
  expect(target).toContain(canvasInteractionClassNames.boundaryHitTarget);
};

const dragFromBoundaryHandle = async (
  page: Page,
  boundary: Locator,
  side: 'top' | 'bottom',
  inward = 0,
): Promise<void> => {
  await canvasSettled(page);
  const onOutline = await boundaryHandlePoint(boundary, side);
  const from = {
    x: onOutline.x,
    y: onOutline.y + (side === 'top' ? inward : -inward),
  };
  await expectBoundaryHitTarget(page, from);
  const before = await placeOf(boundary);

  await page.mouse.down();
  await page.mouse.move(from.x + 30, from.y + 30, { steps: 8 });
  await expect(boundary).toHaveClass(/dragging/u);
  await page.mouse.up();

  await expect.poll(() => placeOf(boundary)).not.toBe(before);
};

test('the selection moves between an element and a flow, either way', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  const webShop = nodeNamed(page, storefront.webShop);
  const selectedFlow = page.locator('.react-flow__edge.selected');

  await webShop.click();
  await expect(webShop).toHaveClass(/selected/u);
  await expect(nodeNamed(page, storefront.shopper)).not.toHaveClass(
    /selected/u,
  );

  await beforeCanvasOverSelection(page).focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(selectedFlow).toHaveCount(1);
  await expect(webShop).not.toHaveClass(/selected/u);

  await webShop.click();
  await expect(webShop).toHaveClass(/selected/u);
  await expect(selectedFlow).toHaveCount(0);
});

test('a flow under a selected trust boundary takes a line or label click', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  const boundary = nodeNamed(page, storefront.shopNetwork);
  const flowName = /^read the product listings, flow/u;
  const flow = nodeNamed(page, flowName);

  const onOutline = await boundaryHandlePoint(boundary, 'bottom');
  await page.mouse.click(onOutline.x, onOutline.y);
  await expect(boundary).toHaveClass(/selected/u);
  await canvasSettled(page);

  const onLine = await halfwayAlong(lineOf(page, flowName));
  await page.mouse.click(onLine.x, onLine.y);
  await expect(flow).toHaveClass(/selected/u);
  await expect(boundary).not.toHaveClass(/selected/u);

  await page.mouse.click(onOutline.x, onOutline.y);
  await canvasSettled(page);
  await clickSvgText(
    (await flowBlockOf(flow)).locator(`.${canvasClassNames.flowLabel}`),
  );
  await expect(flow).toHaveClass(/selected/u);
  await expect(boundary).not.toHaveClass(/selected/u);
});

test('a trust boundary selects from its drawn name', async ({ page }) => {
  await openTwoDiagrams(page);
  const boundary = nodeNamed(page, storefront.shopNetwork);

  await clickSvgText(boundary.locator(`.${canvasClassNames.label}`));

  await expect(boundary).toHaveClass(/selected/u);
});

test('a trust boundary selects from its outline, and once selected resizes from that outline and drags from just inside it', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  const boundary = nodeNamed(page, storefront.shopNetwork);

  const onOutline = await boundaryHandlePoint(boundary, 'bottom');
  await expectBoundaryHitTarget(page, onOutline);
  await page.mouse.click(onOutline.x, onOutline.y);
  await expect(boundary).toHaveClass(/selected/u);
  await canvasSettled(page);
  expect(
    await reachesAt(
      boundary.getByRole('button', {
        name: /^Resize .* from bottom$/u,
      }),
      onOutline,
    ),
  ).toBe(true);
  await dragFromBoundaryHandle(page, boundary, 'bottom', insideTheFrame);
});

test('a curve boundary drags where its outline crosses a disabled handle', async ({
  page,
}) => {
  await openPlaceholder(page);
  await toolButton(page, 'Trust boundary curve').click();
  await canvasSurface(page).focus();
  await page.keyboard.press('Enter');
  const boundary = nodeNamed(page, /^New trust boundary curve/u);
  await expect(boundary).toHaveClass(/selected/u);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(boundary).not.toHaveClass(/selected/u);

  await dragFromBoundaryHandle(page, boundary, 'top');
});

test('a selected regular node stays above a later overlapping node', async ({
  page,
}) => {
  await openPlaceholder(page);
  const actor = await selectNode(page, placeholder.actor);
  await page.getByRole('button', { name: 'Fit to view' }).click();
  const store = nodeNamed(page, placeholder.store);
  await dragOnto(page, actor, store);
  const actorBox = await actor.boundingBox();
  const storeBox = await store.boundingBox();
  expect(actorBox).not.toBeNull();
  expect(storeBox).not.toBeNull();
  const overlap = {
    left: Math.max(actorBox?.x ?? 0, storeBox?.x ?? 0),
    top: Math.max(actorBox?.y ?? 0, storeBox?.y ?? 0),
    right: Math.min(
      (actorBox?.x ?? 0) + (actorBox?.width ?? 0),
      (storeBox?.x ?? 0) + (storeBox?.width ?? 0),
    ),
    bottom: Math.min(
      (actorBox?.y ?? 0) + (actorBox?.height ?? 0),
      (storeBox?.y ?? 0) + (storeBox?.height ?? 0),
    ),
  };
  expect(overlap.right).toBeGreaterThan(overlap.left);
  expect(overlap.bottom).toBeGreaterThan(overlap.top);
  const sharedCentre = {
    x: (overlap.left + overlap.right) / 2,
    y: (overlap.top + overlap.bottom) / 2,
  };

  const top = await page.evaluate(
    ({ x, y }) =>
      document
        .elementFromPoint(x, y)
        ?.closest('.react-flow__node')
        ?.getAttribute('data-id'),
    sharedCentre,
  );
  expect(top).toBe(await actor.getAttribute('data-id'));
});

test('a drag moves the element through the store, and undo puts it back', async ({
  page,
}) => {
  await openPlaceholder(page);
  const actor = nodeNamed(page, placeholder.actor);
  const before = await placeOf(actor);

  await dragBy(page, actor, 60);

  await expect.poll(() => placeOf(actor)).not.toBe(before);

  await runFromMenu(page, 'Undo');

  await expect.poll(() => placeOf(actor)).toBe(before);
});

test('an element is reachable, selectable and movable by keyboard alone', async ({
  page,
}) => {
  await openPlaceholder(page);
  const actor = nodeNamed(page, placeholder.actor);

  await beforeCanvas(page).focus();
  await page.keyboard.press('Tab');
  await expect(nodeNamed(page, placeholder.records)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(actor).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(nodeNamed(page, placeholder.store)).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(actor).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(actor).toHaveClass(/selected/u);

  const selected = await placeOf(actor);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => placeOf(actor)).not.toBe(selected);

  await runFromMenu(page, 'Undo');
  await expect.poll(() => placeOf(actor)).toBe(selected);
});
