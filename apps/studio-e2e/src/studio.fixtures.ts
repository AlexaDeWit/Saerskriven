import {
  expect,
  type BrowserContext,
  type Locator,
  type Page,
} from '@playwright/test';
import { readAnyFormat, type DetectedRead } from '@saerskriven/formats';
import type { Model } from '@saerskriven/model';
import { committedText, testDataPath } from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import { readFileSync } from 'node:fs';
import {
  canvasContainer,
  canvasSettled,
  centreOf,
  emptyCanvasPoint,
  reachesAt,
  screenBoxOf,
} from './canvas.fixtures.js';
import { registeredChords } from './chords.fixtures.js';

const developmentModelKey = 'saerskrivenDevelopmentModel';

const recoveryStorageKey = 'saerskriven:studio:recovery';

const firstStartKey = 'saerskrivenRecoveryTestFirstStart';

/** The local storage key the studio keeps the chosen language under. */
export const languageStorageKey = 'saerskrivenLanguage';

/** A Saerskriven YAML document every format refuses, for a spec that needs a failure notice on screen. */
export const refusedYaml = ['formatVersion: 1', 'diagrams: none'].join('\n');

/** The recovery snapshot the studio last wrote, as stored, or `null` before its first write. */
export const recoverySnapshot = (page: Page): Promise<string | null> =>
  page.evaluate((key) => localStorage.getItem(key), recoveryStorageKey);

/** Seeds recovery storage before each studio load, as an earlier session would. */
export const withRecoverySnapshot = async (
  page: Page,
  snapshot: string,
): Promise<void> => {
  await page.addInitScript(
    ({ key, stored }) => {
      localStorage.setItem(key, stored);
    },
    { key: recoveryStorageKey, stored: snapshot },
  );
};

/**
 * Makes the first start of the studio in `page` fail to draw, whatever it
 * holds: until one start has run in the tab, `ResizeObserver`, which the
 * canvas mounts with, is no constructor, so the mount throws. Every later
 * start in the tab draws.
 */
export const withFailingFirstDraw = async (page: Page): Promise<void> => {
  await page.addInitScript((key) => {
    if (sessionStorage.getItem(key) !== null) {
      return;
    }
    sessionStorage.setItem(key, 'started');
    Object.defineProperty(globalThis, 'ResizeObserver', { value: null });
  }, firstStartKey);
};

/** What the placeholder model draws, by the names assistive technology has for them. */
export const placeholder = {
  actor: /^Actor, actor/u,
  store: /^Store, store/u,
  records: /^Records, flow/u,
} as const;

/** Elements of the two-diagram model's storefront diagram by accessible name, and threats by title: those on them, and `refundAbuse` on no element. */
export const storefront = {
  shopper: /^Shopper, actor/u,
  webShop: /^Web shop, process/u,
  catalogue: /^Catalogue, store/u,
  ledger: /^Order ledger, store/u,
  shopNetwork: /^Shop network, trust boundary/u,
  takeover: /Account takeover/u,
  basketPrice: /Basket price changed/u,
  orderDenied: /Shopper denies placing an order/u,
  refundAbuse: /Refund policy abused/u,
} as const;

/** What the two-diagram model's diagrams are called, and an element drawn on each. */
export const twoDiagrams = {
  first: {
    title: 'Taking an order',
    drawn: storefront.webShop,
  },
  second: {
    title: 'Shipping an order',
    drawn: /^Dispatch, process/u,
  },
} as const;

/** The native file of the two-diagram model under `test-data`, for a spec that opens it through the picker. */
export const twoDiagramsFile = 'saerskriven/two-diagrams.yaml';

/** A Threat Dragon file under `test-data` that uses every construct the format carries, for a spec that opens one through the picker. */
export const featureCompleteFile = 'threat-dragon/feature-complete.json';

/** The TM-BOM file of the test data, whose import reports the most. */
export const tmbomFile = 'tmbom/example.json';

/** Waits until `target` has held focus over two consecutive readings. */
export const focusSettled = async (target: Locator): Promise<void> => {
  let before = false;
  await expect
    .poll(async () => {
      const now = await target.evaluate(
        (element) => element === document.activeElement,
      );
      const settled = now && before;
      before = now;
      return settled;
    })
    .toBe(true);
};

