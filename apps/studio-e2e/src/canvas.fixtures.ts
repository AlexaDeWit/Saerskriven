import {
  expect,
  test,
  type CDPSession,
  type Locator,
  type Page,
} from '@playwright/test';
import {
  canvasClassNames,
  canvasInteractionClassNames,
} from '@saerskriven/canvas';

/** A box, in the diagram's own coordinates or on screen. */
export type Box = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

/** One point, in the diagram's own coordinates or on screen. */
export type Point = { readonly x: number; readonly y: number };

/** The box the diagram is drawn in, chrome and graph paper included. */
export const canvasContainer = (page: Page): Locator =>
  page.getByTestId('canvas-container');

/** Visible box elements exclude the hidden anchors of free flow ends. */
export const elementNodes = (page: Page): Locator =>
  page.locator('.react-flow__nodes').getByRole('group');

/** Reads the viewport transform, which records zoom and pan without a model edit. */
export const viewportTransform = async (page: Page): Promise<string> =>
  (await page.locator('.react-flow__viewport').getAttribute('style')) ?? '';

/** The handles on the points of the selected trust boundary curve. */
export const pointHandles = (page: Page): Locator =>
  page.getByRole('button', { name: /^Point \d+$/u });

/** The scale React Flow applies to model coordinates. */
export const viewportZoom = async (page: Page): Promise<number> =>
  Number(/scale\(([\d.]+)\)/u.exec(await viewportTransform(page))?.[1]);

/** Waits for three matching frames of the viewport and any named preview. */
export const canvasSettled = async (
  page: Page,
  previewSelector?: string,
): Promise<void> => {
  await page.waitForFunction(
    (selector) => {
      const viewport = document.querySelector('.react-flow__viewport');
      if (viewport === null) {
        return false;
      }
      return new Promise<boolean>((resolve) => {
        let before = '';
        let matching = 0;
        const read = () => {
          const preview =
            selector === undefined ? null : document.querySelector(selector);
          const style = viewport.getAttribute('style') ?? '';
          const box =
            preview instanceof SVGGraphicsElement ? preview.getBBox() : null;
          const now =
            style === '' || (selector !== undefined && preview === null)
              ? ''
              : JSON.stringify([
                  style,
                  preview?.getAttribute('style') ?? null,
                  box === null ? null : [box.x, box.y, box.width, box.height],
                ]);
          matching = now !== '' && now === before ? matching + 1 : 0;
          before = now;
          if (matching >= 3) {
            resolve(true);
          } else {
            requestAnimationFrame(read);
          }
        };
        requestAnimationFrame(read);
      });
    },
    previewSelector,
    { polling: 'raf' },
  );
};

/** Presses Zoom out until the view is at `zoom` or below, waiting for each step to settle. */
export const zoomOutTo = async (page: Page, zoom: number): Promise<void> => {
  const zoomOut = page.getByRole('button', { name: 'Zoom out', exact: true });
  for (let step = 0; step < 10 && (await viewportZoom(page)) > zoom; step++) {
    await zoomOut.click();
    await canvasSettled(page);
  }
  expect(await viewportZoom(page)).toBeLessThanOrEqual(zoom);
};

/** Whether two boxes share any area. Boxes that only touch do not. */
export const boxesOverlap = (one: Box, other: Box): boolean =>
  one.x < other.x + other.width &&
  other.x < one.x + one.width &&
  one.y < other.y + other.height &&
  other.y < one.y + one.height;

const decimals = 3;
const coordinateTolerance = 0.01;

const rounded = (point: Point): Point => ({
  x: Number(point.x.toFixed(decimals)),
  y: Number(point.y.toFixed(decimals)),
});

const numberIn = (style: string, pattern: RegExp): number =>
  Number(pattern.exec(style)?.[1] ?? Number.NaN);

/**
 * The x and y of the first `translate()` in `style`, a missing y reading as
 * 0: Firefox writes `translate(5px, 0px)` back as `translate(5px)`. Both are
 * NaN where `style` holds no translate.
 */
