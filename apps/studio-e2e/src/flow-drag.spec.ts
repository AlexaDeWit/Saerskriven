import { expect, test, type Locator } from '@playwright/test';
import { canvasClassNames } from '@saerskriven/canvas';
import { commandChord } from './chords.fixtures.js';
import { nextFrame } from './frame-time.fixtures.js';
import {
  screenBoxOf,
  boxOf,
  canvasSettled,
  drawnBy,
  endsOnOutline,
  flowBlockOf,
  geometryBoxOf,
  lineOf,
  placeOf,
  pressOn,
  type Box,
  type Point,
} from './canvas.fixtures.js';
import { nodeNamed, openTwoDiagrams, storefront } from './studio.fixtures.js';

const outward = /^read the product listings, flow/u;
const inward = /^confirm the authorisation, flow/u;
const elsewhere = /^card network callback, flow/u;
const badged = /^browse the catalogue and fill a basket, flow/u;
const pause = 300;

const besideOf = async (part: Locator, anchor: Locator): Promise<Point> => {
  const node = await anchor.elementHandle();
  const at = await part.evaluate((drawn, from) => {
    if (!(from instanceof HTMLElement)) {
      return undefined;
    }
    const box = drawn.getBoundingClientRect();
    const origin = from.getBoundingClientRect();
    const zoom = origin.width / from.offsetWidth;
    return {
      x: Math.round((box.x - origin.x) / zoom),
      y: Math.round((box.y - origin.y) / zoom),
    };
  }, node);
  expect(at, 'the two are drawn and the canvas is scaled').toBeDefined();
  const read = at ?? { x: Number.NaN, y: Number.NaN };
  expect(Number.isFinite(read.x) && Number.isFinite(read.y)).toBe(true);
  return read;
};

const expectHeld = (now: Box | null, inFlight: Box | null): void => {
  expect(now).not.toBeNull();
  for (const side of ['x', 'y', 'width', 'height'] as const) {
    expect(now?.[side]).toBeCloseTo(inFlight?.[side] ?? Number.NaN, 2);
  }
};

test('a flow follows the element it attaches to through a drag, at either end', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  const dragged = nodeNamed(page, storefront.webShop);
  const attached = [lineOf(page, outward), lineOf(page, inward)];
  const detached = lineOf(page, elsewhere);
  const badgedFlow = nodeNamed(page, badged);
  const badgedBlock = await flowBlockOf(badgedFlow);
  const badgedLabel = badgedBlock.locator(`.${canvasClassNames.flowLabel}`);
  const badgedBadge = badgedBlock.locator(`.${canvasClassNames.badge}`);
  const outwardLabel = (await flowBlockOf(nodeNamed(page, outward))).locator(
    `.${canvasClassNames.flowLabel}`,
  );
  const settled = await Promise.all(attached.map(drawnBy));
  const untouched = await drawnBy(detached);
  const labelSettled = await screenBoxOf(badgedLabel);
  const badgeSettled = await badgedBadge.boundingBox();
  const outwardLabelSettled = await screenBoxOf(outwardLabel);
  const placed = await placeOf(dragged);

  const at = await pressOn(page, dragged);
  await page.mouse.move(at.x + 70, at.y + 55, { steps: 8 });
  await expect.poll(() => placeOf(dragged)).not.toBe(placed);

  const live = await boxOf(dragged);
  const inFlight = await Promise.all(attached.map(drawnBy));
  const labelInFlight = await screenBoxOf(badgedLabel);
  const badgeInFlight = await badgedBadge.boundingBox();
  const outwardLabelInFlight = await screenBoxOf(outwardLabel);
  for (const [index, drawn] of inFlight.entries()) {
    expect(drawn, 'the flow was redrawn during the drag').not.toBe(
      settled[index],
    );
    expect(
      endsOnOutline(drawn, live, 'ellipse'),
      `${drawn} ends on the outline of ${JSON.stringify(live)}`,
    ).toHaveLength(1);
  }
  expect(
    await drawnBy(detached),
    'a flow attached to neither end stayed where it was',
  ).toBe(untouched);
  expect(labelInFlight).not.toEqual(labelSettled);
  expect(badgeInFlight).not.toEqual(badgeSettled);
  expect(outwardLabelInFlight).not.toEqual(outwardLabelSettled);

  await page.mouse.up();

  for (const [index, line] of attached.entries()) {
    await expect(line).toHaveAttribute('d', inFlight[index]);
  }
  expectHeld(await screenBoxOf(badgedLabel), labelInFlight);
  expectHeld(await badgedBadge.boundingBox(), badgeInFlight);
  expectHeld(await screenBoxOf(outwardLabel), outwardLabelInFlight);
});

