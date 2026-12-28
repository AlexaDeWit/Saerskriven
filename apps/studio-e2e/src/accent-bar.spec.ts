import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  accentClassNames,
  canvasClassNames,
  canvasInteractionClassNames,
  darkPalette,
  lightPalette,
  rgbColour,
  type Colour,
} from '@saerskriven/canvas';
import { committedText } from '@saerskriven/model/fixtures';
import { audit } from './accessibility.fixtures.js';
import {
  boxesOverlap,
  dashOf,
  dotSpacingOf,
  halfwayAlong,
  lineOf,
  outlineOf,
  paintOf,
  reachesAt,
  screenBoxOf,
  screenshotPixels,
  weightOf,
} from './canvas.fixtures.js';
import { commandChord, registeredChords } from './chords.fixtures.js';
import {
  beforeCanvas,
  chromeCard,
  expandPane,
  nodeNamed,
  openModelDocument,
  openTwoDiagrams,
  selectByKeyboard,
  storefront,
  threatPanel,
  toolButton,
} from './studio.fixtures.js';

const swatchNames = [
  'No accent',
  'Strong accent 1',
  'Strong accent 2',
  'Strong accent 3',
  'Strong accent 4',
  'Light accent 1',
  'Light accent 2',
  'Light accent 3',
  'Light accent 4',
] as const;

const drawn = {
  strongActor: /^Strong 1, actor/u,
  lightActor: /^Light 1, actor/u,
  strongStore: /^Strong 3, store/u,
  strongFlow: /^Strong flow, flow/u,
  strongFlowOutOfScope: /^Out of scope, strong, flow/u,
  plainActor: /^No accent, actor/u,
  outOfScopeLightActor: /^Out of scope, light, actor/u,
  note: /^A note with no accent\., note/u,
  strongNote: /^A strong note: a bar and a tint\., note/u,
  outOfScopeNote: /^Out of scope, strong\., note/u,
} as const;

const accentBar = (page: Page): Locator => page.getByTestId('accent-bar');

const swatch = (page: Page, name: (typeof swatchNames)[number]): Locator =>
  accentBar(page).getByRole('button', { name, exact: true });

const swatches = (page: Page): Locator => accentBar(page).getByRole('button');

const pressedSwatches = (page: Page): Locator =>
  accentBar(page).locator('button[aria-pressed="true"]');

const swatchInks = (page: Page): Promise<string[]> =>
  accentBar(page)
    .locator('rect')
    .evaluateAll((shapes) =>
      shapes.map((shape) => getComputedStyle(shape).stroke),
    );

const openAccents = (page: Page): Promise<void> =>
  openModelDocument(page, JSON.parse(committedText('accents.model.json')));

const accentedGroups = (page: Page): Locator =>
  page.locator(
    `.${canvasClassNames.element}.${accentClassNames.slot1}.${accentClassNames.strong}`,
  );

const noteBarOf = (note: Locator): Locator =>
  note.locator(`.${accentClassNames.noteBar}`);

const noteGroundOf = (note: Locator): Locator =>
  note.locator(`.${accentClassNames.noteGround}`);

const noteTextOf = (note: Locator): Locator =>
  note.locator(`text.${canvasClassNames.note}`);

const shows = async (
  page: Page,
  shot: Locator,
  colour: Colour,
): Promise<boolean> => {
  const pixels = await screenshotPixels(
    page,
    await shot.screenshot({ scale: 'css' }),
  );
  const ink = [1, 3, 5].map((at) =>
    Number.parseInt(colour.slice(at, at + 2), 16),
  );
  return pixels.data.some(
    (_, at) =>
      at % 4 === 0 &&
      ink.every(
        (channel, index) =>
          Math.abs((pixels.data[at + index] ?? 0) - channel) <= 6,
      ),
  );
};

const selectAll = async (page: Page): Promise<void> => {
  await page.keyboard.press(
    await commandChord(page, registeredChords['select-all'][0]),
  );
};

