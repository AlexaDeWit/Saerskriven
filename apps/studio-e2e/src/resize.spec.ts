import {
  expect,
  test,
  type CDPSession,
  type Locator,
  type Page,
} from '@playwright/test';
import { canvasClassNames, minimumNodeExtent } from '@saerskriven/canvas';
import { resizeFrame, strokeWidths } from '@saerskriven/canvas/tokens';
import { saerskrivenYamlCodec } from '@saerskriven/formats';
import {
  boxAt,
  curveBoundary,
  elementIn,
  modelWith,
} from '@saerskriven/model/fixtures';
import {
  type Box,
  boxesOverlap,
  boxOf,
  canvasSettled,
  centreOf,
  dragBy,
  elementNodes,
  onScreen,
  type Point,
  pointHandles,
  pressOn,
  reachesAt,
  screenBoxOf,
  touchCancel,
  touchDown,
  touchDrag,
  touchFingers,
  touchSession,
  touchedAt,
  touchUp,
  viewportZoom,
  zoomOutTo,
} from './canvas.fixtures.js';
import {
  editAnnouncement,
  expandPane,
  nodeNamed,
  openFallback,
  openModelDocument,
  openPlaceholder,
  openText,
  placeholder,
  runFromMenu,
  savedModel,
  selectByKeyboard,
  selectNode,
  threatPanel,
  toolButton,
  undoOffered,
} from './studio.fixtures.js';

const pointerTolerance = 1;

const kiosk = {
  name: 'Kiosk',
  drawn: /^Kiosk, actor/u,
  size: { width: 112.5, height: 80 },
} as const;

const kioskModel = modelWith({
  elements: [boxAt('el-kiosk', 0, 0, 'actor', kiosk.size, kiosk.name)],
});

const perimeter = {
  name: 'Perimeter',
  drawn: /^Perimeter, trust boundary/u,
  points: [
    { x: 0, y: 0 },
    { x: 60, y: 40 },
    { x: 120, y: 0 },
  ],
} as const;

const perimeterModel = modelWith({
  elements: [curveBoundary('el-perimeter', perimeter.points, perimeter.name)],
});

const sideCases = [
  ['top', { x: 0, y: -40 }, 'height'],
  ['right', { x: 40, y: 0 }, 'width'],
  ['bottom', { x: 0, y: 40 }, 'height'],
  ['left', { x: -40, y: 0 }, 'width'],
] as const;

const pastMinimumInsideViewport = 300;

const shrinkingCases = [
  ['top', { x: 0, y: pastMinimumInsideViewport }, 'height'],
  ['right', { x: -pastMinimumInsideViewport, y: 0 }, 'width'],
  ['bottom', { x: 0, y: -pastMinimumInsideViewport }, 'height'],
  ['left', { x: pastMinimumInsideViewport, y: 0 }, 'width'],
] as const;

const floorSize = { width: minimumNodeExtent, height: minimumNodeExtent };

const floorSpan = minimumNodeExtent - strokeWidths.outline * 2;

const boxesAtTheFloor = [
  ['an actor', boxAt('el-floor', 0, 0, 'actor', floorSize, 'Floor')],
  ['a process', boxAt('el-floor', 0, 0, 'process', floorSize, 'Floor')],
  ['a store', boxAt('el-floor', 0, 0, 'store', floorSize, 'Floor')],
  [
    'a note',
    { ...boxAt('el-floor', 0, 0, 'text', floorSize, 'Floor'), text: 'Floor' },
  ],
  [
    'a boundary box',
    {
      ...curveBoundary('el-floor', [], 'Floor'),
      shape: { kind: 'box', position: { x: 0, y: 0 }, size: floorSize },
    },
  ],
] as const;

const archAtTheFloor = curveBoundary(
  'el-floor',
  [
    { x: 0, y: floorSpan },
    { x: floorSpan / 2, y: 0 },
    { x: floorSpan, y: floorSpan },
  ],
  'Floor',
);