export const translateOf = (style: string): Point => {
  const translate = /translate\((-?[\d.]+)px(?:,\s*(-?[\d.]+)px)?\)/u.exec(
    style,
  );
  return translate === null
    ? { x: Number.NaN, y: Number.NaN }
    : { x: Number(translate[1]), y: Number(translate[2] ?? 0) };
};

/** Reads live model-space bounds from the node style before drag frames reach the store. */
export const boxOf = async (node: Locator): Promise<Box> => {
  const style = (await node.getAttribute('style')) ?? '';
  return {
    ...translateOf(style),
    width: numberIn(style, /width:\s*([\d.]+)px/u),
    height: numberIn(style, /height:\s*([\d.]+)px/u),
  };
};

/** Reads a node position from its transform without including the selection-dependent stacking style. */
export const placeOf = async (node: Locator): Promise<string> => {
  const style = (await node.getAttribute('style')) ?? '';
  return /translate\([^)]*\)/u.exec(style)?.[0] ?? style;
};

/** SVG text uses the page rect because the WebKit driver misplaces its box. Other controls must have a driver box. */
export const screenBoxOf = async (
  target: Locator,
  called?: string,
): Promise<Box> => {
  const svgText = await target.evaluate(
    (node) => node instanceof SVGTextElement,
  );
  const box = svgText
    ? await target.evaluate((node) => {
        const { x, y, width, height } = node.getBoundingClientRect();
        return { x, y, width, height };
      })
    : await target.boundingBox();
  expect(
    box,
    called === undefined ? undefined : `${called} is on the page`,
  ).not.toBeNull();
  return box ?? { x: 0, y: 0, width: 0, height: 0 };
};

/** The four edges and the size of where a control is drawn on screen. */
export const edgesOf = async (
  target: Locator,
): Promise<{
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}> => {
  const drawn = await screenBoxOf(target, 'the box');
  return {
    left: drawn.x,
    right: drawn.x + drawn.width,
    top: drawn.y,
    bottom: drawn.y + drawn.height,
    width: drawn.width,
    height: drawn.height,
  };
};

