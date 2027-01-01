import { emptyModel, type ElementId } from '@saerskriven/model';
import { elementId } from '@saerskriven/model/fixtures';
import { Action } from './actions.js';
import { reduce } from './reducer.js';
import {
  activeDiagram,
  activeDiagramId,
  canRedo,
  canUndo,
  isDirty,
  modelAsOpened,
  selectedElement,
  selectedElementRecords,
  selectedElements,
  selectionAccent,
  severalDiagrams,
  showingPlaceholder,
  windowTitle,
} from './selectors.js';
import { initialState } from './state.js';
import {
  actorElement,
  addedProcess,
  mainDiagram,
  nativeSource,
  newNote,
  newProcess,
  processElement,
  sampleModel,
  secondDiagram,
  twoDiagramModel,
  placeholderModel,
} from './store.fixtures.js';

const start = initialState(sampleModel);

const edited = reduce(start, addedProcess);

describe('selectors', () => {
  it('reads unsaved work off identity, so an undo to the saved model clears it', () => {
    expect(isDirty(start)).toBe(false);
    expect(isDirty(edited)).toBe(true);
    expect(isDirty(reduce(edited, Action.Undo()))).toBe(false);
  });

  it('offers undo and redo only where there is a model to move to', () => {
    expect(canUndo(start)).toBe(false);
    expect(canRedo(start)).toBe(false);
    expect(canUndo(edited)).toBe(true);
    expect(canRedo(reduce(edited, Action.Undo()))).toBe(true);
  });

  it('reads the model as it arrived, and nothing at all once the history has moved', () => {
    expect(modelAsOpened(start)).toBe(sampleModel);
    expect(modelAsOpened(edited)).toBeUndefined();
    expect(modelAsOpened(reduce(edited, Action.Undo()))).toBeUndefined();
  });

  it('holds the model a save leaves alone, so a save does not fit the view again', () => {
    const saved = reduce(
      start,
      Action.Saved({
        model: sampleModel,
        name: 'model.yaml',
        source: nativeSource,
      }),
    );

    expect(modelAsOpened(saved)).toBe(sampleModel);
  });

  it('reads a newly opened model, so a second open fits the view again', () => {
    const opened = reduce(
      edited,
      Action.Opened({
        model: sampleModel,
        name: 'other.yaml',
        source: nativeSource,
        divergences: [],
      }),
    );

    expect(modelAsOpened(opened)).toBe(sampleModel);
  });

  it('shows the first diagram until one is chosen, and none in a model that holds none', () => {
    expect(activeDiagramId(start)).toBe(mainDiagram);
    expect(activeDiagramId(initialState(emptyModel))).toBeUndefined();
    expect(severalDiagrams(start)).toBe(false);
  });

  it('shows the diagram chosen while the model holds it, and the first again once it does not', () => {
    const chosen = {
      ...initialState(twoDiagramModel),
      activeDiagram: secondDiagram,
    };
    expect(severalDiagrams(chosen)).toBe(true);
    expect(activeDiagram(chosen)?.title).toBe('Second');
    expect(activeDiagramId({ ...chosen, present: sampleModel })).toBe(
      mainDiagram,
    );
  });

  it('reads one selected element and keeps the full selection', () => {
    const one = reduce(start, Action.Select({ elementIds: [actorElement] }));
    const several = reduce(
      one,
      Action.Select({ elementIds: [actorElement, processElement] }),
    );

    expect(selectedElement(one)).toBe(actorElement);
    expect(selectedElements(several)).toEqual([actorElement, processElement]);
    expect(selectedElement(several)).toBeUndefined();
  });
});