/**
 * Goes to `entry`, in Firefox with `ariaLabelledByElements` hidden from the
 * page's own scripts, which then read the attribute. Firefox 159 ends the
 * page's process once two script worlds read that property of one element
 * (Mozilla bug 2090055), and axe reads it in the page's world where a role
 * locator reads it in Playwright's own. Playwright 1.66 carries the fix, so
 * this goes when the flake's driver reaches it (#977).
 */
export const visit = async (page: Page, entry: string): Promise<void> => {
  if (page.context().browser()?.browserType().name() === 'firefox') {
    await page.addInitScript(() => {
      Reflect.deleteProperty(Element.prototype, 'ariaLabelledByElements');
    });
  }
  await page.goto(entry);
};

const landed = async (page: Page): Promise<void> => {
  await expect(canvasContainer(page)).toBeVisible();
  await canvasSettled(page);
};

/** Opens a model document at `entry` through the development hook. Existing recovery still takes precedence. */
export const openModelDocument = async (
  page: Page,
  model: unknown,
  entry = '/',
): Promise<void> => {
  await page.addInitScript(
    ({ key, model: document }) => {
      Object.defineProperty(globalThis, key, { value: document });
    },
    { key: developmentModelKey, model },
  );
  await visit(page, entry);
  await landed(page);
};

/** Opens the committed two-diagram model with its first diagram selected. */
export const openTwoDiagrams = async (page: Page): Promise<void> => {
  await openModelDocument(
    page,
    JSON.parse(committedText('two-diagrams.model.json')),
  );
};

/** Opens the committed model containing every glyph. */
export const openEveryGlyph = async (page: Page): Promise<void> => {
  await openModelDocument(
    page,
    JSON.parse(committedText('every-glyph.model.json')),
  );
};

/** Opens the studio on the model it carries until a file can be opened. */
export const openPlaceholder = async (page: Page): Promise<void> => {
  await visit(page, '/');
  await landed(page);
};

/** Removes native picker APIs so tests use the file input and download fallback. */
export const withoutPickers = (): void => {
  Reflect.deleteProperty(globalThis, 'showOpenFilePicker');
  Reflect.deleteProperty(globalThis, 'showSaveFilePicker');
};

/** Opens the studio at `entry` on its placeholder model, with the picker APIs removed so files go through the input and downloads. */
export const openFallback = async (page: Page, entry = '/'): Promise<void> => {
  await page.addInitScript(withoutPickers);
  await visit(page, entry);
  await landed(page);
};

/** Hands the fallback picker a file under `test-data`, and waits for its canvas. */
export const chooseFile = async (page: Page, path: string): Promise<void> => {
  await page.getByTestId('file-input').setInputFiles(testDataPath(path));
  await expect(page.getByTestId('failure-notice')).toBeEmpty();
  await canvasSettled(page);
};

const clipboardPermissions: Readonly<Record<string, readonly string[]>> = {
  chromium: ['clipboard-read', 'clipboard-write'],
  webkit: ['clipboard-read'],
};

/** Grants only clipboard permission names supported by the Playwright driver. Firefox accepts neither name and uses the clipboard without a grant. */
export const allowClipboard = async (
  context: BrowserContext,
): Promise<void> => {
  const engine = context.browser()?.browserType().name() ?? '';
  await context.grantPermissions([...(clipboardPermissions[engine] ?? [])]);
};

/** Has the page's clipboard refuse every write from here on, and hold `held` for a read. */
export const refuseClipboardWrites = async (
  page: Page,
  held = '',
): Promise<void> => {
  await page.evaluate((text) => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        readText: () => Promise.resolve(text),
        writeText: () => Promise.reject(new Error('denied')),
      },
    });
  }, held);
};

/**
 * Uses native text paste because this Linux WebKit driver refuses programmatic
 * clipboard reads. The temporary field blurs the focused control.
 */
export const readClipboardText = async (page: Page): Promise<string> => {
  if (page.context().browser()?.browserType().name() !== 'webkit') {
    return page.evaluate(() => navigator.clipboard.readText());
  }
  const focused = await page.evaluateHandle(() => document.activeElement);
  await page.evaluate(() => {
    const field = document.createElement('textarea');
    field.dataset.clipboardRead = '';
    document.body.append(field);
  });
  const clipboard = page.locator('textarea[data-clipboard-read]');
  try {
    await clipboard.focus();
    await page.keyboard.press('ControlOrMeta+v');
    await expect(clipboard).not.toHaveValue('');
    return await clipboard.inputValue();
  } finally {
    await clipboard.evaluate((field) => {
      field.remove();
    });
    await focused.evaluate((element) => {
      if (element instanceof HTMLElement) {
        element.focus();
      }
    });
    await focused.dispose();
  }
};