/** The centre of where a control is drawn on screen. */
export const centreOf = async (target: Locator): Promise<Point> => {
  const box = await screenBoxOf(target);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** Whether the topmost element at a screen point is `target` or inside it. */
export const reachesAt = (target: Locator, at: Point): Promise<boolean> =>
  target.evaluate(
    (node, point) => node.contains(document.elementFromPoint(point.x, point.y)),
    at,
  );

/** Clicks an SVG label on its first line, because a label wrapped onto two lines has a gap at its centre. The point comes from the label's page rect, not the misplaced WebKit driver box. */
export const clickSvgText = async (
  target: Locator,
  clickCount = 1,
): Promise<void> => {
  await expect(target).toBeVisible();
  await canvasSettled(target.page());
  const label = await screenBoxOf(target);
  const lines = Math.max(await target.locator('tspan').count(), 1);
  const at = {
    x: label.x + label.width / 2,
    y: label.y + label.height / (2 * lines),
  };
  expect(await reachesAt(target, at), 'the SVG text is covered').toBe(true);
  await target.page().mouse.click(at.x, at.y, { clickCount });
};

/** Finds an uncovered click position relative to the target. Avoids the race between Playwright scrolling and React Flow resetting scroll. */
export const clearPositionOn = async (target: Locator): Promise<Point> => {
  const position = await target.evaluate((node) => {
    const box = node.getBoundingClientRect();
    const steps = 8;
    const offsets = Array.from(
      { length: steps - 1 },
      (unused, step) => step + 1,
    );
    return offsets
      .flatMap((row) =>
        offsets.map((column) => ({
          x: Math.round((box.width * column) / steps),
          y: Math.round((box.height * row) / steps),
        })),
      )
      .find((at) =>
        node.contains(
          document.elementFromPoint(box.left + at.x, box.top + at.y),
        ),
      );
  });
  expect(position, 'the element is covered all over').toBeDefined();
  return position ?? { x: 0, y: 0 };
};

/**
 * The roomiest point of `target` inside `within`: the screen point where
 * `target` is topmost and the nearest point where it is not, or the edge of
 * `within`, is farthest away. `room` is that distance in pixels each way,
 * sampled every half pixel. Fails where `target` is topmost nowhere inside
 * `within`.
 */
export const roomiestPointOn = async (
  target: Locator,
  within: Locator,
): Promise<{ readonly at: Point; readonly room: number }> => {
  const frame = await screenBoxOf(within);
  const roomiest = await target.evaluate((node, inside) => {
    const step = 0.5;
    const box = node.getBoundingClientRect();
    const left = Math.max(box.left, inside.x);
    const top = Math.max(box.top, inside.y);
    const columns = Math.max(
      Math.ceil((Math.min(box.right, inside.x + inside.width) - left) / step),
      0,
    );
    const rows = Math.max(
      Math.ceil((Math.min(box.bottom, inside.y + inside.height) - top) / step),
      0,
    );
    const room = Array.from({ length: rows }, (unused, row) =>
      Array.from({ length: columns }, (alsoUnused, column) =>
        node.contains(
          document.elementFromPoint(left + column * step, top + row * step),
        )
          ? Number.POSITIVE_INFINITY
          : 0,
      ),
    );
    const roomAt = (row: number, column: number): number =>
      room[row]?.[column] ?? 0;
    const settle = (row: number, column: number, towards: 1 | -1): void => {
      const line = room[row];
      if (line !== undefined && roomAt(row, column) > 0) {
        line[column] = Math.min(
          roomAt(row, column),
          1 +
            Math.min(
              roomAt(row - towards, column - 1),
              roomAt(row - towards, column),
              roomAt(row - towards, column + 1),
              roomAt(row, column - towards),
            ),
        );
      }
    };
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        settle(row, column, 1);
      }
    }
    for (let row = rows - 1; row >= 0; row -= 1) {
      for (let column = columns - 1; column >= 0; column -= 1) {
        settle(row, column, -1);
      }
    }
    const deepest = room
      .flatMap((line, row) =>
        line.map((steps, column) => ({ steps, row, column })),
      )
      .reduce((most, sample) => (sample.steps > most.steps ? sample : most), {
        steps: 0,
        row: 0,
        column: 0,
      });
    return {
      at: { x: left + deepest.column * step, y: top + deepest.row * step },
      room: deepest.steps * step,
    };
  }, frame);
  expect(
    roomiest.room,
    'the control is covered all over inside the element',
  ).toBeGreaterThan(0);
  return roomiest;
};

/** Scrolls a control into view and fails where it is off screen or something else covers its centre. */
export const onScreen = async (target: Locator): Promise<void> => {
  await target.scrollIntoViewIfNeeded();
  await expect(target).toBeInViewport();
  const reached = await reachesAt(target, await centreOf(target));
  expect(reached, 'the control is covered').toBe(true);
};

type ScreenshotPixels = {
  readonly width: number;
  readonly height: number;
  readonly data: readonly number[];
};

type ScreenshotInspection =
  | { readonly kind: 'pixels' }
  | {
      readonly kind: 'ring';
      readonly origin: Point;
      readonly box: Box;
      readonly across: number;
    };