const chip = {
  drawn: /^Chip, actor/u,
  size: { width: 20, height: 20 },
} as const;

const chipModel = modelWith({
  elements: [boxAt('el-chip', 0, 0, 'actor', chip.size, 'Chip')],
});

const openAloneAtFullZoom = async (
  page: Page,
  element: unknown,
): Promise<Locator> => {
  await openModelDocument(page, modelWith({ elements: [element] }));
  await page.getByRole('button', { name: 'Reset zoom to 100%' }).click();
  await canvasSettled(page);
  return elementNodes(page);
};

const selectAloneAtFullZoom = async (
  page: Page,
  element: unknown,
): Promise<Locator> => {
  const node = await openAloneAtFullZoom(page, element);
  await node.focus();
  await page.keyboard.press('Enter');
  await expect(node).toHaveClass(/selected/u);
  await expandPane(page);
  await threatPanel(page)
    .getByRole('button', { name: 'Close threats', exact: true })
    .click();
  await expect(threatPanel(page)).toHaveCount(0);
  await canvasSettled(page);
  expect(await viewportZoom(page)).toBe(1);
  await expect(node).toHaveClass(/selected/u);
  return node;
};

const pressInputs = ['mouse', 'touch'] as const;

const sides = ['top', 'right', 'bottom', 'left'] as const;

const stripTolerance = 1;

const aboutHalf = 0.5;

const expectStripOutside = (
  side: (typeof sides)[number],
  strip: Box,
  frame: Box,
): void => {
  const [from, length, thickness] =
    side === 'top' || side === 'bottom'
      ? [strip.x - frame.x, strip.width - frame.width, strip.height]
      : [strip.y - frame.y, strip.height - frame.height, strip.width];
  const inside =
    side === 'top'
      ? strip.y + strip.height - frame.y
      : side === 'bottom'
        ? frame.y + frame.height - strip.y
        : side === 'left'
          ? strip.x + strip.width - frame.x
          : frame.x + frame.width - strip.x;
  const corner = side === 'left' || side === 'right' ? resizeFrame.overLine : 0;
  expect(Math.abs(from - corner)).toBeLessThanOrEqual(stripTolerance);
  expect(Math.abs(length + corner * 2)).toBeLessThanOrEqual(stripTolerance);
  expect(thickness).toBeGreaterThanOrEqual(resizeFrame.fine);
  expect(inside).toBeLessThanOrEqual(resizeFrame.overLine + stripTolerance);
};

const pressedStillAt = async (
  page: Page,
  control: Locator,
  at: Point,
  session: CDPSession | undefined,
): Promise<void> => {
  if (session === undefined) {
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.up();
  } else {
    await touchDrag(session, at, at);
  }
  await expect(control).toBeFocused();
};

const sideControl = (node: Locator, side: string, of = 'Actor'): Locator =>
  node.getByRole('button', {
    name: `Resize ${of} from ${side}`,
    exact: true,
  });

const glyphWidthOf = async (node: Locator): Promise<number> =>
  Number(await node.locator('svg').first().getAttribute('width'));

const touchDragged = 60;

const selectKioskForTouch = async (
  page: Page,
): Promise<{
  readonly session: CDPSession;
  readonly node: Locator;
  readonly before: Box;
}> => {
  const session = await touchSession(page);
  await openModelDocument(page, kioskModel);
  const node = await selectNode(page, kiosk.drawn);
  return { session, node, before: await boxOf(node) };
};

const expectFixedOpposite = (side: string, before: Box, after: Box): void => {
  if (side === 'top') {
    expect(after.y + after.height).toBeCloseTo(before.y + before.height);
  } else if (side === 'right') {
    expect(after.x).toBeCloseTo(before.x);
  } else if (side === 'bottom') {
    expect(after.y).toBeCloseTo(before.y);
  } else {
    expect(after.x + after.width).toBeCloseTo(before.x + before.width);
  }
};