test(
  'the card holds the accent bar as its third row, inactive with nothing selected, each swatch as large as a tool and clear of the panel',
  { tag: '@phone' },
  async ({ page }) => {
    await openTwoDiagrams(page);

    const card = await screenBoxOf(chromeCard(page));
    const tools = await screenBoxOf(page.getByTestId('toolbox'));
    const bar = await screenBoxOf(accentBar(page));
    const viewport = page.viewportSize();
    expect(card.x).toBeGreaterThanOrEqual(0);
    expect(card.x + card.width).toBeLessThanOrEqual(viewport?.width ?? 0);
    expect(bar.y).toBeGreaterThanOrEqual(tools.y + tools.height);
    expect(bar.y + bar.height).toBeLessThanOrEqual(card.y + card.height);
    await expect(swatches(page)).toHaveCount(swatchNames.length);
    for (const name of swatchNames) {
      await expect(swatch(page, name)).toBeDisabled();
    }
    await expect(pressedSwatches(page)).toHaveCount(0);

    await selectByKeyboard(page, storefront.webShop);

    const tool = await screenBoxOf(toolButton(page, 'Hand'));
    for (const name of swatchNames) {
      await expect(swatch(page, name)).toBeEnabled();
    }
    for (const expanded of [false, true]) {
      if (expanded) {
        await expandPane(page);
      }
      const panel = await screenBoxOf(threatPanel(page));
      for (const name of swatchNames) {
        const control = swatch(page, name);
        const box = await screenBoxOf(control);
        expect(box.width).toBeGreaterThanOrEqual(tool.width);
        expect(box.height).toBeGreaterThanOrEqual(tool.height);
        expect(boxesOverlap(box, panel), `${name} is under the panel`).toBe(
          false,
        );
        expect(
          await reachesAt(control, {
            x: box.x + box.width / 2,
            y: box.y + box.height / 2,
          }),
          `${name} is covered or off screen`,
        ).toBe(true);
      }
    }
    await expect(pressedSwatches(page)).toHaveAccessibleName('No accent');
    await audit(page, 'the accent bar over a selection');
  },
);

test('one press gives the key to every selected element, flow and note, drawn in the slot, and one undo takes it back', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await openTwoDiagrams(page);
  const takers = page.locator(
    `.${canvasClassNames.element}:not(.${canvasInteractionClassNames.flowBlockLayer})`,
  );
  const drawnBefore = await takers.count();
  const process = nodeNamed(page, storefront.webShop);
  const note = nodeNamed(page, /^Card numbers never reach the shop\., note/u);
  const plain = await paintOf(outlineOf(process));
  await expect(noteBarOf(note)).toHaveCount(0);

  await selectByKeyboard(page, storefront.webShop);
  await selectAll(page);
  await swatch(page, 'Strong accent 1').click();

  await expect(accentedGroups(page)).toHaveCount(drawnBefore);
  await expect(pressedSwatches(page)).toHaveAccessibleName('Strong accent 1');
  const strong = await paintOf(outlineOf(process));
  expect(strong.stroke).toBe(rgbColour(darkPalette.slot1));
  expect(strong.fill).toBe(rgbColour(darkPalette.slot1Tint));
  expect(strong.weight).toBeGreaterThan(plain.weight);
  expect((await paintOf(noteBarOf(note))).fill).toBe(
    rgbColour(darkPalette.slot1),
  );
  expect((await paintOf(noteGroundOf(note))).fill).toBe(
    rgbColour(darkPalette.slot1Tint),
  );
  await expect(noteTextOf(note)).toHaveCSS(
    'fill',
    rgbColour(darkPalette.textPrimary),
  );

  await swatch(page, 'Light accent 4').click();

  await expect(accentedGroups(page)).toHaveCount(0);
  const light = await paintOf(outlineOf(process));
  expect(light.stroke).toBe(rgbColour(darkPalette.slot4));
  expect(light.fill).toBe(plain.fill);
  expect(light.weight).toBe(plain.weight);
  expect((await paintOf(noteBarOf(note))).fill).toBe(
    rgbColour(darkPalette.slot4),
  );
  await expect(noteGroundOf(note)).toHaveCount(0);
  await expect(noteTextOf(note)).toHaveCSS(
    'fill',
    rgbColour(darkPalette.textSecondary),
  );

  await page.keyboard.press(await commandChord(page, registeredChords.undo[0]));
  await expect(accentedGroups(page)).toHaveCount(drawnBefore);
  await page.keyboard.press(await commandChord(page, registeredChords.undo[0]));
  await expect(accentedGroups(page)).toHaveCount(0);
  expect(await paintOf(outlineOf(process))).toEqual(plain);
});

