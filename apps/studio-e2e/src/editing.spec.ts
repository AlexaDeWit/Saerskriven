import { expect, test } from '@playwright/test';
import { canvasClassNames, minimumNodeExtent } from '@saerskriven/canvas';
import {
  boxOf,
  canvasContainer,
  canvasSettled,
  dragOnto,
  elementNodes,
  emptyCanvasPoint,
  inkBoxOf,
  screenBoxOf,
  touchDrag,
  touchSession,
  viewportTransform,
  viewportZoom,
} from './canvas.fixtures.js';
import {
  beforeCanvas,
  canvasSurface,
  cardControlsClear,
  chooseFile,
  editAnnouncement,
  menuItem,
  nameField,
  nodeNamed,
  openFallback,
  openMenu,
  openPlaceholder,
  openTwoDiagrams,
  placeByClick,
  placeholder,
  runFromMenu,
  selectNode,
  tabTo,
  storefront,
  threatPanel,
  toolButton,
  twoDiagramsFile,
  startFlow,
  flowTargets,
} from './studio.fixtures.js';
import { registeredChords } from './chords.fixtures.js';

const boxTools = [
  ['Actor', /^New actor, actor/u, 'New actor'],
  ['Process', /^New process, process/u, 'New process'],
  ['Store', /^New store, store/u, 'New store'],
  [
    'Trust boundary',
    /^New trust boundary, trust boundary/u,
    'New trust boundary',
  ],
] as const;

const previewedBoxTools = [
  ['Actor', /^New actor, actor/u, `.${canvasClassNames.actor}`, 1],
  ['Process', /^New process, process/u, `.${canvasClassNames.process}`, 1],
  ['Store', /^New store, store/u, `.${canvasClassNames.store}`, 2],
  [
    'Trust boundary',
    /^New trust boundary, trust boundary/u,
    `.${canvasClassNames.boundaryBox}`,
    1,
  ],
] as const;

const aboveFloor = { width: 100, height: 70 } as const;

const thin = { width: 10, height: 100 } as const;

const short = { width: 10, height: 10 } as const;

const keyboardTools = [
  [registeredChords['actor-tool'][0], /^New actor, actor/u],
  [registeredChords['process-tool'][0], /^New process, process/u],
  [registeredChords['store-tool'][0], /^New store, store/u],
  [registeredChords['boundary-box-tool'][0], /^New trust boundary, trust/u],
  [registeredChords['boundary-curve-tool'][0], /^New trust boundary curve/u],
] as const;

const expectInside = (
  inner: { x: number; y: number; width: number; height: number },
  outer: { x: number; y: number; width: number; height: number },
): void => {
  expect(inner.x).toBeGreaterThanOrEqual(outer.x);
  expect(inner.y).toBeGreaterThanOrEqual(outer.y);
  expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width);
  expect(inner.y + inner.height).toBeLessThanOrEqual(outer.y + outer.height);
};

const cornerTolerance = 1;

const near = (one: number, other: number): boolean =>
  Math.abs(one - other) <= cornerTolerance;

const expectJustOutsideACorner = (
  inner: { x: number; y: number; width: number; height: number },
  outer: { x: number; y: number; width: number; height: number },
): void => {
  expect(
    near(inner.x + inner.width, outer.x) ||
      near(inner.x, outer.x + outer.width),
  ).toBe(true);
  expect(
    near(inner.y + inner.height, outer.y) ||
      near(inner.y, outer.y + outer.height),
  ).toBe(true);
};

test('each box tool places its element by pointer with its name open', async ({
  page,
}) => {
  await openPlaceholder(page);

  for (const [tool, drawn, placedName] of boxTools) {
    await test.step(tool, async () => {
      const placed = await placeByClick(page, tool, drawn);

      await expect(placed).toHaveClass(/selected/u);
      const name = nameField(page, placedName);
      await expect(name).toBeFocused();
      await expect(threatPanel(page)).toBeVisible();

      await name.press('Enter');
      await expect(name).toHaveCount(0);
    });
  }
});

test('each element tool key selects its mode and Enter places it', async ({
  page,
}) => {
  await openPlaceholder(page);

  for (const [chord, named] of keyboardTools) {
    await page.keyboard.press(chord);
    await page.keyboard.press('Enter');
    await expect(nodeNamed(page, named)).toHaveCount(1);
    const opened = page.getByRole('textbox', { name: /^Name of New/u });
    await expect(opened).toBeFocused();
    await opened.press('Enter');
    await expect(opened).toHaveCount(0);
  }
  await expect(elementNodes(page)).toHaveCount(7);
});