const expectOtherAxisFixed = (side: string, before: Box, after: Box): void => {
  if (side === 'top' || side === 'bottom') {
    expect(after.x).toBeCloseTo(before.x);
    expect(after.width).toBeCloseTo(before.width);
  } else {
    expect(after.y).toBeCloseTo(before.y);
    expect(after.height).toBeCloseTo(before.height);
  }
};

test('each side control changes only its axis and fixes the opposite side', async ({
  page,
}) => {
  await openPlaceholder(page);
  const node = await selectNode(page, placeholder.actor);
  const before = await boxOf(node);

  for (const [side, offset, changed] of sideCases) {
    await test.step(side, async () => {
      const control = sideControl(node, side);
      await expect(control).toBeVisible();

      await dragBy(page, control, offset);
      await expect
        .poll(async () => (await boxOf(node))[changed])
        .not.toBe(before[changed]);
      const after = await boxOf(node);

      expectFixedOpposite(side, before, after);
      expectOtherAxisFixed(side, before, after);

      await runFromMenu(page, 'Undo');
      await expect.poll(() => boxOf(node)).toEqual(before);
    });
  }
});

test('the glyph follows the selection bounds during a resize drag', async ({
  page,
}) => {
  await openPlaceholder(page);
  const node = await selectNode(page, placeholder.actor);
  const before = await glyphWidthOf(node);
  const from = await pressOn(page, sideControl(node, 'right'));

  await page.mouse.move(from.x + 40, from.y, { steps: 8 });
  await expect.poll(() => glyphWidthOf(node)).not.toBe(before);
  expect(await glyphWidthOf(node)).toBeCloseTo((await boxOf(node)).width);

  await page.mouse.up();
});

test('each side control stops at the minimum size', async ({ page }) => {
  await openModelDocument(page, kioskModel);
  const node = await selectNode(page, kiosk.drawn);
  const before = await boxOf(node);

  for (const [side, offset, changed] of shrinkingCases) {
    await test.step(side, async () => {
      const control = sideControl(node, side, kiosk.name);
      await expect(control).toBeVisible();

      await dragBy(page, control, offset);
      await expect
        .poll(async () => (await boxOf(node))[changed])
        .toBe(minimumNodeExtent);

      expectFixedOpposite(side, before, await boxOf(node));

      await runFromMenu(page, 'Undo');
      await expect.poll(() => boxOf(node)).toEqual(before);
    });
  }
});

test('a no-op resize at the minimum leaves later geometry settled', async ({
  page,
}) => {
  await openPlaceholder(page);
  const node = await selectNode(page, placeholder.actor);
  const right = sideControl(node, 'right');

  await dragBy(page, right, { x: -400, y: 0 });
  await expect
    .poll(async () => (await boxOf(node)).width)
    .toBe(minimumNodeExtent);
  await pressOn(page, right);
  await page.mouse.up();

  await runFromMenu(page, 'Undo');
  await expect
    .poll(async () => (await boxOf(node)).width)
    .toBeGreaterThan(minimumNodeExtent);
  expect(await glyphWidthOf(node)).toBe((await boxOf(node)).width);
});

for (const [kind, element] of [
  ...boxesAtTheFloor,
  ['a curve boundary', archAtTheFloor],
] as const) {
  for (const input of pressInputs) {
    test(
      `at the floor each corner handle of ${kind} takes a ${input} press at its centre`,
      { tag: '@phone' },
      async ({ page }) => {
        const session =
          input === 'touch' ? await touchSession(page) : undefined;
        const node = await selectAloneAtFullZoom(page, element);
        expect(await boxOf(node)).toMatchObject(floorSize);
        const corners = node.locator(
          '.react-flow__resize-control.handle > button',
        );
        await expect(corners).toHaveCount(4);

        for (const corner of await corners.all()) {
          await pressedStillAt(page, corner, await centreOf(corner), session);
        }

        expect(await boxOf(node)).toMatchObject(floorSize);
        await session?.detach();
      },
    );
  }
}