/** Opens a file under `test-data` through the fallback picker and waits for its canvas. */
export const openFile = async (
  page: Page,
  path: string,
  entry = '/',
): Promise<void> => {
  await openFallback(page, entry);
  await chooseFile(page, path);
};

/** Supplies an uncommitted document through the fallback file input. */
export const openText = async (
  page: Page,
  name: string,
  text: string,
): Promise<void> => {
  await page.getByTestId('file-input').setInputFiles({
    name,
    mimeType: 'text/plain',
    buffer: Buffer.from(text),
  });
};

/**
 * Dismisses the offer to convert that opening a Threat Dragon file shows
 * under the chrome card, so the diagram under it takes pointer input.
 */
export const dismissConvertOffer = async (page: Page): Promise<void> => {
  const offer = page.getByTestId('convert-offer');
  await offer.getByRole('button', { name: 'Dismiss conversion offer' }).click();
  await expect(offer).toBeEmpty();
};

/** The button the studio's one menu opens from. */
export const menuButton = (page: Page): Locator =>
  page.getByRole('button', { name: /^(?:Menu|Meny)/u });

/** One command of the open menu, by the words it runs under. */
export const menuItem = (page: Page, name: string): Locator =>
  page.getByRole('menuitem', { name, exact: true });

/** Opens the menu only when closed, making its file-dependent items available. */
export const openMenu = async (page: Page): Promise<void> => {
  if (await page.getByRole('menu').isVisible()) {
    return;
  }
  await menuButton(page).click();
  await expect(page.getByRole('menu')).toBeVisible();
};

/** Puts the menu away, and does nothing where it is already away. */
export const closeMenu = async (page: Page): Promise<void> => {
  if ((await page.getByRole('menu').count()) === 0) {
    return;
  }
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
};

/** Moves a menu's keyboard focus forward to `target`, one ArrowDown per enabled row of its own menu between them. */
export const arrowTo = async (page: Page, target: Locator): Promise<void> => {
  const ownMenu = target.locator('xpath=ancestor::*[@role="menu"][1]');
  await expect(ownMenu.locator('[role^="menuitem"]:focus')).toHaveCount(1);
  const steps = await target.evaluate((element) => {
    const menu = element.closest('[role="menu"]');
    const items = [
      ...(menu?.querySelectorAll('[role^="menuitem"]:not([data-disabled])') ??
        []),
    ].filter((item) => item.closest('[role="menu"]') === menu);
    return (
      items.indexOf(element) -
      items.findIndex((item) => item === document.activeElement)
    );
  });
  expect(
    steps,
    `arrowTo needs a forward step count toward the target, got ${steps}`,
  ).toBeGreaterThanOrEqual(0);
  for (let step = 0; step < steps; step += 1) {
    const focused = await page.evaluateHandle(() => document.activeElement);
    await page.keyboard.press('ArrowDown');
    await page.waitForFunction(
      (previous) => document.activeElement !== previous,
      focused,
      { polling: 'raf', timeout: 2_000 },
    );
    await focused.dispose();
  }
  await expect(target).toBeFocused();
};

/** Runs one menu command, which puts the menu away as it runs. */
export const runFromMenu = async (page: Page, name: string): Promise<void> => {
  await openMenu(page);
  await menuItem(page, name).click();
  await expect(page.getByRole('menu')).toHaveCount(0);
};

/** Opens the menu beside a panel's heading, which acts on what the panel shows. */
export const openPanelActions = async (
  page: Page,
  panel: Locator = threatPanel(page),
): Promise<void> => {
  await panel
    .getByRole('button', { name: /^Actions for (?!threat \d)/u })
    .click();
  await expect(page.getByRole('menu')).toBeVisible();
};

/** Runs one command of a panel's own menu, the threat panel's unless another is named. */
export const runFromPanel = async (
  page: Page,
  name: string,
  panel: Locator = threatPanel(page),
): Promise<void> => {
  await openPanelActions(page, panel);
  await menuItem(page, name).click();
  await expect(page.getByRole('menu')).toHaveCount(0);
};

