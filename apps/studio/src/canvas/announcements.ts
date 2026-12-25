import { excerpt, isEmptyName, type Element } from '@saerskriven/model';
import { articleKindMessages } from '../messages/enum-labels.js';
import { activeTranslator, useTranslator } from '../messages/locale.js';
import type { Said, Speaker } from '../messages/said.js';
import { onCanvasOrPanelChange } from '../store/store.js';
import { externalStore } from '../ui/external-store.js';
import type { RefusedDraft } from '../ui/text-field.js';

type Held = {
  readonly said: Said | undefined;
  readonly sequence: number;
  readonly line: Said | undefined;
};

type Announcement = {
  readonly message: string;
  readonly sequence: number;
  readonly line: string | undefined;
};

const nothingSaid: Held = { said: undefined, sequence: 0, line: undefined };

/** How long a drawn line stands, in milliseconds, where nothing ends it first. */
export const lineStands = 10_000;

/** How many grapheme clusters of a record's first line an announcement quotes. */
export const recordQuoteLength = 24;

/** How many grapheme clusters of an element, flow or diagram name an announcement quotes. */
export const nameQuoteLength = 40;

let current = nothingSaid;

let lineEnds: ReturnType<typeof setTimeout> | undefined;

const announcementStore = externalStore(() => current);

onCanvasOrPanelChange(endAnnouncement);

/**
 * Says `said` in the canvas announcement, worded in the language active when
 * it is heard. A screen reader hears it and nothing is drawn. Its sequence
 * moves, so repeated words announce again.
 */
export function announce(said: Said): void {
  hold(said, undefined);
}

/**
 * Says `said` as {@link announce} does, and draws `line` under the chrome card
 * for {@link lineStands}, or until the next announcement or edit. For a
 * command that did nothing where a person who sees the screen would take it as
 * done, or could not tell why it was refused. A limit the canvas shows, and a
 * result it shows, stay with `announce`.
 */
export function announceDrawn(said: Said, line: Said = said): void {
  hold(said, line);
  lineEnds = setTimeout(() => {
    current = { ...current, line: undefined };
    announcementStore.notify();
  }, lineStands);
}

/** Says a refusal, unless its text is `heldText`, the draft already refused in that field. */
export function announceRefusal(
  refused: RefusedDraft | undefined,
  heldText?: string,
): void {
  if (refused !== undefined && refused.text !== heldText) {
    announce(refused.said);
  }
}

/** {@link excerpt} in the reader's quotation marks. */
export function quoted(t: Speaker, text: string, bound: number): string {
  return t('canvas.quoted', { text: excerpt(text, bound) });
}

/** An element's own name quoted to {@link nameQuoteLength}, or `unnamed` while it has none. */
export function quotedName(t: Speaker, name: string, unnamed: string): string {
  return isEmptyName(name) ? unnamed : quoted(t, name, nameQuoteLength);
}

/** {@link quotedName} for an element, called by its kind while it has no name. */
export function spokenElement(
  t: Speaker,
  element: Pick<Element, 'name' | 'kind'>,
): string {
  return quotedName(t, element.name, t(articleKindMessages[element.kind]));
}

/** Clears the announcement and its sequence. */
export function resetAnnouncements(): void {
  clearTimeout(lineEnds);
  current = nothingSaid;
  announcementStore.notify();
}

/** Ends the announcement now showing, keeping its sequence so the next one announces. */
export function endAnnouncement(): void {
  if (current.said === undefined) {
    return;
  }
  clearTimeout(lineEnds);
  current = { ...current, said: undefined, line: undefined };
  announcementStore.notify();
}

/** What was last said and the line drawn for it, worded in the active language. */
export function currentAnnouncement(): Announcement {
  return worded(current, activeTranslator().t);
}

/** Subscribes a component to {@link announce}, rewording what was said on a change of language. */
export function useAnnouncement(): Announcement {
  const held = announcementStore.use();
  const { t } = useTranslator();
  return worded(held, t);
}

function hold(said: Said, line: Said | undefined): void {
  clearTimeout(lineEnds);
  current = { said, sequence: current.sequence + 1, line };
  announcementStore.notify();
}

function worded(held: Held, t: Speaker): Announcement {
  return {
    message: held.said === undefined ? '' : held.said(t),
    sequence: held.sequence,
    line: held.line?.(t),
  };
}