for (const [kind, element] of boxesAtTheFloor) {
  test(
    `at the floor each side control of ${kind} is a strip along the whole side, outside the element, and takes a mouse press at its centre`,
    { tag: '@phone' },
    async ({ page }) => {
      const node = await selectAloneAtFullZoom(page, element);
      expect(await boxOf(node)).toMatchObject(floorSize);
      const frame = await screenBoxOf(node);
      await expect(
        node.locator('.react-flow__resize-control.line > button'),
      ).toHaveCount(4);

      for (const side of sides) {
        const strip = sideControl(node, side, 'Floor');
        expectStripOutside(side, await screenBoxOf(strip), frame);
        await pressedStillAt(page, strip, await centreOf(strip), undefined);
      }

      expect(await boxOf(node)).toMatchObject(floorSize);
    },
  );
}

for (const [kind, element] of [
  boxesAtTheFloor[0],
  boxesAtTheFloor[3],
  ['a curve boundary', archAtTheFloor],
] as const) {
  for (const zoom of [1, aboutHalf]) {
    test(
      `by touch at the floor${zoom < 1 ? ' and zoomed out to about half' : ''}, every resize control of ${kind} takes the press at its centre`,
      { tag: '@phone' },
      async ({ page }) => {
        const session = await touchSession(page);
        const node = await selectAloneAtFullZoom(page, element);
        if (zoom < 1) {
          await zoomOutTo(page, zoom);
        }
        const controls = node.locator('.react-flow__resize-control > button');
        await expect(controls).toHaveCount(8);

        for (const control of await controls.all()) {
          expect(await touchedAt(page, session, await centreOf(control))).toBe(
            await control.getAttribute('aria-label'),
          );
        }

        expect(await boxOf(node)).toMatchObject(floorSize);
        await session.detach();
      },
    );
  }
}

const frameDepth = async (page: Page): Promise<number> =>
  page.evaluate(() =>
    Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue(
        '--saer-resize-frame',
      ),
    ),
  );

const contains = (box: Box, at: Point): boolean =>
  at.x > box.x &&
  at.x < box.x + box.width &&
  at.y > box.y &&
  at.y < box.y + box.height;

const selectedCurveName = async (
  page: Page,
  element: unknown,
  name: string,
): Promise<{ readonly node: Locator; readonly label: Locator }> => {
  const node = await openAloneAtFullZoom(page, element);
  const label = node.locator(`.${canvasClassNames.label}`);
  await expect(label).toHaveText(name);
  const before = await screenBoxOf(label);

  await node.focus();
  await page.keyboard.press('Enter');
  await expect(node).toHaveClass(/selected/u);
  await canvasSettled(page);
  expect(await screenBoxOf(label)).toEqual(before);
  return { node, label };
};

for (const [size, element, name] of [
  [
    'a curve boundary',
    curveBoundary('el-perimeter', perimeter.points, perimeter.name),
    perimeter.name,
  ],
  ['a curve boundary at the floor', archAtTheFloor, 'Floor'],
] as const) {
  test(
    `the name of ${size} keeps its place when the curve is selected, clear of every resize control but a top strip kept as deep as the frame, and takes a touch at its centre`,
    { tag: '@phone' },
    async ({ page }) => {
      const session = await touchSession(page);
      const { node, label } = await selectedCurveName(page, element, name);
      const drawn = await screenBoxOf(label);
      const middle = await centreOf(label);
      const depth = await frameDepth(page);
      const top = `Resize ${name} from top`;
      const controls = node.locator('.react-flow__resize-control > button');
      await expect(controls).toHaveCount(8);
      for (const control of await controls.all()) {
        const box = await screenBoxOf(control);
        if (boxesOverlap(box, drawn)) {
          expect(await control.getAttribute('aria-label')).toBe(top);
          expect(box.width).toBeCloseTo(depth, 0);
        }
        expect(contains(box, middle)).toBe(false);
      }

      expect(await touchedAt(page, session, middle)).toBe('name');
      await expect(node).toHaveClass(/selected/u);
      await session.detach();
    },
  );
}

