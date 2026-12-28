import type { Model } from '@saerskriven/model';
import { Action } from '../store/actions.js';
import { initialState } from '../store/state.js';
import {
  mainDiagram,
  otherElement,
  processElement,
  secondDiagram,
  twoDiagramModel,
} from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import { currentAnnouncement, resetAnnouncements } from './announcements.js';
import { redrawnElsewhere, stepThrough } from './history.js';

const show = (diagram: typeof mainDiagram): void => {
  dispatch(Action.SelectDiagram({ diagramId: diagram }));
};

const line = (): string | undefined => currentAnnouncement().line;

const renamed = (elementId: typeof processElement, name: string): void => {
  dispatch(Action.RenameElement({ elementId, name }));
};

beforeEach(() => {
  modelStore.setState(initialState(twoDiagramModel), true);
  resetAnnouncements();
});

const after = (change: () => void): Model => {
  change();
  return modelStore.getState().present;
};

describe('stepThrough', () => {
  it('names the diagram an undo and a redo redrew while another is on screen', () => {
    renamed(processElement, 'Renamed');
    show(secondDiagram);

    stepThrough('undo');
    expect(line()).toContain('Main');
    expect(line()).not.toContain('Second');

    stepThrough('redo');
    expect(line()).toContain('Main');
  });

  it('draws nothing where the diagram on screen changes', () => {
    renamed(processElement, 'Renamed');
    stepThrough('undo');

    expect(currentAnnouncement().message).not.toBe('');
    expect(line()).toBeUndefined();
  });

  it('draws nothing for a change no diagram shows', () => {
    dispatch(Action.SetModelMetadata({ change: { owner: 'Someone' } }));
    stepThrough('undo');

    expect(currentAnnouncement().message).not.toBe('');
    expect(line()).toBeUndefined();
  });

  it('says nothing with nothing to undo', () => {
    stepThrough('undo');

    expect(currentAnnouncement().message).toBe('');
  });
});

describe('redrawnElsewhere', () => {
  it('names no diagram only one of the models holds', () => {
    const { diagrams } = twoDiagramModel;
    const without = { ...twoDiagramModel, diagrams: diagrams.slice(0, 1) };

    expect(redrawnElsewhere(without, twoDiagramModel, mainDiagram)).toEqual([]);
    expect(redrawnElsewhere(twoDiagramModel, without, secondDiagram)).toEqual(
      [],
    );
  });

  it('reads what is drawn, so a description changes no diagram', () => {
    const next = after(() => {
      dispatch(
        Action.SetElementDetails({
          elementId: otherElement,
          change: { description: 'Undrawn.' },
        }),
      );
    });

    expect(next).not.toBe(twoDiagramModel);
    expect(redrawnElsewhere(twoDiagramModel, next, mainDiagram)).toEqual([]);
  });
});