const inspectScreenshots = (
  page: Page,
  pngs: readonly Buffer[],
  inspection: ScreenshotInspection,
): Promise<{
  readonly pixels: readonly ScreenshotPixels[];
  readonly measurement: number;
}> =>
  page.evaluate(
    async ({ images, inspection: measure }) => {
      const decoded = await Promise.all(
        images.map(async (image) => {
          const loaded = new Image();
          loaded.src = `data:image/png;base64,${image}`;
          await loaded.decode();
          const canvas = new OffscreenCanvas(loaded.width, loaded.height);
          const context = canvas.getContext('2d');
          context?.drawImage(loaded, 0, 0);
          return (
            context?.getImageData(0, 0, loaded.width, loaded.height) ??
            new ImageData(1, 1)
          );
        }),
      );
      if (measure.kind === 'pixels') {
        return {
          pixels: decoded.map((pixels) => ({
            width: pixels.width,
            height: pixels.height,
            data: Array.from(pixels.data),
          })),
          measurement: 0,
        };
      }
      const [from, to] = decoded;
      const { origin, box, across } = measure;
      const fromWidth = from?.width ?? 0;
      const toWidth = to?.width ?? 0;
      const width = Math.min(fromWidth, toWidth);
      const height = Math.min(from?.height ?? 0, to?.height ?? 0);
      const changed = (x: number, y: number): boolean => {
        const column = Math.round(x - origin.x);
        const row = Math.round(y - origin.y);
        if (column < 0 || column >= width || row < 0 || row >= height) {
          return false;
        }
        const was = (row * fromWidth + column) * 4;
        const is = (row * toWidth + column) * 4;
        return (
          [0, 1, 2].reduce(
            (sum, channel) =>
              sum +
              Math.abs(
                (from?.data[was + channel] ?? 0) -
                  (to?.data[is + channel] ?? 0),
              ),
            0,
          ) > 48
        );
      };
      const offsets = (extent: number): number[] =>
        Array.from(
          { length: across + Math.floor(Math.min(across, extent / 2)) + 1 },
          (_, step) => step - across,
        );
      const down = offsets(box.height);
      const along = offsets(box.width);
      const right = box.x + box.width;
      const bottom = box.y + box.height;
      const sides = [
        ...Array.from({ length: Math.floor(box.width) }, (_, step) => [
          down.some((offset) => changed(box.x + step, box.y + offset)),
          down.some((offset) => changed(box.x + step, bottom - offset)),
        ]),
        ...Array.from({ length: Math.floor(box.height) }, (_, step) => [
          along.some((offset) => changed(box.x + offset, box.y + step)),
          along.some((offset) => changed(right - offset, box.y + step)),
        ]),
      ].flat();
      return {
        pixels: [],
        measurement: sides.filter(Boolean).length / Math.max(sides.length, 1),
      };
    },
    { images: pngs.map((png) => png.toString('base64')), inspection },
  );

/** Serializes screenshot pixels so browser paint checks share one PNG decoder. */
export const screenshotPixels = async (
  page: Page,
  png: Buffer,
): Promise<ScreenshotPixels> =>
  (await inspectScreenshots(page, [png], { kind: 'pixels' })).pixels[0];

const ringReach = 16;

/** Holds the viewport fixed and leaves focus on `away`. Flow attachments compare native and painted focus frames. */
export const focusRingShown = async (
  target: Locator,
  away: Locator,
  focus: () => Promise<void>,
): Promise<number> => {
  const page = target.page();
  await focus();
  await expect(target).toBeFocused();
  await canvasSettled(page);
  const rested = await viewportTransform(page);
  const shown = await screenBoxOf(target);
  const clip = {
    x: Math.max(Math.floor(shown.x) - ringReach, 0),
    y: Math.max(Math.floor(shown.y) - ringReach, 0),
    width: Math.ceil(shown.width) + 2 * ringReach,
    height: Math.ceil(shown.height) + 2 * ringReach,
  };
  const after = await page.screenshot({ clip, scale: 'css' });
  await attachFlowFocus(target, clip, after);
  await away.focus();
  const before = await page.screenshot({ clip, scale: 'css' });
  expect(
    await viewportTransform(page),
    'the view moved while the ring was measured',
  ).toBe(rested);
  return (
    await inspectScreenshots(page, [before, after], {
      kind: 'ring',
      origin: { x: clip.x, y: clip.y },
      box: shown,
      across: ringReach,
    })
  ).measurement;
};