const longName = 'Internal network zone';

const longNamedArchAtTheFloor = curveBoundary(
  'el-floor',
  archAtTheFloor.shape.waypoints,
  longName,
);

test(
  'by touch, the top side of a curve at the floor whose name is wider than its frame takes the press at its centre, and so does the name',
  { tag: '@phone' },
  async ({ page }) => {
    const session = await touchSession(page);
    const { node, label } = await selectedCurveName(
      page,
      longNamedArchAtTheFloor,
      longName,
    );
    const frame = await screenBoxOf(node);
    const drawn = await screenBoxOf(label);
    expect(drawn.x).toBeLessThan(frame.x);
    expect(drawn.x + drawn.width).toBeGreaterThan(frame.x + frame.width);
    const top = sideControl(node, 'top', longName);
    const strip = await screenBoxOf(top);
    expect(boxesOverlap(strip, drawn)).toBe(true);
    expect(strip.width).toBeGreaterThanOrEqual(
      (await frameDepth(page)) - stripTolerance,
    );

    expect(await touchedAt(page, session, await centreOf(top))).toBe(
      `Resize ${longName} from top`,
    );
    expect(await touchedAt(page, session, await centreOf(label))).toBe('name');
    await expect(node).toHaveClass(/selected/u);
    expect(await boxOf(node)).toMatchObject(floorSize);
    await session.detach();
  },
);

const disjointTolerance = 0.05;

const sharesArea = (one: Box, other: Box): boolean =>
  Math.min(one.x + one.width, other.x + other.width) -
    Math.max(one.x, other.x) >
    disjointTolerance &&
  Math.min(one.y + one.height, other.y + other.height) -
    Math.max(one.y, other.y) >
    disjointTolerance;

for (const [kind, element] of [
  ['an actor at the floor', boxesAtTheFloor[0][1]],
  [
    'an actor at its default size',
    boxAt('el-kiosk', 0, 0, 'actor', kiosk.size, kiosk.name),
  ],
  ['a curve boundary at the floor', archAtTheFloor],
  [
    'a curve boundary at its drawn size',
    curveBoundary('el-perimeter', perimeter.points, perimeter.name),
  ],
] as const) {
  test(
    `no two of the eight resize targets of ${kind} share any area`,
    { tag: '@phone' },
    async ({ page }) => {
      const node = await selectAloneAtFullZoom(page, element);
      const controls = node.locator('.react-flow__resize-control > button');
      await expect(controls).toHaveCount(8);
      const boxes = await Promise.all(
        (await controls.all()).map(async (control) => ({
          name: await control.getAttribute('aria-label'),
          box: await screenBoxOf(control),
        })),
      );

      const shared = boxes.flatMap((one, index) =>
        boxes
          .slice(index + 1)
          .filter((other) => sharesArea(one.box, other.box))
          .map((other) => `${String(one.name)} and ${String(other.name)}`),
      );
      expect(shared).toEqual([]);
    },
  );
}

test('a point handle takes the press where it lies over a side control of a curve boundary', async ({
  page,
}) => {
  const curve = await selectAloneAtFullZoom(page, archAtTheFloor);
  const point = pointHandles(page).first();
  const [handle, side] = await Promise.all([
    screenBoxOf(point),
    screenBoxOf(sideControl(curve, 'bottom', 'Floor')),
  ]);
  expect(boxesOverlap(handle, side)).toBe(true);

  expect(
    await reachesAt(point, {
      x:
        (Math.max(handle.x, side.x) +
          Math.min(handle.x + handle.width, side.x + side.width)) /
        2,
      y:
        (Math.max(handle.y, side.y) +
          Math.min(handle.y + handle.height, side.y + side.height)) /
        2,
    }),
  ).toBe(true);
});