test('a delayed focus return preserves the next keyboard placement editor', async ({
  page,
}) => {
  await openPlaceholder(page);
  const now = new Date();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now);

  await page.keyboard.press(registeredChords['actor-tool'][0]);
  await page.keyboard.press('Enter');
  const actorName = nameField(page, 'New actor');
  await expect(actorName).toBeFocused();
  await actorName.press('Enter');

  await page.keyboard.press(registeredChords['process-tool'][0]);
  await page.keyboard.press('Enter');
  const processName = nameField(page, 'New process');
  await expect(processName).toBeFocused();
  await page.clock.runFor(50);

  await expect(processName).toBeFocused();
  await processName.fill('Worker');
  await processName.press('Enter');
  await expect(nodeNamed(page, /^Worker, process/u)).toBeFocused();
});

test('Enter and Space activate a focused toolbox button', async ({ page }) => {
  await openPlaceholder(page);

  await toolButton(page, 'Actor').click();
  await toolButton(page, 'Store').focus();
  await page.keyboard.press('Enter');
  await expect(canvasContainer(page)).toHaveAttribute(
    'data-active-tool',
    'store',
  );

  await toolButton(page, 'Actor').focus();
  await page.keyboard.press('Space');
  await expect(canvasContainer(page)).toHaveAttribute(
    'data-active-tool',
    'actor',
  );
  await expect(elementNodes(page)).toHaveCount(2);
});

test('changing tools cancels a box drag before pointer release', async ({
  page,
}) => {
  await openPlaceholder(page);
  const at = await emptyCanvasPoint(page);

  await toolButton(page, 'Actor').click();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 80, at.y + 40, { steps: 4 });
  await expect(page.getByTestId('box-draft')).toBeVisible();
  await page.keyboard.press(registeredChords['select-tool'][1]);
  await expect(page.getByTestId('box-draft')).toHaveCount(0);
  await page.mouse.up();

  await expect(nodeNamed(page, /^New actor, actor/u)).toHaveCount(0);
  await openMenu(page);
  await expect(menuItem(page, 'Undo')).toHaveAttribute('aria-disabled', 'true');
});

test('the attribution link remains a link in boundary curve mode', async ({
  page,
}) => {
  await openPlaceholder(page);
  await toolButton(page, 'Trust boundary curve').click();

  const prevented = await page
    .getByRole('link', { name: 'React Flow attribution' })
    .evaluate((link) => {
      const event = new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
        detail: 1,
      });
      link.dispatchEvent(event);
      return event.defaultPrevented;
    });

  expect(prevented).toBe(false);
  await expect(page.getByTestId('curve-draft')).toHaveCount(0);
});

test('the boundary curve tool adds waypoints and double click finishes it', async ({
  page,
}) => {
  await openPlaceholder(page);
  const canvas = await canvasContainer(page).boundingBox();
  expect(canvas).not.toBeNull();
  const first = {
    x: (canvas?.x ?? 0) + (canvas?.width ?? 0) * 0.65,
    y: (canvas?.y ?? 0) + (canvas?.height ?? 0) * 0.65,
  };
  const last = { x: first.x + 80, y: first.y + 50 };

  await toolButton(page, 'Trust boundary curve').click();
  await page.mouse.click(first.x, first.y);
  await expect(page.getByTestId('curve-draft').locator('circle')).toHaveCount(
    1,
  );
  await page.mouse.dblclick(last.x, last.y);

  await expect(
    nodeNamed(page, /^New trust boundary curve, trust boundary/u),
  ).toHaveCount(1);
  await expect(canvasContainer(page)).toHaveAttribute(
    'data-active-tool',
    'select',
  );
});

test('Enter finishes a boundary curve after two waypoint clicks', async ({
  page,
}) => {
  await openPlaceholder(page);
  const first = await emptyCanvasPoint(page);

  await toolButton(page, 'Trust boundary curve').click();
  await page.mouse.click(first.x, first.y);
  await page.mouse.click(first.x + 80, first.y + 50);
  await page.keyboard.press('Enter');

  await expect(
    nodeNamed(page, /^New trust boundary curve, trust boundary/u),
  ).toHaveCount(1);
});