async function attachFlowFocus(
  target: Locator,
  clip: Box,
  painted: Buffer,
): Promise<void> {
  if (
    !(await target.evaluate((element) => element.matches('.react-flow__edge')))
  ) {
    return;
  }
  const carrier = target.locator(
    `.${canvasInteractionClassNames.flowFocusRing}`,
  );
  const style = await carrier.getAttribute('style');
  await carrier.evaluate<void, SVGElement>((element) => {
    element.style.setProperty('display', 'none', 'important');
  });
  try {
    await test.info().attach('flow-focus-native-outline', {
      body: await target.page().screenshot({ clip, scale: 'css' }),
      contentType: 'image/png',
    });
    await test.info().attach('flow-focus-painted-ring', {
      body: painted,
      contentType: 'image/png',
    });
  } finally {
    await carrier.evaluate((element, previous) => {
      if (previous === null) {
        element.removeAttribute('style');
      } else {
        element.setAttribute('style', previous);
      }
    }, style);
  }
}

/** How far every ancestor of `target` is scrolled, summed, so a scroll anywhere above it shows. */
export const scrolledAbove = (target: Locator): Promise<number> =>
  target.evaluate((element) => {
    let scrolled = 0;
    for (let node = element.parentElement; node; node = node.parentElement) {
      scrolled += node.scrollTop;
    }
    return scrolled;
  });

const drawnBoxOf = (
  shapes: Locator,
  bounds: 'geometry' | 'stroke' | 'filter',
): Promise<Box> =>
  shapes.evaluateAll((elements, extent) => {
    const boxes = elements.map((element) => {
      if (!(element instanceof SVGGraphicsElement)) {
        throw new Error('The locator found a non-SVG shape.');
      }
      const filter =
        extent === 'filter'
          ? element.ownerDocument.getElementById(
              /^url\(#(.+)\)$/u.exec(
                element.getAttribute('filter') ?? '',
              )?.[1] ?? '',
            )
          : null;
      if (
        extent === 'filter' &&
        (!(filter instanceof SVGFilterElement) ||
          filter.filterUnits.baseVal !==
            SVGUnitTypes.SVG_UNIT_TYPE_USERSPACEONUSE)
      ) {
        throw new Error('The SVG shape must reference a user-space filter.');
      }
      const geometry =
        filter instanceof SVGFilterElement
          ? {
              x: filter.x.baseVal.value,
              y: filter.y.baseVal.value,
              width: filter.width.baseVal.value,
              height: filter.height.baseVal.value,
            }
          : element.getBBox();
      const matrix = element.getScreenCTM() ?? new DOMMatrix();
      const corners = [geometry.x, geometry.x + geometry.width].flatMap((x) =>
        [geometry.y, geometry.y + geometry.height].map((y) =>
          new DOMPoint(x, y).matrixTransform(matrix),
        ),
      );
      const stroke =
        extent === 'stroke'
          ? Number.parseFloat(getComputedStyle(element).strokeWidth)
          : 0;
      const scaleX = Math.hypot(matrix.a, matrix.b);
      const scaleY = Math.hypot(matrix.c, matrix.d);
      const horizontalLine =
        element instanceof SVGLineElement &&
        element.x1.baseVal.value !== element.x2.baseVal.value;
      const verticalLine =
        element instanceof SVGLineElement &&
        element.y1.baseVal.value !== element.y2.baseVal.value;
      const padX =
        verticalLine || !(element instanceof SVGLineElement)
          ? (stroke * scaleX) / 2
          : 0;
      const padY =
        horizontalLine || !(element instanceof SVGLineElement)
          ? (stroke * scaleY) / 2
          : 0;
      return {
        left: Math.min(...corners.map((corner) => corner.x)) - padX,
        top: Math.min(...corners.map((corner) => corner.y)) - padY,
        right: Math.max(...corners.map((corner) => corner.x)) + padX,
        bottom: Math.max(...corners.map((corner) => corner.y)) + padY,
      };
    });
    const left = Math.min(...boxes.map((box) => box.left));
    const top = Math.min(...boxes.map((box) => box.top));
    const right = Math.max(...boxes.map((box) => box.right));
    const bottom = Math.max(...boxes.map((box) => box.bottom));
    return { x: left, y: top, width: right - left, height: bottom - top };
  }, bounds);

