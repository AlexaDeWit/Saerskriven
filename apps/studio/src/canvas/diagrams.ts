import {
  diagramIdSchema,
  diagramsOf,
  excerpt,
  generateDiagramId,
  type Diagram,
  type DiagramId,
  type ElementId,
} from '@saerskriven/model';
import { keeps } from '../files/capabilities.js';
import { Action } from '../store/actions.js';
import { everyDeletionOn } from '../store/deletion.js';
import {
  activeDiagram,
  activeDiagramId,
  severalDiagrams,
} from '../store/selectors.js';
import type { State } from '../store/state.js';
import { activeTranslator } from '../messages/locale.js';
import { diagramTitle } from '../messages/diagram-title.js';
import { sentences, type Speaker } from '../messages/said.js';
import { changedModel, dispatch, modelStore } from '../store/store.js';
import { externalStore } from '../ui/external-store.js';
import {
  announce,
  endAnnouncement,
  nameQuoteLength,
  type Announcer,
} from './announcements.js';
import {
  describeRemoval,
  focusElement,
  removalCascade,
  removedSubject,
} from './edits.js';
import { commandDecimals } from './stored-decimals.js';

/** Ends the status line and returns the newly shown diagram, or undefined if unchanged. */
export function switchDiagram(diagramId: DiagramId): Diagram | undefined {
  const before = activeDiagramId(modelStore.getState());
  dispatch(Action.SelectDiagram({ diagramId }));
  const shown = activeDiagram(modelStore.getState());
  if (shown === undefined || shown.id === before) {
    return undefined;
  }
  endAnnouncement();
  return shown;
}

/** Announces a changed diagram through the status line unless given `announceUndrawn`. */
export function showDiagram(
  diagramId: DiagramId,
  announcer: Announcer = announce,
): boolean {
  const shown = switchDiagram(diagramId);
  if (shown === undefined) {
    return false;
  }
  say('canvas.diagram-shown', shown, announcer);
  return true;
}

/**
 * Shows the diagram `diagramId` names where it draws `elementId`, or else the
 * first diagram that does, selects the element and focuses it, and says the
 * diagram's title where another was on screen. It answers whether the model
 * holds the element.
 */
export function revealElement(
  elementId: ElementId,
  diagramId?: DiagramId,
): boolean {
  const drawing = diagramsOf(modelStore.getState().present, elementId);
  const diagram = drawing.find(({ id }) => id === diagramId) ?? drawing.at(0);
  if (diagram === undefined) {
    return false;
  }
  const shown = switchDiagram(diagram.id);
  dispatch(Action.Select({ elementIds: [elementId] }));
  focusElement(elementId);
  if (shown !== undefined) {
    say('canvas.diagram-shown', shown);
  }
  return true;
}

/**
 * Shows the next or previous diagram in the model's order, wrapping at either
 * end, and says which as {@link showDiagram} does.
 */
export function stepDiagram(
  direction: 'next' | 'previous',
  announcer: Announcer = announce,
): boolean {
  const state = modelStore.getState();
  const diagrams = state.present.diagrams;
  const current = activeDiagramId(state);
  const at = diagrams.findIndex((diagram) => diagram.id === current);
  if (diagrams.length < 2 || at < 0) {
    return false;
  }
  const step = direction === 'next' ? 1 : diagrams.length - 1;
  const target = diagrams[(at + step) % diagrams.length];
  return target === undefined ? false : showDiagram(target.id, announcer);
}

/**
 * Adds an empty diagram after the others, shows it, and opens its title for
 * editing. Its title is written in the active locale at creation and is model
 * content from then on. While the open file's format numbers its diagrams,
 * the new one takes the next whole number as its id, so a save keeps it.
 */
export function createDiagram(): boolean {
  const state = modelStore.getState();
  const diagram = {
    id: keeps(state, 'diagrams')
      ? generateDiagramId()
      : nextWholeNumber(state.present.diagrams),
    title: activeTranslator().t('defaults.untitled-diagram'),
  };
  if (!changedModel(Action.AddDiagram({ diagram }))) {
    return false;
  }
  say('canvas.diagram-added', diagram);
  beginRenamingDiagram();
  return true;
}

/**
 * Retitles the diagram on screen as one undo step without saying so, skipping
 * an unchanged title. It returns the diagram as retitled, or `undefined`
 * where nothing changed.
 */