/** Runs one command of the menu behind the open diagram's name. */
export const runFromSwitcher = async (
  page: Page,
  name: string,
): Promise<void> => {
  await openSwitcher(page);
  await menuItem(page, name).click();
  await expect(page.getByRole('menu')).toHaveCount(0);
};

/** The toolbar under several selected elements, by how many it counts. */
export const selectionToolbar = (page: Page, count: number): Locator =>
  page.getByRole('group', { name: `${String(count)} selected`, exact: true });

/** The panel shared by a focused global threat and model metadata. */
export const modelPanel = (page: Page): Locator =>
  page.getByRole('region', { name: 'Model', exact: true });

/** Opens one threat through the Register, or the model's page from the menu. */
export const openModelPanel = async (
  page: Page,
  threat?: string | RegExp,
): Promise<void> => {
  if (threat === undefined) {
    if ((await modelPanel(page).count()) === 0) {
      await runFromMenu(page, 'Model');
    }
  } else {
    await runFromMenu(page, 'Threat register');
    const register = page.getByRole('region', {
      name: 'Threat register',
      exact: true,
    });
    await register.getByRole('button', { name: threat, exact: true }).click();
    if (await register.isVisible()) {
      await page.keyboard.press('Escape');
    }
  }
  await expect(modelPanel(page)).toBeVisible();
};

/** Whether the menu offers Undo, read by opening the menu and putting it away again. */
export const undoOffered = async (
  page: Page,
  undo = 'Undo',
): Promise<boolean> => {
  await openMenu(page);
  const disabled = await menuItem(page, undo).getAttribute('aria-disabled');
  await closeMenu(page);
  return disabled !== 'true';
};

/** Checks, in the menu, the name and the format of the file the studio holds, and puts the menu away again. */
export const expectFileShown = async (
  page: Page,
  name: string,
  format: string,
): Promise<void> => {
  await openMenu(page);
  await expect(page.getByTestId('file-state')).toContainText(name);
  await expect(page.getByTestId('file-state')).toContainText(format);
  await closeMenu(page);
};

type Downloaded = {
  readonly name: string;
  readonly bytes: Buffer;
  readonly text: string;
};

/** Runs `start`, and reads back the file the download it sets off wrote. */
export const downloaded = async (
  page: Page,
  start: () => Promise<void>,
): Promise<Downloaded> => {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    start(),
  ]);
  const bytes = readFileSync(await download.path());
  return {
    name: download.suggestedFilename(),
    bytes,
    text: bytes.toString('utf8'),
  };
};

/** Reads a menu save download. Requires the save picker removed by {@link openFallback} or {@link withoutPickers}. */
export const savedFile = async (page: Page): Promise<Downloaded> => {
  await openMenu(page);
  return downloaded(page, () => menuItem(page, 'Save').click());
};

/** Reads a keyboard save download. Requires the save picker removed by {@link openFallback} or {@link withoutPickers}. */
export const savedByKey = async (
  page: Page,
  chord: string,
): Promise<Downloaded> => downloaded(page, () => page.keyboard.press(chord));

/** Reads the fallback format-choice download. Waits for the item because the menu can already be open after a keyboard save. */
export const savedFromMenu = async (
  page: Page,
  item: string,
): Promise<Downloaded> => {
  const chosen = menuItem(page, item);
  await expect(chosen).toBeVisible();
  return downloaded(page, () => chosen.click());
};

/** Opens the Export menu, under its name in the active language, chooses one item and reads its download. */
export const exportedFile = async (
  page: Page,
  item: string,
  exportMenu = 'Export',
): Promise<Downloaded> => {
  await openMenu(page);
  await menuItem(page, exportMenu).hover();
  const chosen = menuItem(page, item);
  await expect(chosen).toBeVisible();
  return downloaded(page, () => chosen.click());
};

/** Reads a written or committed file in whichever format claims it, and fails the test where none does. */
export const readBack = (text: string): DetectedRead =>
  Result.getOrThrowWith(
    readAnyFormat(text),
    () => new Error(`no format claimed the file: ${text.slice(0, 200)}`),
  );

/** Saves through the download path and reads the model back out of the file. */
export const savedModel = async (page: Page): Promise<Model> =>
  readBack((await savedFile(page)).text).model;