test("the pressed swatch is the accent the selection holds, a note's among them, and none where it is mixed", async ({
  page,
}) => {
  await openAccents(page);

  await selectByKeyboard(page, drawn.strongActor);
  await expect(pressedSwatches(page)).toHaveAccessibleName('Strong accent 1');

  await selectByKeyboard(page, drawn.plainActor);
  await expect(pressedSwatches(page)).toHaveAccessibleName('No accent');

  await selectAll(page);
  await expect(swatch(page, 'No accent')).toBeEnabled();
  await expect(pressedSwatches(page)).toHaveCount(0);

  await selectByKeyboard(page, drawn.note);
  await expect(swatch(page, 'No accent')).toBeEnabled();
  await expect(pressedSwatches(page)).toHaveAccessibleName('No accent');

  await selectByKeyboard(page, drawn.strongNote);
  await expect(pressedSwatches(page)).toHaveAccessibleName('Strong accent 3');
});

test('an accented note out of scope keeps its dotted frame in the outline ink, at the weight and pitch of a plain one', async ({
  page,
}) => {
  await openAccents(page);
  const frame = nodeNamed(page, drawn.outOfScopeNote).locator(
    `.${canvasClassNames.noteFrame}`,
  );
  const plain = await paintOf(outlineOf(nodeNamed(page, drawn.plainActor)));

  const painted = await paintOf(frame);
  expect(painted.stroke).toBe(rgbColour(lightPalette.textSecondary));
  expect(painted.weight).toBe(plain.weight);
  expect(await dashOf(frame)).toEqual(
    await dashOf(outlineOf(nodeNamed(page, drawn.outOfScopeLightActor))),
  );
  await expect(noteBarOf(nodeNamed(page, drawn.outOfScopeNote))).toHaveCount(1);
});

test("an accented note's field lets its bar and tint show while its text is edited, and sets the text in a name's ink", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await openAccents(page);
  await selectByKeyboard(page, drawn.strongNote);
  await page.keyboard.press('Enter');
  const field = page.getByRole('textbox', { name: 'Note text' });
  await expect(field).toBeFocused();

  await expect(field).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(field).toHaveCSS('color', rgbColour(darkPalette.textPrimary));
  expect(await shows(page, field, darkPalette.slot3)).toBe(true);
  expect(await shows(page, field, darkPalette.slot3Tint)).toBe(true);
});