test('a flow is drawn by dragging from one handle to another', async ({
  page,
}) => {
  await openPlaceholder(page);
  const actor = nodeNamed(page, placeholder.actor);
  const store = nodeNamed(page, placeholder.store);

  await actor.hover();
  await dragOnto(
    page,
    actor.locator('[data-handleid="right"]'),
    store.locator('[data-handleid="left"]'),
  );

  await expect(page.locator('.react-flow__edge')).toHaveCount(2);
  await expect(editAnnouncement(page)).toBeEmpty();
});

test('a flow is drawn by keyboard alone, from the selected element', async ({
  page,
}) => {
  await openPlaceholder(page);

  await selectNode(page, placeholder.actor);
  await startFlow(page);
  await flowTargets(page).getByRole('button', { name: 'Store' }).press('Enter');

  await expect(page.locator('.react-flow__edge')).toHaveCount(2);
  await expect(editAnnouncement(page)).toBeEmpty();
});

for (const [tool, named, shape, shapeCount] of previewedBoxTools) {
  test(`the ${tool} drag previews and commits its geometry, with its resize corners just outside it`, async ({
    page,
  }) => {
    await openPlaceholder(page);
    const from = await emptyCanvasPoint(page);
    const zoom = await viewportZoom(page);
    const dragged = {
      x: Math.round(aboveFloor.width * zoom),
      y: Math.round(aboveFloor.height * zoom),
    };

    await toolButton(page, tool).click();
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + dragged.x, from.y + dragged.y, { steps: 8 });

    const draft = page.getByTestId('box-draft');
    await expect(draft).toBeVisible();
    await expect(draft).toHaveAttribute('aria-hidden', 'true');
    await expect(draft.locator(shape)).toHaveCount(shapeCount);
    const drawn = await inkBoxOf(draft.locator(shape));
    expect(drawn.x).toBeCloseTo(from.x, 0);
    expect(drawn.y).toBeCloseTo(from.y, 0);
    expect(drawn.width).toBeCloseTo(dragged.x, 0);
    expect(drawn.height).toBeCloseTo(dragged.y, 0);
    await page.mouse.up();

    await expect(draft).toHaveCount(0);
    const node = nodeNamed(page, named);
    const committed = await inkBoxOf(node.locator(shape));
    const field = await node.getByRole('textbox').boundingBox();
    await expect(node.locator('.react-flow__handle').first()).toBeHidden();
    await expect(
      node.locator('.react-flow__resize-control:visible'),
    ).toHaveCount(0);
    expect(committed.x).toBeCloseTo(drawn.x);
    expect(committed.y).toBeCloseTo(drawn.y);
    expect(committed.width).toBeCloseTo(drawn.width);
    expect(committed.height).toBeCloseTo(drawn.height);
    expect(field).not.toBeNull();
    expect(field?.x ?? 0).toBeGreaterThanOrEqual(drawn.x);
    expect(field?.y ?? 0).toBeGreaterThanOrEqual(drawn.y);
    expect((field?.x ?? 0) + (field?.width ?? 0)).toBeLessThanOrEqual(
      drawn.x + drawn.width,
    );
    expect((field?.y ?? 0) + (field?.height ?? 0)).toBeLessThanOrEqual(
      drawn.y + drawn.height,
    );
    expect(
      await node.evaluate((element) => {
        const frame = getComputedStyle(element, '::after');
        return {
          boxSizing: frame.boxSizing,
          inset: [frame.top, frame.right, frame.bottom, frame.left],
        };
      }),
    ).toEqual({ boxSizing: 'border-box', inset: ['0px', '0px', '0px', '0px'] });

    await page.keyboard.press('Enter');
    await expect(node).toBeFocused();
    const controls = node.locator(
      '.react-flow__handle:visible, .react-flow__resize-control.line:visible',
    );
    for (const control of await controls.all()) {
      const bounds = await control.boundingBox();
      expect(bounds).not.toBeNull();
      expectInside(bounds ?? committed, committed);
    }
    const corners = node.locator('.react-flow__resize-control.handle:visible');
    await expect(corners).toHaveCount(4);
    const placed = await screenBoxOf(node);
    for (const corner of await corners.all()) {
      expectJustOutsideACorner(await screenBoxOf(corner), placed);
    }
    await tabTo(page, node);
    const ring = await node.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        style: style.outlineStyle,
        reach:
          Number.parseFloat(style.outlineOffset) +
          Number.parseFloat(style.outlineWidth),
      };
    });
    expect(ring.style).toBe('solid');
    expect(ring.reach).toBeLessThanOrEqual(0);
  });
}

