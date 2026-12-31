import { drawnAlike } from '@saerskriven/canvas';
import type { Diagram, DiagramId, Model } from '@saerskriven/model';
import { diagramTitle } from '../messages/diagram-title.js';
import { stepHistory } from '../panel/panel-focus.js';
import { Action } from '../store/actions.js';
import { activeDiagramId, holdsDiagram } from '../store/selectors.js';
import { dispatch, modelStore } from '../store/store.js';
import { announce, announceDrawn } from './announcements.js';

/**
 * Undoes or redoes one step and says so. Where the step changed how other
 * diagrams are drawn and left the one on screen as it was, a drawn line names
 * them, since the screen alone would read as nothing done.
 */
export function stepThrough(step: 'undo' | 'redo'): void {
  const before = modelStore.getState();
  stepHistory(() => {
    dispatch(step === 'undo' ? Action.Undo() : Action.Redo());
  });
  const after = modelStore.getState();
  if (after.present === before.present) {
    return;
  }
  const elsewhere = redrawnElsewhere(
    before.present,
    after.present,
    activeDiagramId(before),
  );
  if (elsewhere.length === 0) {
    announce((t) => t(`canvas.${step}-done`));
    return;
  }
  announceDrawn((t) =>
    t(`canvas.${step}-done-on`, {
      diagrams: elsewhere.map(({ title }) => diagramTitle(title, t)),
    }),
  );
}

/**
 * The diagrams of both models that are not drawn alike in them, where the one
 * `shown` names is, and none where that one changed or is in one of them alone.
 */
export function redrawnElsewhere(
  before: Model,
  after: Model,
  shown: DiagramId | undefined,
): readonly Diagram[] {
  const redrawn = (id: DiagramId): boolean => {
    const was = before.diagrams.find((diagram) => diagram.id === id);
    const is = after.diagrams.find((diagram) => diagram.id === id);
    return (
      was !== undefined &&
      is !== undefined &&
      !drawnAlike(
        { diagram: was, model: before },
        { diagram: is, model: after },
      )
    );
  };
  return shown === undefined ||
    !holdsDiagram(before, shown) ||
    !holdsDiagram(after, shown) ||
    redrawn(shown)
    ? []
    : after.diagrams.filter(({ id }) => id !== shown && redrawn(id));
}