test('a group drag carries an attached flow, its label and its badge before pointer-up', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  const source = nodeNamed(page, storefront.webShop);
  const target = nodeNamed(page, storefront.catalogue);
  const flow = nodeNamed(page, outward);
  const line = lineOf(page, outward);
  const label = (await flowBlockOf(flow)).locator(
    `.${canvasClassNames.flowLabel}`,
  );
  const badge = (await flowBlockOf(nodeNamed(page, elsewhere))).locator(
    `.${canvasClassNames.badge}`,
  );

  await page.keyboard.press(await commandChord(page, 'ControlOrMeta+a'));

  const sourceBefore = await boxOf(source);
  const targetBefore = await boxOf(target);
  const sourceScreenBefore = await source.boundingBox();
  const lineBefore = await geometryBoxOf(line);
  const labelBefore = await geometryBoxOf(label);
  const badgeBefore = await geometryBoxOf(badge);
  expect(sourceScreenBefore).not.toBeNull();

  const at = await pressOn(page, source);
  await page.mouse.move(at.x + 70, at.y + 55, { steps: 8 });
  await expect
    .poll(async () => (await boxOf(source)).x)
    .not.toBe(sourceBefore.x);
  await expect
    .poll(async () => {
      const place = await placeOf(source);
      await nextFrame(page);
      await nextFrame(page);
      return place === (await placeOf(source));
    }, 'the dragged group at rest under the pointer')
    .toBe(true);

  const sourceLive = await boxOf(source);
  const targetLive = await boxOf(target);
  const sourceScreenLive = await source.boundingBox();
  const offset = {
    x: sourceLive.x - sourceBefore.x,
    y: sourceLive.y - sourceBefore.y,
  };
  expect(targetLive.x - targetBefore.x).toBeCloseTo(offset.x);
  expect(targetLive.y - targetBefore.y).toBeCloseTo(offset.y);
  expect(
    endsOnOutline(await drawnBy(line), sourceLive, 'ellipse'),
  ).toHaveLength(1);
  expect(endsOnOutline(await drawnBy(line), targetLive, 'box')).toHaveLength(1);

  expect(sourceScreenLive).not.toBeNull();
  const screenOffset = {
    x: (sourceScreenLive?.x ?? 0) - (sourceScreenBefore?.x ?? 0),
    y: (sourceScreenLive?.y ?? 0) - (sourceScreenBefore?.y ?? 0),
  };
  for (const [part, before, current] of [
    ['line', lineBefore, line],
    ['label', labelBefore, label],
    ['badge', badgeBefore, badge],
  ] as const) {
    for (const axis of ['x', 'y'] as const) {
      await expect
        .poll(
          async () => (await geometryBoxOf(current))[axis] - before[axis],
          `${part} ${axis} translation`,
        )
        .toBeCloseTo(screenOffset[axis]);
    }
  }
  const lineLive = await line.boundingBox();
  const labelLive = await screenBoxOf(label);
  const badgeLive = await badge.boundingBox();

  await page.mouse.up();
  expect(await line.boundingBox()).toEqual(lineLive);
  expect(await screenBoxOf(label)).toEqual(labelLive);
  expect(await badge.boundingBox()).toEqual(badgeLive);
});

test('a quick release keeps the last live label placement', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  const dragged = nodeNamed(page, storefront.webShop);
  const label = (await flowBlockOf(nodeNamed(page, outward))).locator(
    `.${canvasClassNames.flowLabel}`,
  );

  const at = await pressOn(page, dragged);
  await page.mouse.move(at.x + 70, at.y + 55, { steps: 8 });
  const live = await screenBoxOf(label);
  expect(live).not.toBeNull();
  await page.mouse.up();

  expect(await screenBoxOf(label)).toEqual(live);
});

test('a one-endpoint move settles its attached label before release', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  const store = nodeNamed(page, storefront.catalogue);
  const label = (await flowBlockOf(nodeNamed(page, outward))).locator(
    `.${canvasClassNames.flowLabel}`,
  );

  const at = await pressOn(page, store);
  await page.mouse.move(at.x + 20, at.y);
  const live = await screenBoxOf(label);
  expect(live).not.toBeNull();
  await page.mouse.up();

  expect(await screenBoxOf(label)).toEqual(live);
});

test('a quick release keeps the live placement of a label beside an opposite flow', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  const dragged = nodeNamed(page, storefront.webShop);
  const label = (await flowBlockOf(nodeNamed(page, inward))).locator(
    `.${canvasClassNames.flowLabel}`,
  );

  const at = await pressOn(page, dragged);
  await page.mouse.move(at.x + 70, at.y + 55, { steps: 8 });
  const live = await besideOf(label, dragged);
  await page.mouse.up();

  await canvasSettled(page);
  expect(await besideOf(label, dragged)).toEqual(live);
});

test('a release after a pause keeps the live placement of a label beside an opposite flow', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  const dragged = nodeNamed(page, storefront.webShop);
  const label = (await flowBlockOf(nodeNamed(page, inward))).locator(
    `.${canvasClassNames.flowLabel}`,
  );

  const at = await pressOn(page, dragged);
  await page.mouse.move(at.x + 70, at.y + 55, { steps: 8 });
  await page.waitForTimeout(pause);
  const paused = await besideOf(label, dragged);
  await page.mouse.up();

  await canvasSettled(page);
  expect(await besideOf(label, dragged)).toEqual(paused);
});

test('a group drag keeps a badge beside an opposite flow where the drag left it', async ({
  page,
}) => {
  await openTwoDiagrams(page);
  const dragged = nodeNamed(page, storefront.webShop);
  const badge = (await flowBlockOf(nodeNamed(page, badged))).locator(
    `.${canvasClassNames.badge}`,
  );
  await page.keyboard.press(await commandChord(page, 'ControlOrMeta+a'));
  const placed = await placeOf(dragged);

  const at = await pressOn(page, dragged);
  await page.mouse.move(at.x + 70, at.y + 55, { steps: 8 });
  await expect.poll(() => placeOf(dragged)).not.toBe(placed);
  const live = await besideOf(badge, dragged);
  await page.mouse.up();

  await canvasSettled(page);
  expect(await besideOf(badge, dragged)).toEqual(live);
});