test('a thin drag grows to the floor from the pressed corner, as its preview shows', async ({
  page,
}) => {
  await openPlaceholder(page);
  const from = await emptyCanvasPoint(page);
  const zoom = await viewportZoom(page);
  const dragged = {
    x: -Math.round(thin.width * zoom),
    y: Math.round(thin.height * zoom),
  };

  await toolButton(page, 'Actor').click();
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dragged.x, from.y + dragged.y, { steps: 8 });
  await canvasSettled(page, '[data-testid="box-draft"]');

  const draft = page.getByTestId('box-draft');
  await expect(draft).toHaveAttribute('width', String(minimumNodeExtent));
  const preview = await inkBoxOf(draft.locator(`.${canvasClassNames.actor}`));
  expect(preview.x + preview.width).toBeCloseTo(from.x, 0);
  expect(preview.y).toBeCloseTo(from.y, 0);
  expect(preview.height).toBeCloseTo(dragged.y, 0);
  await page.mouse.up();

  const node = nodeNamed(page, /^New actor, actor/u);
  const committed = await inkBoxOf(node.locator(`.${canvasClassNames.actor}`));
  expect(committed.x).toBeCloseTo(preview.x);
  expect(committed.y).toBeCloseTo(preview.y);
  expect(committed.width).toBeCloseTo(preview.width);
  expect(committed.height).toBeCloseTo(preview.height);
  expect((await boxOf(node)).width).toBe(minimumNodeExtent);
  await expect(nameField(page, 'New actor')).toBeFocused();
});

test('a short touch drag places an element at the floor in both directions', async ({
  page,
}) => {
  const session = await touchSession(page);
  await openPlaceholder(page);
  const from = await emptyCanvasPoint(page);
  const zoom = await viewportZoom(page);
  const dragged = {
    x: Math.round(short.width * zoom),
    y: Math.round(short.height * zoom),
  };

  await toolButton(page, 'Store').click();
  await touchDrag(session, from, {
    x: from.x + dragged.x,
    y: from.y + dragged.y,
  });

  const node = nodeNamed(page, /^New store, store/u);
  await expect(node).toHaveCount(1);
  expect(await boxOf(node)).toMatchObject({
    width: minimumNodeExtent,
    height: minimumNodeExtent,
  });
  await session.detach();
});

test('double clicking an element tool locks it until Escape', async ({
  page,
}) => {
  await openPlaceholder(page);
  const first = await emptyCanvasPoint(page);

  await toolButton(page, 'Actor').dblclick();
  await expect(canvasContainer(page)).toHaveAttribute(
    'data-active-tool',
    'actor',
  );
  await page.mouse.click(first.x, first.y);
  await page.keyboard.press('Enter');
  const second = await emptyCanvasPoint(page);
  await page.mouse.click(second.x, second.y);

  await expect(nodeNamed(page, /^New actor, actor/u)).toHaveCount(2);
  await expect(canvasContainer(page)).toHaveAttribute(
    'data-active-tool',
    'actor',
  );

  await page.keyboard.press(registeredChords['select-tool'][1]);
  await page.keyboard.press(registeredChords['select-tool'][1]);
  await expect(canvasContainer(page)).toHaveAttribute(
    'data-active-tool',
    'select',
  );
});

test('Escape discards a boundary curve without an undo step', async ({
  page,
}) => {
  await openPlaceholder(page);
  const actor = await nodeNamed(page, placeholder.actor).boundingBox();
  expect(actor).not.toBeNull();
  const at = {
    x: (actor?.x ?? 0) + (actor?.width ?? 0) / 2,
    y: (actor?.y ?? 0) + (actor?.height ?? 0) / 2,
  };

  await toolButton(page, 'Trust boundary curve').click();
  await page.mouse.click(at.x, at.y);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('curve-draft').locator('circle')).toHaveCount(
    1,
  );
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  await expect(page.getByTestId('curve-draft').locator('circle')).toHaveCount(
    1,
  );
  await page.keyboard.press(registeredChords['select-tool'][1]);

  await expect(
    nodeNamed(page, /^New trust boundary curve, trust boundary/u),
  ).toHaveCount(0);
  await openMenu(page);
  await expect(menuItem(page, 'Undo')).toHaveAttribute('aria-disabled', 'true');
});