describe('showingPlaceholder', () => {
  const opening = initialState(placeholderModel);

  const opened = Action.Opened({
    model: sampleModel,
    name: 'other.yaml',
    source: nativeSource,
    divergences: [],
  });

  const saved = Action.Saved({
    model: placeholderModel,
    name: 'model.yaml',
    source: nativeSource,
  });

  const added = Action.AddElement({
    diagramId: placeholderModel.diagrams[0].id,
    element: newProcess('process-added', 'Added'),
    decimals: undefined,
  });

  it('holds while nothing has happened to the model the studio opens on', () => {
    expect(showingPlaceholder(opening)).toBe(true);
  });

  it('is over at the first edit, and stays over once that edit is undone', () => {
    const drawn = reduce(opening, added);

    expect(showingPlaceholder(drawn)).toBe(false);
    expect(showingPlaceholder(reduce(drawn, Action.Undo()))).toBe(false);
  });

  it('is over once the model lives in a file, opened or saved into one', () => {
    expect(showingPlaceholder(reduce(opening, opened))).toBe(false);
    expect(showingPlaceholder(reduce(opening, saved))).toBe(false);
  });

  it('was never showing for a model that arrived any other way', () => {
    expect(showingPlaceholder(start)).toBe(false);
  });

  it('comes back once the model is closed back to the one the studio opens on', () => {
    const closed = reduce(
      reduce(reduce(opening, added), saved),
      Action.Closed({ locale: 'en-CA' }),
    );

    expect(showingPlaceholder(closed)).toBe(true);
    expect(
      showingPlaceholder(reduce(opening, Action.Closed({ locale: 'sv' }))),
    ).toBe(true);
  });
});

describe('windowTitle', () => {
  it('gives a model with no file a non-empty title', () => {
    expect(
      windowTitle(initialState(placeholderModel), 'Untitled').trim(),
    ).not.toBe('');
  });

  it('says the file once the model lives in one, opened or saved', () => {
    const opened = reduce(
      start,
      Action.Opened({
        model: sampleModel,
        name: 'other.yaml',
        source: nativeSource,
        divergences: [],
      }),
    );
    const saved = reduce(
      start,
      Action.Saved({
        model: sampleModel,
        name: 'model.yaml',
        source: nativeSource,
      }),
    );

    expect(windowTitle(opened, 'Untitled')).toContain('other.yaml');
    expect(windowTitle(saved, 'Untitled')).toContain('model.yaml');
    expect(windowTitle(opened, 'Untitled')).not.toBe(
      windowTitle(saved, 'Untitled'),
    );
  });
});

describe('the accent of the selection', () => {
  const note = newNote('note-plain', 'Plain');
  const noted = reduce(
    start,
    Action.AddElement({
      diagramId: mainDiagram,
      element: note,
      decimals: undefined,
    }),
  );
  const accented = reduce(
    noted,
    Action.SetAccent({
      diagramId: mainDiagram,
      elementIds: [actorElement],
      accent: 's3',
    }),
  );
  const accentedNote = reduce(
    accented,
    Action.SetAccent({
      diagramId: mainDiagram,
      elementIds: [note.id],
      accent: 's3',
    }),
  );
  const selecting = (state: typeof start, ...elementIds: ElementId[]) =>
    reduce(state, Action.Select({ elementIds }));

  it.each([
    ['nothing selected', selecting(accented), 'inactive'],
    ['a note holding none', selecting(accented, note.id), 'none'],
    ['an element holding none', selecting(accented, processElement), 'none'],
    ['an element holding a key', selecting(accented, actorElement), 's3'],
    [
      'a note holding the key of the element beside it',
      selecting(accentedNote, note.id, actorElement),
      's3',
    ],
    [
      'a key beside a note holding none',
      selecting(accented, note.id, actorElement),
      'mixed',
    ],
    [
      'a key beside an element holding none',
      selecting(accented, actorElement, processElement),
      'mixed',
    ],
  ] as const)('is read over %s', (_, state, expected) => {
    expect(selectionAccent(state)).toBe(expected);
  });

  it('is asked of every selected element the model holds, a note included, in selection order', () => {
    expect(
      selectedElementRecords(
        selecting(
          accented,
          processElement,
          note.id,
          elementId('element-ghost'),
          actorElement,
        ),
      ).map((element) => element.id),
    ).toEqual([processElement, note.id, actorElement]);
  });
});