/** One element or flow, by the name assistive technology has for it. */
export const nodeNamed = (page: Page, name: string | RegExp): Locator =>
  page.getByRole('group', { name });

/** The in-place field that renames the element or flow called `was`. */
export const nameField = (page: Page, was: string): Locator =>
  page.getByRole('textbox', { name: `Name of ${was}`, exact: true });

/** Finds an attachment handle by the element side used as its ID. */
export const handleOn = (
  node: Locator,
  side: 'top' | 'right' | 'bottom' | 'left',
): Locator => node.locator(`[data-handleid="${side}"]`);

/** The diagram application receives focus after deleting its focused element. */
export const canvasSurface = (page: Page): Locator =>
  page.getByRole('application', { name: 'Diagram' });

/** What the canvas last said an edit did. */
export const editAnnouncement = (page: Page): Locator =>
  page.getByTestId('canvas-announcement');

/** The line drawn under the chrome card for a command that was refused. */
export const refusalLine = (page: Page): Locator =>
  page.getByTestId('canvas-line');

/** One icon in the toolbox, row two of the chrome card. */
export const toolButton = (page: Page, name: string): Locator =>
  page.getByRole('button', { name, exact: true });

/** The card holding the menu button, the diagram control and the toolbox. */
export const chromeCard = (page: Page): Locator =>
  page.getByTestId('chrome-card');

/** The control joined to the menu button that names the diagram on screen. */
export const diagramSwitcher = (page: Page): Locator =>
  page.getByTestId('diagram-switcher');

/** The field the switcher becomes while a diagram's title is being edited. */
export const diagramTitleField = (page: Page): Locator =>
  page.getByRole('textbox', { name: 'Diagram title' });

/** Opens the switcher's list, and does nothing where it is already open. */
export const openSwitcher = async (page: Page): Promise<void> => {
  if (await page.getByRole('menu').isVisible()) {
    return;
  }
  await diagramSwitcher(page).click();
  await expect(page.getByRole('menu')).toBeVisible();
};

/** One diagram in the open menu or the open switcher, by its title. */
export const diagramChoice = (page: Page, title: string): Locator =>
  page.getByRole('menuitemradio', { name: title, exact: true });

const toolNames = [
  'Select',
  'Actor',
  'Process',
  'Store',
  'Trust boundary',
  'Trust boundary curve',
  'Note',
  'Hand',
] as const;

/** Checks viewport bounds and hit targets, because visible controls can still be covered. */
export const cardControlsClear = async (page: Page): Promise<void> => {
  const controls = [
    menuButton(page),
    diagramSwitcher(page),
    ...toolNames.map((name) => toolButton(page, name)),
  ];
  for (const control of controls) {
    await expect(control).toBeInViewport();
    const reached = await reachesAt(control, await centreOf(control));
    const named = await control.getAttribute('aria-label');
    expect(reached, `${named ?? 'a card control'} is covered`).toBe(true);
  }
};

/** The Hand tool, last in the tools row, the row's Tab stop once it holds focus. */
export const beforeCanvas = (page: Page): Locator => toolButton(page, 'Hand');

/** The last swatch of the accent bar, the bar's Tab stop once it holds focus, while an element or a flow is selected. */
export const beforeCanvasOverSelection = (page: Page): Locator =>
  page.getByRole('button', { name: 'Light accent 4', exact: true });

/** Places an element at a clear canvas point with its placeholder name open for editing. */
export const placeByClick = async (
  page: Page,
  tool: 'Actor' | 'Process' | 'Store' | 'Trust boundary',
  named: RegExp,
): Promise<Locator> => {
  const at = await emptyCanvasPoint(page);
  await toolButton(page, tool).click();
  await page.mouse.click(at.x, at.y);
  const placed = nodeNamed(page, named);
  await expect(placed).toHaveCount(1);
  return placed;
};

/** Waits for canvas layout and sends one click. A missed selection fails instead of retrying the gesture. */
export const selectNode = async (
  page: Page,
  name: RegExp,
): Promise<Locator> => {
  const node = nodeNamed(page, name);
  await expect(node).toBeVisible();
  await canvasSettled(page);
  await node.click();
  await expect(node).toHaveClass(/selected/u);
  return node;
};