/** Measures SVG geometry without stroke in screen coordinates. Client bounds include stroke in Firefox and exclude it in Chromium. */
export const geometryBoxOf = (shapes: Locator): Promise<Box> =>
  drawnBoxOf(shapes, 'geometry');

/** The screen-space box of SVG shape ink: its geometry and half its stroke on each stroked side. */
export const inkBoxOf = (shapes: Locator): Promise<Box> =>
  drawnBoxOf(shapes, 'stroke');

/** Measures the live user-space filter region in screen coordinates. */
export const filterBoxOf = (shapes: Locator): Promise<Box> =>
  drawnBoxOf(shapes, 'filter');

/**
 * The four side midpoints of a box, where a flow end alone on its side meets
 * it. Ends that share a side are spread along it, which `endsOnOutline`
 * checks for.
 */
export const handlesOf = (box: Box): Point[] =>
  [
    { x: box.x + box.width / 2, y: box.y },
    { x: box.x + box.width, y: box.y + box.height / 2 },
    { x: box.x + box.width / 2, y: box.y + box.height },
    { x: box.x, y: box.y + box.height / 2 },
  ].map(rounded);

/** The outline an element draws, or the first shape of several. */
export const outlineOf = (node: Locator): Locator =>
  node.locator(`.${canvasClassNames.shape}`).first();

/** What a shape is painted with: its computed fill and stroke, and its stroke weight in pixels. */
export const paintOf = (
  shape: Locator,
): Promise<{
  readonly fill: string;
  readonly stroke: string;
  readonly weight: number;
}> =>
  shape.evaluate((drawn) => {
    const { fill, stroke, strokeWidth } = getComputedStyle(drawn);
    return { fill, stroke, weight: Number.parseFloat(strokeWidth) };
  });

/** The stroke weight a shape or a line is drawn at, in pixels. */
export const weightOf = async (shape: Locator): Promise<number> =>
  (await paintOf(shape)).weight;

/** The dash and the gap a shape's stroke is drawn in, in pixels. */
export const dashOf = async (shape: Locator): Promise<number[]> =>
  (await shape.evaluate((drawn) => getComputedStyle(drawn).strokeDasharray))
    .split(',')
    .map((length) => Number.parseFloat(length));

/** How far apart a dotted line's dots are for their size: its pitch over its weight. */
export const dotSpacingOf = async (line: Locator): Promise<number> => {
  const [dot, gap] = await dashOf(line);
  expect(dot).toBe(0);
  return gap / (await weightOf(line));
};

/** The line one flow draws, from its source through its waypoints. */
export const lineOf = (page: Page, name: RegExp): Locator =>
  page.getByRole('group', { name }).locator(`path.${canvasClassNames.flow}`);

/** The raised block shares its flow's ID without adding an accessible item. */
export const flowBlockOf = async (flow: Locator): Promise<Locator> => {
  const id = await flow.getAttribute('data-id');
  expect(id, 'the flow has a React Flow ID').not.toBeNull();
  return flow.page().getByTestId(`rf__flow-block-${String(id)}`);
};

/** Finds the flow midpoint in whole screen pixels, avoiding Firefox's truncation of fractional pointer positions. */
export const halfwayAlong = (line: Locator): Promise<Point> =>
  line.evaluate<Point, SVGPathElement>((path) => {
    const along = path.getPointAtLength(path.getTotalLength() / 2);
    const point = new DOMPoint(along.x, along.y).matrixTransform(
      path.getScreenCTM() ?? new DOMMatrix(),
    );
    return { x: Math.round(point.x), y: Math.round(point.y) };
  });

