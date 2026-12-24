import { expect, test } from '@playwright/test';
import { committedText } from '@saerskriven/model/fixtures';
import { commandChord } from './chords.fixtures.js';
import { audit } from './accessibility.fixtures.js';
import {
  boxesOverlap,
  screenBoxOf,
  centreOf,
  canvasSettled,
  drawnBy,
  elementNodes,
  halfwayAlong,
  lineOf,
  touchDrag,
  touchSession,
  turnsOf,
  viewportTransform,
} from './canvas.fixtures.js';
import {
  chromeCard,
  editAnnouncement,
  menuButton,
  menuItem,
  nodeNamed,
  openModelDocument,
  openPlaceholder,
  openTwoDiagrams,
  placeholder,
  selectByKeyboard,
  selectNode,
  storefront,
  threatPanel,
  threatSummary,
} from './studio.fixtures.js';

const transposed = (_key: string, value: unknown): unknown => {
  if (typeof value !== 'object' || value === null) {
    return value;
  }
  if ('x' in value && 'y' in value) {
    return { x: value.y, y: value.x };
  }
  return 'width' in value && 'height' in value
    ? { width: value.height, height: value.width }
    : value;
};

const tallTwoDiagrams: unknown = JSON.parse(
  committedText('two-diagrams.model.json'),
  transposed,
);

test(
  'touch selection exposes deletion with the drawer collapsed or expanded, and Undo restores the element',
  { tag: '@phone-only' },
  async ({ page }) => {
    await openPlaceholder(page);
    const remove = page.getByRole('button', {
      name: 'Delete selection',
      exact: true,
    });
    await expect(remove).toBeDisabled();

    for (const expanded of [false, true]) {
      const actor = nodeNamed(page, placeholder.actor);
      await canvasSettled(page);
      await actor.tap();
      await expect(actor).toHaveClass(/selected/u);
      const panel = threatPanel(page);
      const expand = panel.getByRole('button', { name: /Expand pane$/u });
      await expect(expand).toHaveAttribute('aria-expanded', 'false');
      if (expanded) {
        await expand.tap();
      }
      const bounds = await screenBoxOf(remove);
      expect(bounds.width).toBeGreaterThanOrEqual(44);
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(boxesOverlap(bounds, await screenBoxOf(panel))).toBe(false);

      await remove.tap();

      await expect(actor).toHaveCount(0);
      await expect(remove).toBeDisabled();
      await expect(editAnnouncement(page)).not.toBeEmpty();
      await menuButton(page).tap();
      await menuItem(page, 'Undo').tap();
      await expect(actor).toHaveCount(1);
    }
  },
);

test(
  'activity stays available to screen readers without covering the canvas',
  { tag: '@phone' },
  async ({ page }) => {
    await openPlaceholder(page);
    await selectByKeyboard(page, placeholder.actor);
    await page.keyboard.press('Delete');
    const announcement = editAnnouncement(page);
    await expect(announcement).not.toBeEmpty();
    await expect(announcement).toHaveAttribute('aria-live', 'polite');
    const bounds = await announcement.boundingBox();
    expect(bounds?.height).toBe(0);
    await expect(announcement.locator('span')).toHaveCSS(
      'clip-path',
      'inset(50%)',
    );
  },
);

test(
  'a selected element leaves a bar at the foot with its name and its threat counts, whose press unfolds the pane',
  { tag: '@phone-only' },
  async ({ page }) => {
    await openTwoDiagrams(page);
    await selectNode(page, storefront.shopper);
    const panel = threatPanel(page);
    const bar = panel.getByRole('button', {
      name: 'Shopper 1 threat, 1 open Expand pane',
      exact: true,
    });
    await expect(bar).toHaveAttribute('aria-expanded', 'false');
    await expect(threatSummary(page, storefront.takeover)).toHaveCount(0);

    const folded = await screenBoxOf(panel);
    const chrome = await screenBoxOf(chromeCard(page));
    const zoom = await screenBoxOf(
      page.getByRole('region', { name: 'Zoom and fit' }),
    );
    const width = page.viewportSize()?.width ?? 0;
    expect(folded.x).toBeGreaterThanOrEqual(0);
    expect(folded.x + folded.width).toBeLessThanOrEqual(width);
    expect(folded.height).toBeLessThan(65);
    expect(folded.y).toBeGreaterThan(chrome.y + chrome.height);
    expect(boxesOverlap(folded, zoom)).toBe(false);

    await bar.tap();

    await expect(
      panel.getByRole('button', { name: 'Collapse pane', exact: true }),
    ).toHaveAttribute('aria-expanded', 'true');
    await expect(threatSummary(page, storefront.takeover)).toBeVisible();
    await expect(bar).toHaveCount(0);
  },
);