test('a curve boundary stops at the floor by pointer and by arrow key', async ({
  page,
}) => {
  await openModelDocument(page, perimeterModel);
  const curve = await selectByKeyboard(page, perimeter.drawn);
  const right = sideControl(curve, 'right', perimeter.name);
  await onScreen(right);
  const widthOf = async (): Promise<number> => (await boxOf(curve)).width;

  await dragBy(page, right, { x: -pastMinimumInsideViewport, y: 0 });
  await expect.poll(widthOf).toBe(minimumNodeExtent);

  await right.focus();
  await right.press('ArrowLeft');
  await right.press('ArrowRight');
  await expect.poll(widthOf).toBe(minimumNodeExtent + 5);
  await right.press('Shift+ArrowLeft');
  await expect.poll(widthOf).toBe(minimumNodeExtent);
});

test('an element under the floor in a file keeps its size through a save and an edit, and the controls only grow it', async ({
  page,
}) => {
  await openFallback(page);
  await openText(
    page,
    'chip.yaml',
    saerskrivenYamlCodec.write(chipModel).output,
  );
  await expect(nodeNamed(page, chip.drawn)).toBeVisible();
  await page.getByRole('button', { name: 'Reset zoom to 100%' }).click();
  const node = await selectByKeyboard(page, chip.drawn);
  const read = await boxOf(node);
  expect(read).toMatchObject(chip.size);
  const right = sideControl(node, 'right', 'Chip');
  const corner = sideControl(node, 'bottom right corner', 'Chip');

  await right.focus();
  await expect(editAnnouncement(page)).toBeEmpty();
  await right.press('ArrowLeft');
  await expect(editAnnouncement(page)).not.toBeEmpty();
  await dragBy(page, corner.locator('..'), { x: -15, y: -15 });
  await expect(corner).toBeFocused();
  expect(await boxOf(node)).toEqual(read);
  expect(await undoOffered(page)).toBe(false);

  await node.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await boxOf(node)).x).toBe(read.x + 5);
  expect(elementIn(await savedModel(page), 'el-chip')).toMatchObject({
    position: { x: read.x + 5, y: read.y },
    size: chip.size,
  });

  await right.focus();
  await right.press('ArrowRight');
  await expect
    .poll(async () => (await boxOf(node)).width)
    .toBe(chip.size.width + 5);
});

test('a press on a control without movement records no edit at a fractional size', async ({
  page,
}) => {
  await openModelDocument(page, kioskModel);
  const node = await selectNode(page, kiosk.drawn);
  const before = await boxOf(node);
  expect(before.width).toBe(kiosk.size.width);
  const right = sideControl(node, 'right', kiosk.name);

  await pressOn(page, right);
  await page.mouse.up();

  await expect(right).toBeFocused();
  expect(await undoOffered(page)).toBe(false);
  expect(await boxOf(node)).toEqual(before);
});

test('a touch drag on a control resizes for the whole drag, as one undo step', async ({
  page,
}) => {
  const { session, node, before } = await selectKioskForTouch(page);
  const from = await centreOf(sideControl(node, 'right', kiosk.name));
  const grown = touchDragged / (await viewportZoom(page));

  await touchDrag(session, from, { x: from.x + touchDragged, y: from.y });

  await expect
    .poll(async () =>
      Math.abs((await boxOf(node)).width - before.width - grown),
    )
    .toBeLessThanOrEqual(pointerTolerance);

  await runFromMenu(page, 'Undo');

  await expect.poll(() => boxOf(node)).toEqual(before);
  expect(await undoOffered(page)).toBe(false);
  expect(await glyphWidthOf(node)).toBe(before.width);
  await session.detach();
});