/** The path a line is drawn along, as the `d` attribute carries it. */
export const drawnBy = async (line: Locator): Promise<string> =>
  (await line.getAttribute('d')) ?? '';

/** The ordered route points in a drawn SVG path. */
export const turnsOf = (drawn: string): Point[] =>
  [...drawn.matchAll(/(-?[\d.]+)\s+(-?[\d.]+)/gu)].map((turn) =>
    rounded({ x: Number(turn[1]), y: Number(turn[2]) }),
  );

/**
 * Which of a line's turns sit on the outline of an element drawn in that box:
 * on one of its four sides, or on its ellipse for a process. A flow end that
 * shares its side with others is spread along it, so it need not sit at a
 * side's middle.
 */
export const endsOnOutline = (
  drawn: string,
  box: Box,
  shape: 'box' | 'ellipse',
): Point[] =>
  turnsOf(drawn).filter((turn) =>
    shape === 'ellipse' ? onEllipse(turn, box) : onBoxSide(turn, box),
  );

const near = (one: number, other: number): boolean =>
  Math.abs(one - other) <= coordinateTolerance;

const within = (value: number, low: number, high: number): boolean =>
  value >= low - coordinateTolerance && value <= high + coordinateTolerance;

const onBoxSide = (turn: Point, box: Box): boolean => {
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  return (
    ((near(turn.x, box.x) || near(turn.x, right)) &&
      within(turn.y, box.y, bottom)) ||
    ((near(turn.y, box.y) || near(turn.y, bottom)) &&
      within(turn.x, box.x, right))
  );
};

const onEllipse = (turn: Point, box: Box): boolean => {
  const radiusX = box.width / 2;
  const radiusY = box.height / 2;
  const x = (turn.x - box.x - radiusX) / radiusX;
  const y = (turn.y - box.y - radiusY) / radiusY;
  const reach = Math.sqrt(x * x + y * y);
  return (
    Math.abs(reach - 1) * Math.min(radiusX, radiusY) <= coordinateTolerance * 2
  );
};

/** Presses at the target centre and leaves the mouse button down for the caller. */
export const pressOn = async (page: Page, target: Locator): Promise<Point> => {
  const at = await centreOf(target);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  return at;
};

/** Drags from the centre of `target` by the given screen-pixel offset. */
export const dragBy = async (
  page: Page,
  target: Locator,
  by: number | Point,
): Promise<void> => {
  const start = await centreOf(target);
  const offset = typeof by === 'number' ? { x: by, y: by } : by;
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + offset.x, start.y + offset.y, { steps: 8 });
  await page.mouse.up();
};

/** Drags from the centre of a locator to a point on the page. */
export const dragTo = async (
  page: Page,
  from: Locator,
  to: Point,
): Promise<void> => {
  const start = await centreOf(from);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
};

/** Drags from the centre of one locator to the centre of another. */
export const dragOnto = async (
  page: Page,
  from: Locator,
  onto: Locator,
): Promise<void> => {
  await dragTo(page, from, await centreOf(onto));
};

/** Draws one selection box around every node in `targets`. */
export const boxSelect = async (
  page: Page,
  targets: readonly [Locator, ...Locator[]],
  whileSelecting?: () => Promise<void>,
): Promise<void> => {
  const drawn = await Promise.all(targets.map((target) => screenBoxOf(target)));
  const margin = 16;
  const from = {
    x: Math.min(...drawn.map((box) => box.x)) - margin,
    y: Math.min(...drawn.map((box) => box.y)) - margin,
  };
  const to = {
    x: Math.max(...drawn.map((box) => box.x + box.width)) + margin,
    y: Math.max(...drawn.map((box) => box.y + box.height)) + margin,
  };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  try {
    await expect(page.locator('.react-flow__selection')).toBeVisible();
    await whileSelecting?.();
  } finally {
    await page.mouse.up();
  }
};