test(
  'Fit to view with an element selected draws every element clear of the folded bar and the card',
  { tag: '@phone-only' },
  async ({ page }) => {
    await openModelDocument(page, tallTwoDiagrams);
    await selectNode(page, storefront.shopper);
    const panel = threatPanel(page);
    await expect(
      panel.getByRole('button', { name: /Expand pane$/u }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Fit to view' }).tap();
    await canvasSettled(page);

    const bar = await screenBoxOf(panel);
    const card = await screenBoxOf(chromeCard(page));
    const drawn = await Promise.all(
      (await elementNodes(page).all()).map((element) => screenBoxOf(element)),
    );
    const top = Math.min(...drawn.map((box) => box.y));
    const foot = Math.max(...drawn.map((box) => box.y + box.height));
    expect(top).toBeGreaterThanOrEqual(card.y + card.height);
    expect(foot).toBeLessThanOrEqual(bar.y);
    expect(bar.y - foot).toBeLessThan(80);
  },
);

test(
  'the pane of a selection keeps its drafts while folded, and T unfolds it on Add threat',
  { tag: '@phone-only' },
  async ({ page }) => {
    await openPlaceholder(page);
    await selectByKeyboard(page, placeholder.actor);
    const panel = threatPanel(page);
    const expand = panel.getByRole('button', { name: /Expand pane$/u });
    const collapse = panel.getByRole('button', {
      name: 'Collapse pane',
      exact: true,
    });
    const add = panel.getByRole('button', { name: 'Add threat', exact: true });
    await expect(expand).toBeVisible();
    await expect(expand).toHaveAttribute('aria-expanded', 'false');
    await expect(add).toHaveCount(0);
    const viewport = await viewportTransform(page);
    await expand.tap();
    await expect(collapse).toHaveAttribute('aria-expanded', 'true');

    await add.tap();
    const finder = panel.getByRole('textbox', {
      name: 'Find or write a threat',
      exact: true,
    });
    await finder.fill('A retained draft');
    await collapse.tap();
    await expect(expand).toBeVisible();
    await expand.tap();
    await expect(finder).toHaveValue('A retained draft');

    await finder.press('Enter');
    const title = panel.getByRole('textbox', { name: 'Title', exact: true });
    await expect(title).toHaveValue('A retained draft');
    await title.fill('A retained title');
    await collapse.tap();
    await expect(expand).toBeVisible();
    await expand.tap();
    await expect(title).toHaveValue('A retained title');
    expect(await viewportTransform(page)).toBe(viewport);
    await audit(page, 'expanded mobile threat drawer');

    await collapse.tap();
    await nodeNamed(page, placeholder.actor).focus();
    await page.keyboard.press('t');
    await expect(add).toBeFocused();
  },
);

test(
  'one compact toolbar sits near the flow and touch drags insert and move bends',
  { tag: '@phone-only' },
  async ({ page }) => {
    await openPlaceholder(page);
    await selectByKeyboard(page, placeholder.records);
    const toolbar = page.getByRole('group', {
      name: 'Flow route',
      exact: true,
    });
    await expect(
      toolbar.getByRole('button', { name: 'Add bend', exact: true }),
    ).toBeVisible();
    await expect(
      toolbar.getByRole('button', { name: 'Reverse flow', exact: true }),
    ).toBeVisible();
    const box = await screenBoxOf(toolbar);
    const drawer = await screenBoxOf(threatPanel(page));
    expect(box).not.toBeNull();
    expect(drawer).not.toBeNull();
    expect(boxesOverlap(box, drawer)).toBe(false);
    expect(box?.height).toBeLessThan(65);
    expect(box?.x).toBeGreaterThanOrEqual(0);
    const line = lineOf(page, placeholder.records);
    const original = await drawnBy(line);
    const at = await halfwayAlong(line);
    expect(Math.abs((box?.y ?? 0) - at.y)).toBeLessThan(100);
    const session = await touchSession(page);
    await touchDrag(session, at, { x: at.x - 30, y: at.y - 65 });
    const inserted = await drawnBy(line);
    expect(turnsOf(inserted)).toHaveLength(3);
    const bend = page.getByRole('button', { name: 'Bend 1', exact: true });
    const centre = await centreOf(bend);
    await touchDrag(session, centre, { x: centre.x + 25, y: centre.y - 25 });
    await expect(line).not.toHaveAttribute('d', inserted);
    await page.keyboard.press(await commandChord(page, 'ControlOrMeta+z'));
    await expect(line).toHaveAttribute('d', inserted);
    await page.keyboard.press(await commandChord(page, 'ControlOrMeta+z'));
    await expect(line).toHaveAttribute('d', original);
    await toolbar.getByRole('button', { name: 'Add bend', exact: true }).tap();
    await canvasSettled(page);
    const chosenAt = await halfwayAlong(line);
    await touchDrag(session, chosenAt, {
      x: chosenAt.x - 30,
      y: chosenAt.y - 65,
    });
    expect(turnsOf(await drawnBy(line))).toHaveLength(3);
    await page.keyboard.press(await commandChord(page, 'ControlOrMeta+z'));
    await expect(line).toHaveAttribute('d', original);
    await toolbar.getByRole('button', { name: 'Add bend', exact: true }).tap();
    await page.keyboard.press('Enter');
    const start = await centreOf(bend);
    await touchDrag(session, start, { x: start.x - 20, y: start.y - 60 });
    expect(turnsOf(await drawnBy(line))).toHaveLength(3);
    await page.keyboard.press(await commandChord(page, 'ControlOrMeta+z'));
    await expect(line).toHaveAttribute('d', original);
  },
);