test('a touch resize cut short by a deselect is put back, and a still press after it records no edit', async ({
  page,
}) => {
  const { session, node, before } = await selectKioskForTouch(page);
  const right = sideControl(node, 'right', kiosk.name);
  const from = await centreOf(right);

  await touchDown(session, from, { x: from.x + touchDragged, y: from.y });
  await expect
    .poll(async () => (await boxOf(node)).width)
    .not.toBe(before.width);
  await page.keyboard.press('Escape');
  await expect(node).not.toHaveClass(/selected/u);
  await touchUp(session);

  await expect.poll(() => boxOf(node)).toEqual(before);
  await expect.poll(() => glyphWidthOf(node)).toBe(before.width);
  expect(await undoOffered(page)).toBe(false);

  await selectNode(page, kiosk.drawn);
  await pressOn(page, right);
  await page.mouse.up();

  await expect(right).toBeFocused();
  expect(await undoOffered(page)).toBe(false);
  expect(await boxOf(node)).toEqual(before);
  await session.detach();
});

test('a cancelled touch resize is put back, and a still touch after it records no edit', async ({
  page,
}) => {
  const { session, node, before } = await selectKioskForTouch(page);
  const right = sideControl(node, 'right', kiosk.name);
  const from = await centreOf(right);

  await touchDown(session, from, { x: from.x + touchDragged, y: from.y });
  await expect
    .poll(async () => (await boxOf(node)).width)
    .not.toBe(before.width);
  await touchCancel(session);

  await expect.poll(() => boxOf(node)).toEqual(before);
  await expect.poll(() => glyphWidthOf(node)).toBe(before.width);
  expect(await undoOffered(page)).toBe(false);

  await touchDrag(session, from, from);

  await expect(right).toBeFocused();
  expect(await undoOffered(page)).toBe(false);
  expect(await boxOf(node)).toEqual(before);
  await session.detach();
});

test('a second finger on another control resizes nothing while the first holds the element', async ({
  page,
}) => {
  const { session, node, before } = await selectKioskForTouch(page);
  const from = await centreOf(sideControl(node, 'right', kiosk.name));
  const held = { x: from.x + touchDragged, y: from.y };
  const bottom = sideControl(node, 'bottom', kiosk.name);
  const grown = touchDragged / (await viewportZoom(page));

  await touchDown(session, from, held);
  await onScreen(bottom);
  const other = await centreOf(bottom);
  const moved = { x: other.x, y: other.y + touchDragged };
  await touchFingers(session, 'touchStart', [
    [1, held],
    [2, other],
  ]);
  await touchFingers(session, 'touchEnd', [[1, held]]);
  await touchFingers(session, 'touchMove', [[2, moved]]);
  await touchUp(session);

  await expect
    .poll(async () =>
      Math.abs((await boxOf(node)).width - before.width - grown),
    )
    .toBeLessThanOrEqual(pointerTolerance);
  expect((await boxOf(node)).height).toBe(before.height);
  await runFromMenu(page, 'Undo');
  await expect.poll(() => boxOf(node)).toEqual(before);
  expect(await undoOffered(page)).toBe(false);
  await session.detach();
});

test('a second finger on the drawn border of a corner handle, inside its target, leaves the resize under the first as it is', async ({
  page,
}) => {
  const session = await touchSession(page);
  await openModelDocument(page, perimeterModel);
  const curve = await selectByKeyboard(page, perimeter.drawn);
  await expect(pointHandles(page)).toHaveCount(perimeter.points.length);
  const right = sideControl(curve, 'right', perimeter.name);
  await onScreen(right);
  const from = await centreOf(right);
  const held = { x: from.x + touchDragged, y: from.y };

  await touchDown(session, from, held);
  await expect(pointHandles(page)).toHaveCount(0);
  const button = sideControl(curve, 'bottom left corner', perimeter.name);
  const corner = button.locator('..');
  const drawn = await screenBoxOf(corner);
  const border = {
    x: Math.round(drawn.x + (await viewportZoom(page)) / 2),
    y: Math.round(drawn.y + drawn.height / 2),
  };
  expect(await reachesAt(button, border)).toBe(true);
  await touchFingers(session, 'touchStart', [
    [1, held],
    [2, border],
  ]);
  await touchFingers(session, 'touchEnd', [[2, border]]);

  await expect(pointHandles(page)).toHaveCount(0);
  await touchUp(session);
  await expect(pointHandles(page)).toHaveCount(perimeter.points.length);
  await runFromMenu(page, 'Undo');
  expect(await undoOffered(page)).toBe(false);
  await session.detach();
});