export function retitleActiveDiagram(title: string): Diagram | undefined {
  const diagram = activeDiagram(modelStore.getState());
  if (diagram === undefined || diagram.title === title) {
    return undefined;
  }
  dispatch(Action.RenameDiagram({ diagramId: diagram.id, title }));
  const retitled = activeDiagram(modelStore.getState());
  return retitled?.title === title ? retitled : undefined;
}

/** Retitles the diagram on screen and says so in the status line, where the title changed. */
export function renameActiveDiagram(title: string): boolean {
  const renamed = retitleActiveDiagram(title);
  if (renamed === undefined) {
    return false;
  }
  say('canvas.diagram-renamed', renamed);
  return true;
}

/**
 * Moves the diagram on screen one place in the model's list, and says the
 * place it took. It answers whether the diagram moved.
 */
export function moveActiveDiagram(towards: 'start' | 'end'): boolean {
  const diagram = activeDiagram(modelStore.getState());
  if (
    diagram === undefined ||
    !changedModel(Action.MoveDiagram({ diagramId: diagram.id, towards }))
  ) {
    return false;
  }
  const { diagrams } = modelStore.getState().present;
  announce((t) =>
    t('canvas.diagram-moved', {
      title: quotedTitle(diagram, t),
      place: diagrams.findIndex(({ id }) => id === diagram.id) + 1,
      count: diagrams.length,
    }),
  );
  return true;
}

/** What deleting the diagram on screen takes out of the model with it. */
export function activeDiagramHolds(state: State): {
  readonly elements: number;
  readonly threats: number;
} {
  const leaving = leavingWithDiagram(state);
  return {
    elements: leaving.length,
    threats: removalCascade(state.present, leaving).threats,
  };
}

/**
 * Deletes the diagram on screen as one undo step, with the elements drawn on
 * it alone, and says what went. The model keeps its last diagram. Undo brings
 * the diagram back on screen, since the state goes on naming it.
 */
export function deleteActiveDiagram(): boolean {
  const state = modelStore.getState();
  const diagram = activeDiagram(state);
  if (diagram === undefined || !severalDiagrams(state)) {
    return false;
  }
  const leaving = leavingWithDiagram(state);
  const removed = removedSubject(state, leaving);
  const cascade = removalCascade(state.present, leaving);
  if (
    !changedModel(
      Action.DeleteDiagram({
        diagramId: diagram.id,
        decimals: commandDecimals,
      }),
    )
  ) {
    return false;
  }
  announce((t) =>
    sentences(
      t('canvas.diagram-removed', { title: quotedTitle(diagram, t) }),
      leaving.length === 0 ? '' : describeRemoval(t, removed, cascade),
    ),
  );
  return true;
}

function leavingWithDiagram(state: State): readonly ElementId[] {
  const diagramId = activeDiagramId(state);
  return diagramId === undefined
    ? []
    : everyDeletionOn(state.present, diagramId).flatMap(
        ({ elementId, fromModel }) => (fromModel ? [elementId] : []),
      );
}

let renaming: DiagramId | undefined;

const renamingStore = externalStore(() => renaming);

/** Opens the title of the diagram on screen in the switcher's field. */
export function beginRenamingDiagram(): void {
  setRenaming(activeDiagramId(modelStore.getState()));
}

/** Closes the switcher's title field, committed or not. */
export function endRenamingDiagram(): void {
  setRenaming(undefined);
}

/** Identifies the diagram being edited so the field closes when another diagram appears. */
export function useDiagramRenaming(): DiagramId | undefined {
  return renamingStore.use();
}

/** Puts the switcher back to its button, for specs. */
export function resetDiagramRenaming(): void {
  setRenaming(undefined);
}

function say(
  message:
    | 'canvas.diagram-shown'
    | 'canvas.diagram-added'
    | 'canvas.diagram-renamed',
  diagram: Pick<Diagram, 'title'>,
  announcer: Announcer = announce,
): void {
  announcer((t) => t(message, { title: quotedTitle(diagram, t) }));
}

function quotedTitle(diagram: Pick<Diagram, 'title'>, t: Speaker): string {
  return excerpt(diagramTitle(diagram.title, t), nameQuoteLength);
}

function setRenaming(next: DiagramId | undefined): void {
  if (renaming === next) {
    return;
  }
  renaming = next;
  renamingStore.notify();
}

function nextWholeNumber(
  diagrams: readonly { readonly id: string }[],
): DiagramId {
  const numbers = diagrams.flatMap(({ id }) =>
    /^\d+$/u.test(id) && Number.isSafeInteger(Number(id)) ? [Number(id)] : [],
  );
  return diagramIdSchema.parse(String(Math.max(0, ...numbers) + 1));
}