test('opening another model clears a boundary curve draft', async ({
  page,
}) => {
  await openFallback(page);
  const at = await emptyCanvasPoint(page);

  await toolButton(page, 'Trust boundary curve').click();
  await page.mouse.click(at.x, at.y);
  await expect(page.getByTestId('curve-draft')).toBeVisible();

  await chooseFile(page, twoDiagramsFile);

  await expect(page.getByTestId('curve-draft')).toHaveCount(0);
});

test('a boundary curve draft stays discarded across undo and redo', async ({
  page,
}) => {
  await openPlaceholder(page);
  await placeByClick(page, 'Actor', /^New actor, actor/u);
  await expect(nameField(page, 'New actor')).toBeFocused();
  await page.keyboard.press('Enter');
  const at = await emptyCanvasPoint(page);
  await toolButton(page, 'Trust boundary curve').click();
  await page.mouse.click(at.x, at.y);
  await expect(page.getByTestId('curve-draft')).toBeVisible();

  await runFromMenu(page, 'Undo');
  await expect(page.getByTestId('curve-draft')).toHaveCount(0);
  await runFromMenu(page, 'Redo');

  await expect(page.getByTestId('curve-draft')).toHaveCount(0);
});

test('Hand pans from anywhere and Space restores the previous tool', async ({
  page,
}) => {
  await openPlaceholder(page);
  const actor = await nodeNamed(page, placeholder.actor).boundingBox();
  expect(actor).not.toBeNull();
  const at = {
    x: (actor?.x ?? 0) + (actor?.width ?? 0) / 2,
    y: (actor?.y ?? 0) + (actor?.height ?? 0) / 2,
  };
  const before = await viewportTransform(page);

  await toolButton(page, 'Hand').click();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 80, at.y + 50, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => viewportTransform(page)).not.toBe(before);

  await toolButton(page, 'Actor').click();
  await page.keyboard.press(registeredChords['hand-tool'][0]);
  await expect(canvasContainer(page)).toHaveAttribute(
    'data-active-tool',
    'hand',
  );
  await toolButton(page, 'Actor').click();
  await canvasSurface(page).focus();
  await page.keyboard.down(registeredChords['hand-tool'][1]);
  await expect(canvasContainer(page)).toHaveAttribute(
    'data-active-tool',
    'hand',
  );
  await page.keyboard.up(registeredChords['hand-tool'][1]);
  await expect(canvasContainer(page)).toHaveAttribute(
    'data-active-tool',
    'actor',
  );
});

test('the canvas owns the full viewport beneath its floating chrome', async ({
  page,
}) => {
  await openPlaceholder(page);

  const canvas = await canvasContainer(page).boundingBox();
  const viewport = page.viewportSize();
  expect(canvas).toEqual({
    x: 0,
    y: 0,
    width: viewport?.width,
    height: viewport?.height,
  });
  await cardControlsClear(page);
});

test('the delete key removes the element, the flows it held lose an end, and one undo puts all of it back', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  const shopper = nodeNamed(page, storefront.shopper);
  const returned = nodeNamed(page, /^return the rendered page, flow/u);

  await shopper.click();
  await expect(returned).toHaveAttribute('aria-label', /to Shopper/u);

  await page.keyboard.press('Delete');

  await expect(elementNodes(page)).toHaveCount(6);
  await expect(editAnnouncement(page)).toContainText('Shopper');
  await expect(returned).toHaveAttribute('aria-label', /to a free point/u);
  await expect(canvasSurface(page)).toBeFocused();

  await runFromMenu(page, 'Undo');

  await expect(elementNodes(page)).toHaveCount(7);
  await expect(returned).toHaveAttribute('aria-label', /to Shopper/u);
});

test('the delete key removes a selected flow, and undo puts it back', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  const flows = page.locator('.react-flow__edge');

  await beforeCanvas(page).focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.locator('.react-flow__edge.selected')).toHaveCount(1);

  await page.keyboard.press('Delete');

  await expect(flows).toHaveCount(6);
  await expect(editAnnouncement(page)).toContainText('browse the catalogue');
  await expect(canvasSurface(page)).toBeFocused();

  await runFromMenu(page, 'Undo');

  await expect(flows).toHaveCount(7);
});