test('a still touch on a corner after a touch resize from the bottom records no edit', async ({
  page,
}) => {
  const { session, node, before } = await selectKioskForTouch(page);
  const from = await centreOf(sideControl(node, 'bottom', kiosk.name));
  const grown = touchDragged / (await viewportZoom(page));

  await touchDrag(session, from, { x: from.x, y: from.y + touchDragged });
  await expect
    .poll(async () =>
      Math.abs((await boxOf(node)).height - before.height - grown),
    )
    .toBeLessThanOrEqual(pointerTolerance);
  const resized = await boxOf(node);
  expect(resized.width).toBe(before.width);

  const corner = sideControl(node, 'bottom right corner', kiosk.name);
  const at = await centreOf(corner);
  await touchDrag(session, at, at);

  await expect(corner).toBeFocused();
  expect(await boxOf(node)).toEqual(resized);
  await runFromMenu(page, 'Undo');
  await expect.poll(() => boxOf(node)).toEqual(before);
  expect(await undoOffered(page)).toBe(false);
  await session.detach();
});

test('a corner resizes both axes in one undo step', async ({ page }) => {
  await openPlaceholder(page);
  const node = await selectNode(page, placeholder.actor);
  const before = await boxOf(node);
  const corner = node
    .getByRole('button', {
      name: 'Resize Actor from top left corner',
      exact: true,
    })
    .locator('..');

  await dragBy(page, corner, { x: -40, y: -40 });
  await expect.poll(async () => (await boxOf(node)).x).not.toBe(before.x);
  const resized = await boxOf(node);
  expect(resized.width).not.toBe(before.width);
  expect(resized.height).not.toBe(before.height);

  await runFromMenu(page, 'Undo');

  await expect.poll(() => boxOf(node)).toEqual(before);
});

test('pan and zoom preserve the model-space resize result', async ({
  page,
}) => {
  await openPlaceholder(page);
  let node = await selectNode(page, placeholder.actor);
  const original = await boxOf(node);
  const modelOffset = 20;
  await dragBy(page, sideControl(node, 'right'), {
    x: modelOffset * (await viewportZoom(page)),
    y: 0,
  });
  await expect
    .poll(async () => (await boxOf(node)).width)
    .not.toBe(original.width);
  const plainDelta = (await boxOf(node)).width - original.width;
  await runFromMenu(page, 'Undo');

  await page.getByRole('button', { name: 'Zoom out' }).click();
  await toolButton(page, 'Hand').click();
  await dragBy(page, page.locator('.react-flow__pane'), { x: 80, y: 40 });
  await toolButton(page, 'Select').click();

  node = await selectNode(page, placeholder.actor);
  const before = await boxOf(node);
  const offset: Point = { x: modelOffset * (await viewportZoom(page)), y: 0 };

  await dragBy(page, sideControl(node, 'right'), offset);
  await expect
    .poll(async () => (await boxOf(node)).width)
    .not.toBe(before.width);
  const after = await boxOf(node);
  expect(Math.abs(after.width - before.width - plainDelta)).toBeLessThanOrEqual(
    pointerTolerance,
  );
  expect(after.x).toBeCloseTo(before.x);
  expect(after.y).toBeCloseTo(before.y);
});

test('arrow keys resize from a focused side control', async ({ page }) => {
  await openPlaceholder(page);
  const node = await selectNode(page, placeholder.actor);
  const before = await boxOf(node);
  const top = node.getByRole('button', {
    name: 'Resize Actor from top',
    exact: true,
  });

  await top.focus();
  await top.press('ArrowUp');

  await expect.poll(async () => (await boxOf(node)).y).toBe(before.y - 5);
  const after = await boxOf(node);
  expect(after.height).toBe(before.height + 5);
  expect(after.y + after.height).toBe(before.y + before.height);
});