const clearBy = 48;

const steps = 8;

const chromeFree = 0.75;

const grid = Array.from({ length: steps - 1 }, (unused, step) => step + 1);

const clearOf = (boxes: readonly (Box | null)[], at: Point): boolean =>
  boxes.every(
    (box) =>
      box === null ||
      at.x < box.x - clearBy ||
      at.x > box.x + box.width + clearBy ||
      at.y < box.y - clearBy ||
      at.y > box.y + box.height + clearBy,
  );

/** Finds a whole-pixel point clear of elements, connection snapping and lower chrome. Whole pixels avoid Firefox's truncation of pointer positions. */
export const emptyCanvasPoint = async (page: Page): Promise<Point> => {
  const canvas = await screenBoxOf(canvasContainer(page), 'the canvas');
  const room = { width: canvas.width, height: canvas.height * chromeFree };
  const drawn = await Promise.all(
    (await elementNodes(page).all()).map(async (node) => node.boundingBox()),
  );
  const candidates = grid
    .flatMap((column) =>
      grid.map((row) => ({
        x: Math.round(canvas.x + (room.width * column) / steps),
        y: Math.round(canvas.y + (room.height * row) / steps),
      })),
    )
    .filter((at) => clearOf(drawn, at));
  const clear = await page.evaluate(
    (points) =>
      points.find(
        (at) =>
          document
            .elementFromPoint(at.x, at.y)
            ?.closest('.react-flow__pane') instanceof Element,
      ),
    candidates,
  );

  expect(clear, 'the canvas has no point clear of every element').toBeDefined();
  return clear ?? { x: canvas.x, y: canvas.y };
};

const touchPoint = (at: Point, id = 1) => ({
  x: Math.round(at.x),
  y: Math.round(at.y),
  id,
});

/** Enables Chromium CDP touch input and skips other engines because Playwright's touchscreen only taps. Firefox needs `hasTouch` for touch events, but that context omits the mouse pointer events these specs use. */
export const touchSession = async (page: Page): Promise<CDPSession> => {
  test.skip(
    page.context().browser()?.browserType().name() !== 'chromium',
    'Playwright holds a finger down and moves it only through a Chromium DevTools session',
  );
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 2,
  });
  return session;
};

/** Moves one finger between screen points and leaves it down as id 1. */
export const touchDown = async (
  session: CDPSession,
  from: Point,
  to: Point,
): Promise<void> => {
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [touchPoint(from)],
  });
  for (let step = 1; step <= 6; step += 1) {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        touchPoint({
          x: from.x + ((to.x - from.x) * step) / 6,
          y: from.y + ((to.y - from.y) * step) / 6,
        }),
      ],
    });
  }
};

const withNoFingerLeft =
  (type: 'touchEnd' | 'touchCancel') =>
  async (session: CDPSession): Promise<void> => {
    await session.send('Input.dispatchTouchEvent', { type, touchPoints: [] });
  };

/** Lifts every finger still down. */
export const touchUp = withNoFingerLeft('touchEnd');

/** Cancels every finger still down, which the page sees as `touchcancel`. */
export const touchCancel = withNoFingerLeft('touchCancel');

/** Sends touch events by finger id. Chromium starts only new ids, ends only named ids and leaves other fingers down. */
export const touchFingers = async (
  session: CDPSession,
  type: 'touchStart' | 'touchMove' | 'touchEnd',
  fingers: readonly (readonly [id: number, at: Point])[],
): Promise<void> => {
  await session.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: fingers.map(([id, at]) => touchPoint(at, id)),
  });
};

/** Sends a touch gesture between screen coordinates, including a stationary tap. */
export const touchDrag = async (
  session: CDPSession,
  from: Point,
  to: Point,
): Promise<void> => {
  await touchDown(session, from, to);
  await touchUp(session);
};