/** Clicks `box` just inside its bottom right corner, clear of the text it holds. */
export const clickInsideCorner = async (box: Locator): Promise<void> => {
  const { width, height } = await screenBoxOf(box);
  await box.click({ position: { x: width - 6, y: height - 6 } });
};

/** Presses Tab from `from`, the control before the canvas unless named, until `target` holds focus, in at most 40 presses. */
export const tabTo = async (
  page: Page,
  target: Locator,
  from: Locator = beforeCanvas(page),
): Promise<void> => {
  await from.focus();
  for (
    let pressed = 0;
    pressed < 40 &&
    !(await target.evaluate((element) => element === document.activeElement));
    pressed += 1
  ) {
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
};

/** Skips an extra Tab stop on a scrolling region that is not a control. Firefox includes scrollers containing controls in the tab order. */
export const tabToNextControl = async (page: Page): Promise<void> => {
  await page.keyboard.press('Tab');
  const onScroller = await page.evaluate(() => {
    const focused = document.activeElement;
    if (
      focused === null ||
      focused.matches(
        'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]',
      )
    ) {
      return false;
    }
    const { overflowX, overflowY } = getComputedStyle(focused);
    return [overflowX, overflowY].some(
      (overflow) => overflow === 'auto' || overflow === 'scroll',
    );
  });
  if (onScroller) {
    await page.keyboard.press('Tab');
  }
};

/** Selects an element by focusing it and pressing Enter, then waits for the canvas to settle. */
export const selectByKeyboard = async (
  page: Page,
  name: RegExp,
): Promise<Locator> => {
  const node = nodeNamed(page, name);
  await expect(node).toBeVisible();
  await canvasSettled(page);
  await node.focus();
  await page.keyboard.press('Enter');
  await expect(node).toHaveClass(/selected/u);
  await canvasSettled(page);
  return node;
};

/** The panel holding the threats of whatever the canvas has selected. */
export const threatPanel = (page: Page): Locator =>
  page.getByRole('region', { name: 'Threats' });

/** Opens a collapsed mobile pane before interacting with its fields. */
export const expandPane = async (
  page: Page,
  panel: Locator = threatPanel(page),
): Promise<void> => {
  const expand = panel.getByRole('button', {
    name: /Expand pane$/u,
  });
  if (await expand.isVisible()) {
    await expand.click();
  }
};

/** Shows a panel's Details tab, the threat panel's unless another is named, which holds its subject's own fields. */
export const showDetails = async (
  page: Page,
  panel: Locator = threatPanel(page),
): Promise<void> => {
  await expandPane(page, panel);
  const details = panel.getByRole('tab', { name: 'Details' });
  await details.click();
  await expect(details).toHaveAttribute('aria-selected', 'true');
};

/** One of the panel's fields, by its exact accessible name. */
export const panelField = (
  page: Page,
  role: 'textbox' | 'combobox',
  name: string,
): Locator => threatPanel(page).getByRole(role, { name, exact: true });

/** One of the panel's buttons, by its exact accessible name. */
export const panelControl = (page: Page, name: string): Locator =>
  threatPanel(page).getByRole('button', { name, exact: true });

/** Finds the unnamed record group containing the named toggle. */
export const recordRow = (page: Page, toggle: string): Locator =>
  threatPanel(page)
    .getByRole('group', { name: /^$/u })
    .filter({ has: page.getByRole('button', { name: toggle, exact: true }) });

/** Closes the threat panel by keyboard from its Close threats button, leaving the pointer where it was, and waits for it to go. */
export const closeThreats = async (page: Page): Promise<void> => {
  await panelControl(page, 'Close threats').focus();
  await page.keyboard.press('Enter');
  await expect(threatPanel(page)).toHaveCount(0);
};

/** The summary button of the panel's threat whose accessible name matches `title`. */
export const threatSummary = (page: Page, title: string | RegExp): Locator =>
  threatPanel(page).getByRole('button', { name: title });

/** Where the facts an open threat keeps pinned are drawn, found from its summary. */
export const pinnedFacts = (
  summary: Locator,
): Promise<{ readonly top: number; readonly bottom: number }> =>
  summary.evaluate((button) => {
    const drawn = button
      .closest('[data-threat-item]')
      ?.querySelector('[data-pinned]')
      ?.getBoundingClientRect();
    return {
      top: drawn?.top ?? Number.NaN,
      bottom: drawn?.bottom ?? Number.NaN,
    };
  });

/** Scrolls the nearest scrolling ancestor alone so `target` meets its top or bottom edge, and says whether it reached there. */
export const scrollPaneTo = (
  target: Locator,
  edge: 'top' | 'bottom',
): Promise<boolean> =>
  target.evaluate((element, side) => {
    let pane = element.parentElement;
    while (pane !== null && getComputedStyle(pane).overflowY !== 'auto') {
      pane = pane.parentElement;
    }
    if (pane === null) {
      return false;
    }
    const drawn = element.getBoundingClientRect();
    const port = pane.getBoundingClientRect().top + pane.clientTop;
    const wanted =
      pane.scrollTop +
      (side === 'top'
        ? drawn.top - port
        : drawn.bottom - port - pane.clientHeight);
    pane.scrollTop = wanted;
    return Math.abs(pane.scrollTop - wanted) < 1;
  }, edge);

/** Expands the panel's threat whose summary matches `title`. */
export const expandThreat = async (
  page: Page,
  title: RegExp,
): Promise<void> => {
  await expandPane(page);
  const summary = threatSummary(page, title);
  await expect(summary).toBeVisible();
  if ((await summary.getAttribute('aria-expanded')) !== 'true') {
    await summary.click();
  }
  await expect(summary).toHaveAttribute('aria-expanded', 'true');
};

/** Opens the two-diagram model with the shopper selected and its takeover threat expanded. */
export const openShopperTakeover = async (page: Page): Promise<void> => {
  await openTwoDiagrams(page);
  await selectNode(page, storefront.shopper);
  await expandThreat(page, storefront.takeover);
};

/** The words a pane's rows can add with a field that finds one the model holds or writes it. */
export type Found = 'threat' | 'mitigation' | 'assumption';

/** The field a row of words has open, which finds a record or writes one. */
export const recordFinder = (
  page: Page,
  region: Locator = threatPanel(page),
): Locator => region.locator('[data-record-finder]');

/** The records that field finds in the model. */
export const foundRecords = (
  page: Page,
  region: Locator = threatPanel(page),
): Locator =>
  recordFinder(page, region).getByRole('listitem').getByRole('button');

const openFinder = async (
  page: Page,
  kind: Found,
  region: Locator,
): Promise<void> => {
  await region
    .getByRole('button', { name: `Add ${kind}`, exact: true })
    .click();
  await expect(recordFinder(page, region).getByRole('textbox')).toBeFocused();
};

/** Writes a new record or threat, with a description where one is given. */
export const addRecord = async (
  page: Page,
  kind: Found,
  text: string,
  description?: string,
  region: Locator = threatPanel(page),
): Promise<void> => {
  await openFinder(page, kind, region);
  await page.keyboard.insertText(text);
  await page.keyboard.press('Enter');
  await expect(recordFinder(page, region)).toHaveCount(0);
  if (description !== undefined) {
    await page.keyboard.insertText(description);
    await page.keyboard.press('Tab');
  }
};

/** Puts a record or threat the model holds where its field was opened, by its exact visible label. */
export const linkRecord = async (
  page: Page,
  kind: Found,
  label: string | RegExp,
  region: Locator = threatPanel(page),
): Promise<void> => {
  await openFinder(page, kind, region);
  await foundRecords(page, region)
    .filter({ has: page.getByText(label, { exact: true }) })
    .click();
  await expect(recordFinder(page, region)).toHaveCount(0);
};

/** Whether the field finds a record or threat of `label`. */
export const recordFound = async (
  page: Page,
  kind: Found,
  label: string | RegExp,
  region: Locator = threatPanel(page),
): Promise<boolean> => {
  await openFinder(page, kind, region);
  const found = await foundRecords(page, region)
    .filter({ has: page.getByText(label, { exact: true }) })
    .count();
  await page.keyboard.press('Escape');
  await expect(recordFinder(page, region)).toHaveCount(0);
  return found > 0;
};

/** Records one more property of the selected element, by its label, leaving focus on it. */
export const addProperty = async (page: Page, label: string): Promise<void> => {
  await panelControl(page, 'Add property').click();
  const offered = threatPanel(page).getByRole('list', {
    name: 'Properties to add',
  });
  await offered.getByRole('button', { name: label, exact: true }).click();
  await expect(offered).toHaveCount(0);
};

/** The line that names what the open threat is on. */
export const attachments = (
  page: Page,
  region: Locator = threatPanel(page),
): Locator => existingField(page, 'Attached elements', region);

/** Puts the open threat on a thing its list names, or takes it off, leaving the list open. */
export const toggleAttachment = async (
  page: Page,
  place: string | RegExp,
  region: Locator = threatPanel(page),
): Promise<void> => {
  if ((await existingList(page).count()) === 0) {
    await attachments(page, region).click();
  }
  await existingOptions(page)
    .filter({ has: page.getByText(place, { exact: true }) })
    .click();
};

/** Chooses an item of the open threat's own menu. */
export const runFromThreat = async (
  page: Page,
  name: string,
  region: Locator = threatPanel(page),
): Promise<void> => {
  await region
    .getByRole('button', { name: /^Actions for threat \d+$/u })
    .click();
  await menuItem(page, name).click();
  await expect(page.getByRole('menu')).toHaveCount(0);
};

/** Chooses an exact visible option label in a panel and waits for its listbox to close. */
export const chooseInPanel = async (
  page: Page,
  field: string,
  option: string | RegExp,
  region: Locator = threatPanel(page),
): Promise<void> => {
  await region.getByRole('combobox', { name: field, exact: true }).click();
  await page
    .getByRole('option')
    .filter({ has: page.getByText(option, { exact: true }) })
    .click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
};

/** The button that opens an Existing list, named by its label and then by what is chosen. */
export const existingField = (
  page: Page,
  name: string,
  region: Locator = threatPanel(page),
): Locator => region.locator('[data-choice-field]', { hasText: name });

/** The list an Existing field has open. */
export const existingList = (page: Page): Locator =>
  page.getByRole('dialog').getByRole('list');

/** What the open Existing list offers. */
export const existingOptions = (page: Page): Locator =>
  existingList(page).getByRole('button');

/** The option of the open Existing list that holds focus. */
export const focusedExisting = (page: Page): Locator =>
  page.locator('[data-list-item]:focus');

/** The list of what a started flow can run to. */
export const flowTargets = (page: Page): Locator =>
  page.getByRole('list', { name: 'Flow target', exact: true });

/** Starts a flow from the selected element and waits for its list to take focus. */
export const startFlow = async (page: Page): Promise<void> => {
  await page.keyboard.press(registeredChords['start-flow'][0]);
  await expect(flowTargets(page).locator(':focus')).toHaveCount(1);
};

/** Follows real listbox focus because Radix marks aria-selected only for an already selected focused option. */
export const focusedOption = (page: Page): Locator =>
  page.locator('[role="option"]:focus');

/** The cue a listbox draws at an edge its options run on past. */
export const scrollCue = (page: Page, edge: 'earlier' | 'later'): Locator =>
  page.locator(`[data-scroll-cue="${edge}"]`);

/** Presses ArrowDown until the listbox has scrolled off its start and shows its "earlier" cue. */
export const scrolledOffItsStart = async (page: Page): Promise<void> => {
  await expect(async () => {
    await page.keyboard.press('ArrowDown');
    await expect(scrollCue(page, 'earlier')).toBeVisible({ timeout: 100 });
  }).toPass({ intervals: [0], timeout: 5_000 });
};

/** Retries arrow navigation until focus moves, accounting for Radix restoring focus after popup positioning. */
export const stepThroughOptions = async (
  page: Page,
  step: 'ArrowDown' | 'ArrowUp',
): Promise<string> => {
  await expect(focusedOption(page)).toHaveCount(1);
  const already = (await focusedOption(page).textContent()) ?? '';
  await expect(async () => {
    await page.keyboard.press(step);
    await expect(focusedOption(page)).not.toHaveText(already, {
      timeout: 250,
    });
  }).toPass();
  return (await focusedOption(page).textContent()) ?? '';
};

/**
 * Chooses the option one step from the one already set, from the focused
 * listbox trigger, by keyboard alone.
 */
export const chooseByKeyboard = async (
  page: Page,
  step: 'ArrowDown' | 'ArrowUp',
): Promise<void> => {
  await page.keyboard.press('Enter');
  await stepThroughOptions(page, step);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('listbox')).toHaveCount(0);
};