test('the accent bar is one tab stop after the tools while a selection holds, the arrow keys move through its swatches showing their focus, and Enter applies one', async ({
  page,
}) => {
  await openAccents(page);
  const actor = await selectByKeyboard(page, drawn.plainActor);

  await beforeCanvas(page).focus();
  await page.keyboard.press('Tab');
  await expect(swatch(page, 'No accent')).toBeFocused();
  await expect(swatch(page, 'No accent')).toHaveCSS('outline-style', 'solid');
  for (const name of swatchNames.slice(1)) {
    await page.keyboard.press('ArrowRight');
    await expect(swatch(page, name)).toBeFocused();
    await expect(swatch(page, name)).toHaveCSS('outline-style', 'solid');
  }
  await expect(actor).toHaveClass(/selected/u);
  await page.keyboard.press('Enter');

  await expect(pressedSwatches(page)).toHaveAccessibleName('Light accent 4');
  await expect(actor.locator(`.${accentClassNames.slot4}`)).toHaveCount(1);
  await expect(swatch(page, 'Light accent 4')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(swatch(page, 'Light accent 4')).not.toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(swatch(page, 'Light accent 4')).toBeFocused();
});

test('a strong flow reads heavier under the pointer, and heavier again once it is selected', async ({
  page,
}) => {
  await openAccents(page);
  const flow = nodeNamed(page, drawn.strongFlow);
  const line = lineOf(page, drawn.strongFlow);
  const rested = await weightOf(line);
  expect(rested).toBeGreaterThan(
    await weightOf(lineOf(page, /^Light flow, flow/u)),
  );

  const on = await halfwayAlong(line);
  await page.mouse.move(on.x, on.y);
  await expect.poll(() => weightOf(line)).toBeGreaterThan(rested);
  const hovered = await weightOf(line);

  await page.mouse.click(on.x, on.y);
  await expect(flow).toHaveClass(/selected/u);
  await expect.poll(() => weightOf(line)).toBeGreaterThan(hovered);
});

test('a strong out-of-scope flow keeps its dots as far apart for their size under the pointer and once selected', async ({
  page,
}) => {
  await openAccents(page);
  const flow = nodeNamed(page, drawn.strongFlowOutOfScope);
  const line = lineOf(page, drawn.strongFlowOutOfScope);
  const rested = await weightOf(line);
  const atRest = await dotSpacingOf(line);

  const on = await halfwayAlong(line);
  await page.mouse.move(on.x, on.y);
  await expect.poll(() => weightOf(line)).toBeGreaterThan(rested);
  const hovered = await weightOf(line);
  expect(await dotSpacingOf(line)).toBeCloseTo(atRest);

  await page.mouse.click(on.x, on.y);
  await expect(flow).toHaveClass(/selected/u);
  await expect.poll(() => weightOf(line)).toBeGreaterThan(hovered);
  expect(await dotSpacingOf(line)).toBeCloseTo(atRest);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`forced colours over the ${scheme} scheme draw no slot colour and no tint, keep the strong weight, and dim the nine inactive swatches alike`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme, forcedColors: 'active' });
    await openAccents(page);
    const palette = scheme === 'dark' ? darkPalette : lightPalette;
    const slotColours = new Set(
      [
        palette.slot1,
        palette.slot2,
        palette.slot3,
        palette.slot4,
        palette.slot1Tint,
        palette.slot2Tint,
        palette.slot3Tint,
        palette.slot4Tint,
      ].map(rgbColour),
    );
    const plain = await paintOf(outlineOf(nodeNamed(page, drawn.plainActor)));
    const inactive = await swatchInks(page);
    expect(inactive).toHaveLength(swatchNames.length);
    expect(new Set(inactive).size).toBe(1);

    const strong = await paintOf(outlineOf(nodeNamed(page, drawn.strongActor)));
    const light = await paintOf(outlineOf(nodeNamed(page, drawn.lightActor)));
    const band = await paintOf(
      nodeNamed(page, drawn.strongStore).locator(
        `.${accentClassNames.storeBand}`,
      ),
    );
    const line = await paintOf(lineOf(page, drawn.strongFlow));
    const strongNote = nodeNamed(page, drawn.strongNote);
    const bar = await paintOf(noteBarOf(strongNote));
    const ground = await paintOf(noteGroundOf(strongNote));

    expect(strong.stroke).toBe(plain.stroke);
    expect(strong.fill).toBe(plain.fill);
    expect(strong.weight).toBeGreaterThan(plain.weight);
    expect(light).toEqual(plain);
    expect(band.fill).toBe('none');
    expect(line.stroke).toBe(plain.stroke);
    expect(line.weight).toBeGreaterThan(plain.weight);
    expect(bar.fill).toBe(plain.stroke);
    expect(ground.fill).toBe('none');
    for (const paint of [strong, light, line, bar]) {
      expect(slotColours.has(paint.stroke)).toBe(false);
      expect(slotColours.has(paint.fill)).toBe(false);
    }

    await selectByKeyboard(page, drawn.plainActor);
    await expect(swatch(page, 'Strong accent 1')).toBeEnabled();
    expect(await swatchInks(page)).not.toContain(inactive[0]);
  });
}
