import { ReadFailure } from '@saerskriven/formats';
import {
  addElement,
  diagramsOf,
  emptyModel,
  OperationFailure,
  type DiagramId,
  type ElementDetailsChange,
  type ElementId,
} from '@saerskriven/model';
import {
  assumptionId,
  diagramId,
  elementId,
  mitigationId,
  sharedModel,
  softHyphen,
  threatId,
} from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import { Action } from './actions.js';
import { reduce } from './reducer.js';
import { activeDiagramId, drawnElementById } from './selectors.js';
import {
  FileLifecycle,
  StudioFailure,
  initialState,
  type State,
} from './state.js';
import {
  actorElement,
  addedProcess,
  firstAssumption,
  firstMitigation,
  firstThreat,
  foreignSource,
  mainDiagram,
  nativeSource,
  newNote,
  newProcess,
  otherElement,
  processElement,
  recordedModel,
  sampleModel,
  sampleThreat,
  secondDiagram,
  secondThreat,
  twoDiagramModel,
  placeholderModel,
} from './store.fixtures.js';

const start = initialState(sampleModel);
const placeholderDiagram = placeholderModel.diagrams[0].id;
const recordedStart = initialState(recordedModel);
const [heldMitigation] = recordedModel.mitigations;
const [heldAssumption] = recordedModel.assumptions;
const noteElement = elementId('note-editable');
const noteModel = Result.getOrThrow(
  addElement(sampleModel, mainDiagram, newNote(noteElement, 'Draft note')),
);
const noteStart = initialState(noteModel);
const boundaryElement = elementId('boundary-edge');
const boundaryStart = initialState(
  reduce(
    start,
    Action.AddElement({
      diagramId: mainDiagram,
      element: {
        kind: 'trust-boundary',
        id: boundaryElement,
        name: 'Edge',
        description: '',
        outOfScope: false,
        reasonOutOfScope: '',
        shape: {
          kind: 'box',
          position: { x: -20, y: -20 },
          size: { width: 360, height: 100 },
        },
      },
      decimals: undefined,
    }),
  ).present,
);
type StudioActionTag =
  | 'Undo'
  | 'Redo'
  | 'SelectDiagram'
  | 'Select'
  | 'ShowModelPanel'
  | 'HideModelPanel'
  | 'InlineEditing'
  | 'Imported'
  | 'Opened'
  | 'Saved'
  | 'Converted'
  | 'Closed'
  | 'Followed'
  | 'Joined'
  | 'ReadFailed'
  | 'OpenRefused'
  | 'SaveRefused'
  | 'RecentFileGone'
  | 'DismissFailure';

type ModelActionTag = Exclude<Action['_tag'], StudioActionTag>;

type ActionsByTag<Tag extends Action['_tag']> = {
  readonly [T in Tag]: Extract<Action, { readonly _tag: T }>;
};

const applied: ActionsByTag<ModelActionTag> = {
  SetElementProperties: Action.SetElementProperties({
    elementId: processElement,
    properties: { kind: 'process', isWebApplication: true },
  }),
  SetElementDetails: Action.SetElementDetails({
    elementId: processElement,
    change: { description: 'Edits the models.' },
  }),
  SetAccent: Action.SetAccent({
    diagramId: mainDiagram,
    elementIds: [processElement, actorElement],
    accent: 's2',
  }),
  AddDiagram: Action.AddDiagram({
    diagram: { id: secondDiagram, title: 'Second' },
  }),
  RenameDiagram: Action.RenameDiagram({
    diagramId: mainDiagram,
    title: 'Retitled',
  }),
  MoveDiagram: Action.MoveDiagram({
    diagramId: secondDiagram,
    towards: 'start',
  }),
  DeleteDiagram: Action.DeleteDiagram({
    diagramId: mainDiagram,
    decimals: 3,
  }),
  PlaceElements: Action.PlaceElements({
    diagramId: mainDiagram,
    placements: [
      {
        element: otherElement,
        position: { x: 400, y: 200 },
        size: { width: 120, height: 60 },
      },
    ],
    decimals: 3,
  }),
  MergeElements: Action.MergeElements({
    elementId: otherElement,
    intoId: actorElement,
  }),
  InsertFragment: Action.InsertFragment({
    diagramId: mainDiagram,
    fragment: placeholderModel,
  }),
  ArrangeElements: Action.ArrangeElements({
    diagramId: mainDiagram,
    moves: [{ elementId: processElement, offset: { x: 10, y: 20 } }],
    decimals: 3,
  }),
  ReconnectFlow: Action.ReconnectFlow({
    diagramId: placeholderDiagram,
    elementId: elementId('placeholder-flow'),
    side: 'source',
    endpointId: elementId('extra-actor'),
  }),
  AddElement: addedProcess,
  RemoveElements: Action.RemoveElements({
    elementIds: [actorElement, processElement],
    decimals: 3,
  }),
  DeleteFromDiagram: Action.DeleteFromDiagram({
    diagramId: mainDiagram,
    elementIds: [actorElement, processElement],
    decimals: 3,
  }),
  MoveElement: Action.MoveElement({
    diagramId: mainDiagram,
    elementId: processElement,
    offset: { x: 10, y: -5 },
    decimals: 1,
  }),
  MoveElements: Action.MoveElements({
    diagramId: mainDiagram,
    elementIds: [actorElement, processElement],
    offset: { x: 10, y: -5 },
    decimals: 1,
  }),
  ResizeElement: Action.ResizeElement({
    diagramId: mainDiagram,
    elementId: processElement,
    offset: { x: -10, y: -5 },
    size: { width: 200, height: 90 },
    decimals: 1,
  }),
  RenameElement: Action.RenameElement({
    elementId: processElement,
    name: 'Renamed',
  }),
  EditNote: Action.EditNote({
    elementId: noteElement,
    text: 'Edited note',
  }),
  SetFlowWaypoints: Action.SetFlowWaypoints({
    diagramId: placeholderDiagram,
    elementId: elementId('placeholder-flow'),
    waypoints: [{ x: 200, y: 100 }],
    decimals: 1,
  }),
  SetFlowDirection: Action.SetFlowDirection({
    elementId: elementId('placeholder-flow'),
    bidirectional: true,
  }),
  SetFlowEndPosition: Action.SetFlowEndPosition({
    diagramId: placeholderDiagram,
    elementId: elementId('placeholder-flow'),
    side: 'target',
    position: { x: 400, y: 200 },
    decimals: 3,
  }),
  SetAwayEndPosition: Action.SetAwayEndPosition({
    diagramId: diagramId('overview'),
    elementId: elementId('charge'),
    side: 'target',
    position: { x: 700, y: 260 },
    decimals: 1,
  }),
  ReverseFlow: Action.ReverseFlow({ elementId: elementId('placeholder-flow') }),
  SetBoundaryShape: Action.SetBoundaryShape({
    diagramId: mainDiagram,
    elementId: boundaryElement,
    shape: {
      kind: 'curve',
      waypoints: [
        { x: -20, y: 80 },
        { x: 160, y: -20 },
        { x: 340, y: 80 },
      ],
    },
    decimals: 3,
  }),
  AddThreat: Action.AddThreat({
    threat: { ...sampleThreat, id: threatId('threat-added'), number: 2 },
  }),
  RemoveThreat: Action.RemoveThreat({ threatId: firstThreat }),
  ReplaceThreat: Action.ReplaceThreat({
    threat: { ...sampleThreat, title: 'Retitled' },
  }),
  AttachThreat: Action.AttachThreat({
    threatId: firstThreat,
    elementId: processElement,
  }),
  DetachThreat: Action.DetachThreat({
    threatId: firstThreat,
    elementId: actorElement,
  }),
  LinkThreatToModel: Action.LinkThreatToModel({ threatId: firstThreat }),
  UnlinkThreatFromModel: Action.UnlinkThreatFromModel({
    threatId: firstThreat,
  }),
  AddMitigation: Action.AddMitigation({
    mitigation: {
      ...heldMitigation,
      id: mitigationId('mitigation-added'),
      threats: [secondThreat],
    },
  }),
  ReplaceMitigation: Action.ReplaceMitigation({
    mitigation: { ...heldMitigation, title: 'Signed session tokens' },
  }),
  LinkMitigation: Action.LinkMitigation({
    mitigationId: firstMitigation,
    threatId: secondThreat,
  }),
  UnlinkMitigation: Action.UnlinkMitigation({
    mitigationId: firstMitigation,
    threatId: firstThreat,
  }),
  SetMitigationStatus: Action.SetMitigationStatus({
    mitigationId: firstMitigation,
    status: 'implemented',
  }),
  AddAssumption: Action.AddAssumption({
    assumption: {
      ...heldAssumption,
      id: assumptionId('assumption-added'),
      threats: [secondThreat],
    },
  }),
  ReplaceAssumption: Action.ReplaceAssumption({
    assumption: { ...heldAssumption, prose: 'Every reader is signed in.' },
  }),
  LinkAssumption: Action.LinkAssumption({
    assumptionId: firstAssumption,
    threatId: secondThreat,
  }),
  UnlinkAssumption: Action.UnlinkAssumption({
    assumptionId: firstAssumption,
    threatId: firstThreat,
  }),
  SetAssumptionStatus: Action.SetAssumptionStatus({
    assumptionId: firstAssumption,
    status: 'invalidated',
  }),
  LinkAssumptionToElement: Action.LinkAssumptionToElement({
    assumptionId: firstAssumption,
    elementId: processElement,
  }),
  UnlinkAssumptionFromElement: Action.UnlinkAssumptionFromElement({
    assumptionId: firstAssumption,
    elementId: processElement,
  }),
  LinkAssumptionToModel: Action.LinkAssumptionToModel({
    assumptionId: firstAssumption,
  }),
  UnlinkAssumptionFromModel: Action.UnlinkAssumptionFromModel({
    assumptionId: firstAssumption,
  }),
  SetModelMetadata: Action.SetModelMetadata({
    change: { title: 'Retitled model' },
  }),
};

const refused: ActionsByTag<ModelActionTag> = {
  SetElementProperties: Action.SetElementProperties({
    elementId: processElement,
    properties: { kind: 'actor', providesAuthentication: true },
  }),
  SetElementDetails: Action.SetElementDetails({
    elementId: elementId('element-missing'),
    change: { outOfScope: true },
  }),
  SetAccent: Action.SetAccent({
    diagramId: mainDiagram,
    elementIds: [processElement, elementId('element-missing')],
    accent: 's2',
  }),
  AddDiagram: Action.AddDiagram({
    diagram: { id: mainDiagram, title: 'Again' },
  }),
  RenameDiagram: Action.RenameDiagram({
    diagramId: diagramId('diagram-missing'),
    title: 'Retitled',
  }),
  MoveDiagram: Action.MoveDiagram({
    diagramId: diagramId('diagram-missing'),
    towards: 'end',
  }),
  DeleteDiagram: Action.DeleteDiagram({
    diagramId: diagramId('diagram-missing'),
    decimals: undefined,
  }),
  PlaceElements: Action.PlaceElements({
    diagramId: mainDiagram,
    placements: [
      {
        element: actorElement,
        position: { x: 400, y: 200 },
        size: { width: 120, height: 60 },
      },
    ],
    decimals: undefined,
  }),
  MergeElements: Action.MergeElements({
    elementId: processElement,
    intoId: actorElement,
  }),
  InsertFragment: Action.InsertFragment({
    diagramId: mainDiagram,
    fragment: sampleModel,
  }),
  ArrangeElements: Action.ArrangeElements({
    diagramId: mainDiagram,
    moves: [
      { elementId: processElement, offset: { x: 10, y: 20 } },
      { elementId: elementId('missing'), offset: { x: 10, y: 20 } },
    ],
    decimals: undefined,
  }),
  ReconnectFlow: Action.ReconnectFlow({
    diagramId: mainDiagram,
    elementId: processElement,
    side: 'source',
    endpointId: actorElement,
  }),
  AddElement: Action.AddElement({
    diagramId: diagramId('diagram-missing'),
    element: newProcess('process-refused', 'Refused'),
    decimals: undefined,
  }),
  RemoveElements: Action.RemoveElements({
    elementIds: [processElement, elementId('element-missing')],
    decimals: undefined,
  }),
  DeleteFromDiagram: Action.DeleteFromDiagram({
    diagramId: diagramId('diagram-missing'),
    elementIds: [processElement],
    decimals: undefined,
  }),
  MoveElement: Action.MoveElement({
    diagramId: mainDiagram,
    elementId: elementId('element-missing'),
    offset: { x: 1, y: 1 },
    decimals: undefined,
  }),
  MoveElements: Action.MoveElements({
    diagramId: mainDiagram,
    elementIds: [processElement, elementId('element-missing')],
    offset: { x: 1, y: 1 },
    decimals: undefined,
  }),
  ResizeElement: Action.ResizeElement({
    diagramId: mainDiagram,
    elementId: elementId('element-missing'),
    offset: { x: 0, y: 0 },
    size: { width: 10, height: 10 },
    decimals: undefined,
  }),
  RenameElement: Action.RenameElement({
    elementId: processElement,
    name: '',
  }),
  EditNote: Action.EditNote({
    elementId: processElement,
    text: 'Not a note',
  }),
  SetFlowWaypoints: Action.SetFlowWaypoints({
    diagramId: mainDiagram,
    elementId: processElement,
    waypoints: [],
    decimals: undefined,
  }),
  SetFlowDirection: Action.SetFlowDirection({
    elementId: processElement,
    bidirectional: true,
  }),
  SetFlowEndPosition: Action.SetFlowEndPosition({
    diagramId: mainDiagram,
    elementId: processElement,
    side: 'source',
    position: { x: 0, y: 0 },
    decimals: undefined,
  }),
  SetAwayEndPosition: Action.SetAwayEndPosition({
    diagramId: mainDiagram,
    elementId: processElement,
    side: 'source',
    position: { x: 0, y: 0 },
    decimals: undefined,
  }),
  ReverseFlow: Action.ReverseFlow({ elementId: processElement }),
  SetBoundaryShape: Action.SetBoundaryShape({
    diagramId: mainDiagram,
    elementId: processElement,
    shape: {
      kind: 'box',
      position: { x: 0, y: 0 },
      size: { width: 10, height: 10 },
    },
    decimals: undefined,
  }),
  AddThreat: Action.AddThreat({
    threat: { ...sampleThreat, id: threatId('threat-reused'), number: 1 },
  }),
  RemoveThreat: Action.RemoveThreat({ threatId: threatId('threat-missing') }),
  ReplaceThreat: Action.ReplaceThreat({
    threat: { ...sampleThreat, id: threatId('threat-missing') },
  }),
  AttachThreat: Action.AttachThreat({
    threatId: threatId('threat-missing'),
    elementId: actorElement,
  }),
  DetachThreat: Action.DetachThreat({
    threatId: threatId('threat-missing'),
    elementId: actorElement,
  }),
  LinkThreatToModel: Action.LinkThreatToModel({
    threatId: threatId('threat-missing'),
  }),
  UnlinkThreatFromModel: Action.UnlinkThreatFromModel({
    threatId: threatId('threat-missing'),
  }),
  AddMitigation: Action.AddMitigation({
    mitigation: { ...heldMitigation, threats: [] },
  }),
  ReplaceMitigation: Action.ReplaceMitigation({ mitigation: heldMitigation }),
  LinkMitigation: Action.LinkMitigation({
    mitigationId: firstMitigation,
    threatId: firstThreat,
  }),
  UnlinkMitigation: Action.UnlinkMitigation({
    mitigationId: firstMitigation,
    threatId: firstThreat,
  }),
  SetMitigationStatus: Action.SetMitigationStatus({
    mitigationId: firstMitigation,
    status: 'verified',
  }),
  AddAssumption: Action.AddAssumption({
    assumption: { ...heldAssumption, threats: [] },
  }),
  ReplaceAssumption: Action.ReplaceAssumption({ assumption: heldAssumption }),
  LinkAssumption: Action.LinkAssumption({
    assumptionId: firstAssumption,
    threatId: firstThreat,
  }),
  UnlinkAssumption: Action.UnlinkAssumption({
    assumptionId: firstAssumption,
    threatId: firstThreat,
  }),
  SetAssumptionStatus: Action.SetAssumptionStatus({
    assumptionId: firstAssumption,
    status: 'valid',
  }),
  LinkAssumptionToElement: Action.LinkAssumptionToElement({
    assumptionId: firstAssumption,
    elementId: elementId('element-missing'),
  }),
  UnlinkAssumptionFromElement: Action.UnlinkAssumptionFromElement({
    assumptionId: assumptionId('assumption-missing'),
    elementId: processElement,
  }),
  LinkAssumptionToModel: Action.LinkAssumptionToModel({
    assumptionId: assumptionId('assumption-missing'),
  }),
  UnlinkAssumptionFromModel: Action.UnlinkAssumptionFromModel({
    assumptionId: assumptionId('assumption-missing'),
  }),
  SetModelMetadata: Action.SetModelMetadata({
    change: { description: `Pasted${softHyphen}prose` },
  }),
};

const recordActions = new Set<Action['_tag']>([
  'AddMitigation',
  'ReplaceMitigation',
  'LinkMitigation',
  'UnlinkMitigation',
  'SetMitigationStatus',
  'AddAssumption',
  'ReplaceAssumption',
  'LinkAssumption',
  'UnlinkAssumption',
  'SetAssumptionStatus',
  'LinkAssumptionToModel',
  'LinkAssumptionToElement',
]);

const modelScopedStart = initialState(
  reduce(recordedStart, applied.LinkAssumptionToModel).present,
);

const elementLinkedStart = initialState(
  reduce(recordedStart, applied.LinkAssumptionToElement).present,
);

const modelWideStart = initialState(
  reduce(recordedStart, applied.LinkThreatToModel).present,
);

const withHistory: State = {
  ...start,
  past: [emptyModel],
  future: [emptyModel],
  file: FileLifecycle.Opened({ name: 'model.json', source: foreignSource }),
};

const studioActions: ActionsByTag<StudioActionTag> = {
  Undo: Action.Undo(),
  Redo: Action.Redo(),
  SelectDiagram: Action.SelectDiagram({ diagramId: mainDiagram }),
  Select: Action.Select({ elementIds: [actorElement] }),
  ShowModelPanel: Action.ShowModelPanel(),
  HideModelPanel: Action.HideModelPanel(),
  InlineEditing: Action.InlineEditing({
    editor: { kind: 'name', elementId: actorElement },
  }),
  Opened: Action.Opened({
    model: emptyModel,
    name: 'model.json',
    source: foreignSource,
    divergences: [],
  }),
  Imported: Action.Imported({
    model: emptyModel,
    name: 'imported.yaml',
    format: 'otm',
    divergences: [],
  }),
  Saved: Action.Saved({
    model: sampleModel,
    name: 'model.yaml',
    source: nativeSource,
  }),
  Converted: Action.Converted({ name: 'model.yaml' }),
  Closed: Action.Closed({ locale: 'en-CA' }),
  Followed: Action.Followed({
    state: {
      ...initialState(placeholderModel),
      past: [sampleModel],
      file: FileLifecycle.Opened({ name: 'model.json', source: foreignSource }),
      recoveryCurrent: true,
      opensAnother: true,
      saves: false,
    },
  }),
  Joined: Action.Joined({
    history: { past: [placeholderModel], future: [], saved: placeholderModel },
  }),
  ReadFailed: Action.ReadFailed({
    name: 'model.yaml',
    failure: ReadFailure.MalformedText({ message: 'not YAML' }),
  }),
  OpenRefused: Action.OpenRefused({ reason: 'the browser said no' }),
  SaveRefused: Action.SaveRefused({
    name: 'model.yaml',
    reason: 'the browser said no',
  }),
  RecentFileGone: Action.RecentFileGone({ name: 'moved.yaml' }),
  DismissFailure: Action.DismissFailure(),
};

const purityCases: readonly (readonly [State, Action])[] = [
  ...Object.values(applied).map(
    (action) => [stateFor(action), action] as const,
  ),
  ...Object.values(refused).map((action) => [start, action] as const),
  ...Object.values(studioActions).map(
    (action) => [withHistory, action] as const,
  ),
];

function stateFor(action: Action): State {
  if (Action.$is('ReconnectFlow')(action)) {
    return initialState(
      reduce(
        initialState(placeholderModel),
        Action.AddElement({
          diagramId: placeholderDiagram,
          element: newProcess('extra-actor', 'Extra actor'),
          decimals: undefined,
        }),
      ).present,
    );
  }
  if (
    Action.$is('SetFlowWaypoints')(action) ||
    Action.$is('SetFlowDirection')(action) ||
    Action.$is('SetFlowEndPosition')(action) ||
    Action.$is('ReverseFlow')(action)
  ) {
    return initialState(placeholderModel);
  }
  if (Action.$is('SetBoundaryShape')(action)) {
    return boundaryStart;
  }
  if (Action.$is('SetAwayEndPosition')(action)) {
    return { ...initialState(sharedModel), activeDiagram: action.diagramId };
  }
  if (
    Action.$is('PlaceElements')(action) ||
    Action.$is('MergeElements')(action) ||
    Action.$is('MoveDiagram')(action) ||
    Action.$is('DeleteDiagram')(action)
  ) {
    return initialState(twoDiagramModel);
  }
  if (Action.$is('UnlinkAssumptionFromModel')(action)) {
    return modelScopedStart;
  }
  if (Action.$is('UnlinkAssumptionFromElement')(action)) {
    return elementLinkedStart;
  }
  if (Action.$is('UnlinkThreatFromModel')(action)) {
    return modelWideStart;
  }
  if (recordActions.has(action._tag)) {
    return recordedStart;
  }
  return Action.$is('EditNote')(action) ? noteStart : start;
}

const removedProcess = Action.RemoveElements({
  elementIds: [processElement],
  decimals: 3,
});

describe('purity', () => {
  for (const [state, action] of purityCases) {
    it(`leaves the state it was handed untouched while reducing ${action._tag}`, () => {
      const before = structuredClone(state);
      reduce(state, action);
      expect(state).toStrictEqual(before);
    });
  }
});

describe('a model operation', () => {
  for (const action of Object.values(applied)) {
    it(`pushes the model ${action._tag} replaced onto the past, and round-trips it through undo and redo`, () => {
      const before = stateFor(action);
      const edited = reduce(before, action);
      expect(edited.present).not.toBe(before.present);
      expect(edited.past).toHaveLength(1);
      expect(edited.past.at(0)).toBe(before.present);
      expect(edited.future).toEqual([]);
      expect(edited.lastFailure).toBeUndefined();
      const undone = reduce(edited, Action.Undo());
      expect(undone.present).toBe(before.present);
      expect(undone.past).toEqual([]);
      const redone = reduce(undone, Action.Redo());
      expect(redone.present).toBe(edited.present);
      expect(reduce(redone, Action.Undo()).present).toBe(before.present);
    });
  }
});

describe('an operation the model refuses', () => {
  for (const action of Object.values(refused)) {
    it(`leaves the model and both stacks alone and records why ${action._tag} failed`, () => {
      const next = reduce(start, action);
      expect(next.present).toBe(start.present);
      expect(next.past).toEqual([]);
      expect(next.future).toEqual([]);
      expect(next.lastFailure?._tag).toBe('Operation');
    });
  }

  it('clears the failure on the next edit that lands', () => {
    const stuck = reduce(start, refused.AddElement);
    expect(reduce(stuck, applied.AddElement).lastFailure).toBeUndefined();
  });
});

describe('placing elements the model already holds', () => {
  const two = initialState(twoDiagramModel);

  it('puts each on the diagram it names beside its other placements', () => {
    const placed = reduce(two, applied.PlaceElements);
    expect(
      diagramsOf(placed.present, otherElement).map(({ id }) => id),
    ).toEqual([mainDiagram, secondDiagram]);
    expect(placed.present.elements).toBe(two.present.elements);
  });

  it('places none of them where the diagram refuses one', () => {
    const next = reduce(
      two,
      Action.PlaceElements({
        diagramId: mainDiagram,
        decimals: 3,
        placements: [
          ...applied.PlaceElements.placements,
          ...refused.PlaceElements.placements,
        ],
      }),
    );
    expect(next.present).toBe(two.present);
    expect(next.past).toEqual([]);
    expect(next.lastFailure).toMatchObject({
      failure: { _tag: 'ElementAlreadyOnDiagram', elementId: actorElement },
    });
  });
});

const following = (
  tab: State,
  { present, past, future, saved, file, recoveryCurrent }: State,
): State =>
  reduce(
    tab,
    Action.Followed({
      state: {
        present,
        past,
        future,
        saved,
        file,
        recoveryCurrent,
        opensAnother: false,
        saves: false,
      },
    }),
  );

describe('moving a diagram', () => {
  const twoStart = initialState(twoDiagramModel);
  const moved = reduce(
    twoStart,
    Action.MoveDiagram({ diagramId: mainDiagram, towards: 'end' }),
  );

  it('keeps the diagram on screen there, also where none was chosen before', () => {
    expect(twoStart.activeDiagram).toBeUndefined();
    expect(moved.present.diagrams.map(({ id }) => id)).toEqual([
      secondDiagram,
      mainDiagram,
    ]);
    expect(activeDiagramId(moved)).toBe(mainDiagram);
    expect(activeDiagramId(reduce(moved, Action.Undo()))).toBe(mainDiagram);
  });

  it('keeps the diagram a delete left on screen', () => {
    const third = diagramId('diagram-third');
    const deleted = [
      Action.AddDiagram({ diagram: { id: third, title: 'Third' } }),
      Action.DeleteDiagram({ diagramId: third, decimals: undefined }),
    ].reduce(reduce, twoStart);
    expect(activeDiagramId(deleted)).toBe(mainDiagram);
    const next = reduce(
      deleted,
      Action.MoveDiagram({ diagramId: mainDiagram, towards: 'end' }),
    );
    expect(activeDiagramId(next)).toBe(mainDiagram);
    expect(activeDiagramId(following(deleted, next))).toBe(mainDiagram);
  });

  it('keeps the diagram on screen, and the selection on it, in another tab that follows the move', () => {
    const selecting = reduce(
      twoStart,
      Action.Select({ elementIds: [actorElement] }),
    );
    const followed = following(selecting, moved);
    expect(activeDiagramId(followed)).toBe(mainDiagram);
    expect(followed.selection).toEqual([actorElement]);
  });
});

describe('deleting a diagram', () => {
  const twoStart = initialState(twoDiagramModel);

  it('takes what it alone draws out of the model, in one undo step', () => {
    const next = reduce(twoStart, applied.DeleteDiagram);
    expect(next.present.diagrams.map(({ id }) => id)).toEqual([secondDiagram]);
    expect(next.present.elements.map(({ id }) => id)).toEqual([otherElement]);
    expect(next.present.threats).toEqual([]);
    expect(next.past).toEqual([twoStart.present]);
  });

  it('keeps an element another diagram draws, with its threats', () => {
    const placed = reduce(
      twoStart,
      Action.PlaceElements({
        diagramId: secondDiagram,
        placements: [
          {
            element: actorElement,
            position: { x: 400, y: 0 },
            size: { width: 120, height: 60 },
          },
        ],
        decimals: undefined,
      }),
    );
    const next = reduce(placed, applied.DeleteDiagram);
    expect(next.lastFailure).toBeUndefined();
    expect(new Set(next.present.elements.map(({ id }) => id))).toEqual(
      new Set([otherElement, actorElement]),
    );
    expect(next.present.threats).toEqual([sampleThreat]);
  });

  it('drops the selection with it, shows the first diagram left, and shows it again on undo', () => {
    const selected = reduce(
      reduce(twoStart, show(secondDiagram)),
      Action.Select({ elementIds: [otherElement] }),
    );
    const next = reduce(
      selected,
      Action.DeleteDiagram({ diagramId: secondDiagram, decimals: 3 }),
    );
    expect(next.selection).toEqual([]);
    expect(activeDiagramId(next)).toBe(mainDiagram);
    expect(activeDiagramId(reduce(next, Action.Undo()))).toBe(secondDiagram);
  });
});

describe('merging two elements', () => {
  const merging = applied.MergeElements;

  it('keeps one element on both diagrams, in one undo step that restores the other', () => {
    const before: State = {
      ...initialState(twoDiagramModel),
      activeDiagram: secondDiagram,
      selection: [otherElement],
      inlineEditor: { kind: 'name', elementId: otherElement },
    };
    const merged = reduce(before, merging);
    expect(
      diagramsOf(merged.present, actorElement).map(({ id }) => id),
    ).toEqual([mainDiagram, secondDiagram]);
    expect(merged.present.elements.map(({ id }) => id)).not.toContain(
      otherElement,
    );
    expect(merged.selection).toEqual([]);
    expect(merged.inlineEditor).toBeUndefined();
    expect(merged.past).toEqual([before.present]);

    expect(reduce(merged, Action.Undo()).present).toBe(before.present);
  });

  it('drops the placement on a diagram that places both, and an undo brings it back', () => {
    const both = reduce(initialState(twoDiagramModel), applied.PlaceElements);
    const merged = reduce(both, merging);
    expect(
      merged.present.diagrams[0].placements.map(({ element }) => element),
    ).not.toContain(otherElement);
    expect(merged.past).toHaveLength(2);

    const undone = reduce(merged, Action.Undo());
    expect(undone.present).toBe(both.present);
    expect(
      undone.present.diagrams[0].placements.map(({ element }) => element),
    ).toContain(otherElement);
  });

  it('records the refusal of two kinds and leaves the model as it was', () => {
    const next = reduce(start, refused.MergeElements);
    expect(next.present).toBe(start.present);
    expect(next.lastFailure).toMatchObject({
      failure: {
        _tag: 'MergeKindsDiffer',
        elementKind: 'process',
        intoKind: 'actor',
      },
    });
  });
});

describe('an edit that names its decimals', () => {
  const flow = elementId('placeholder-flow');
  const placed = initialState(placeholderModel);
  const cases: readonly (readonly [State, Action, ElementId, object])[] = [
    [
      start,
      Action.MoveElement({
        diagramId: mainDiagram,
        elementId: processElement,
        offset: { x: 0.123456, y: 0.04 },
        decimals: 1,
      }),
      processElement,
      { position: { x: 200.1, y: 0 } },
    ],
    [
      start,
      Action.MoveElements({
        diagramId: mainDiagram,
        elementIds: [actorElement, processElement],
        offset: { x: 0.123456, y: 0.04 },
        decimals: 3,
      }),
      processElement,
      { position: { x: 200.123, y: 0.04 } },
    ],
    [
      start,
      Action.ArrangeElements({
        diagramId: mainDiagram,
        moves: [
          { elementId: processElement, offset: { x: 0.123456, y: 0.04 } },
        ],
        decimals: 1,
      }),
      processElement,
      { position: { x: 200.1, y: 0 } },
    ],
    [
      start,
      Action.ResizeElement({
        diagramId: mainDiagram,
        elementId: processElement,
        offset: { x: 0.123456, y: 0 },
        size: { width: 200.5558, height: 90.4444 },
        decimals: 1,
      }),
      processElement,
      { position: { x: 200.1, y: 0 }, size: { width: 200.6, height: 90.4 } },
    ],
    [
      start,
      Action.AddElement({
        diagramId: mainDiagram,
        element: newProcess('process-noisy', 'Noisy', {
          x: 0.123456,
          y: 200.98765,
        }),
        decimals: 1,
      }),
      elementId('process-noisy'),
      { position: { x: 0.1, y: 201 } },
    ],
    [
      placed,
      Action.SetFlowWaypoints({
        diagramId: placeholderDiagram,
        elementId: flow,
        waypoints: [{ x: 200.123456, y: 100.98765 }],
        decimals: 1,
      }),
      flow,
      { waypoints: [{ x: 200.1, y: 101 }] },
    ],
    [
      placed,
      Action.SetFlowEndPosition({
        diagramId: placeholderDiagram,
        elementId: flow,
        side: 'target',
        position: { x: 400.123456, y: 200.98765 },
        decimals: 3,
      }),
      flow,
      { target: { position: { x: 400.123, y: 200.988 } } },
    ],
    [
      boundaryStart,
      Action.SetBoundaryShape({
        diagramId: mainDiagram,
        elementId: boundaryElement,
        shape: {
          kind: 'curve',
          waypoints: [
            { x: -20.123456, y: 80 },
            { x: 160, y: -20.98765 },
          ],
        },
        decimals: 1,
      }),
      boundaryElement,
      {
        shape: {
          waypoints: [
            { x: -20.1, y: 80 },
            { x: 160, y: -21 },
          ],
        },
      },
    ],
  ];

  it.each(cases)(
    'hands the count to the operation, which stores what it writes at it (%#)',
    (state, action, id, stored) => {
      expect(drawnElementById(reduce(state, action), id)).toMatchObject(stored);
    },
  );

  const actor = elementId('placeholder-actor');
  const beside = elementId('process-beside');
  const noisyActor = [
    Action.AddElement({
      diagramId: placeholderDiagram,
      element: newProcess(beside, 'Beside'),
      decimals: undefined,
    }),
    Action.ResizeElement({
      diagramId: placeholderDiagram,
      elementId: actor,
      offset: { x: 0.123456, y: 0 },
      size: { width: 100.5558, height: 50.4444 },
      decimals: undefined,
    }),
  ].reduce(reduce, placed);

  it.each([
    Action.RemoveElements({ elementIds: [beside, actor], decimals: 1 }),
    Action.DeleteFromDiagram({
      diagramId: placeholderDiagram,
      elementIds: [actor],
      decimals: 1,
    }),
  ])(
    '$_tag frees the flow end it detaches at the count it names',
    (removal) => {
      expect(drawnElementById(noisyActor, actor)).toMatchObject({
        position: { x: 40.123456, y: 40 },
      });

      expect(drawnElementById(reduce(noisyActor, removal), flow)).toMatchObject(
        {
          source: { kind: 'free', position: { x: 90.4, y: 65.2 } },
        },
      );
    },
  );
});

describe('the flow end, direction and boundary shape edits', () => {
  const flow = elementId('placeholder-flow');

  it('free one end of a flow at the position given', () => {
    const edited = reduce(
      stateFor(applied.SetFlowEndPosition),
      applied.SetFlowEndPosition,
    );
    expect(drawnElementById(edited, flow)).toMatchObject({
      source: { kind: 'attached', element: 'placeholder-actor' },
      target: { kind: 'free', position: { x: 400, y: 200 } },
    });
  });

  it('swap the two ends of a flow', () => {
    const edited = reduce(stateFor(applied.ReverseFlow), applied.ReverseFlow);
    expect(drawnElementById(edited, flow)).toMatchObject({
      source: { kind: 'attached', element: 'placeholder-store' },
      target: { kind: 'attached', element: 'placeholder-actor' },
    });
  });

  it('give a trust boundary the shape given', () => {
    const edited = reduce(boundaryStart, applied.SetBoundaryShape);
    expect(drawnElementById(edited, boundaryElement)).toMatchObject({
      shape: applied.SetBoundaryShape.shape,
    });
  });
});

describe('history', () => {
  it('is a no-op with nothing to go back to or forward to', () => {
    expect(reduce(start, Action.Undo())).toBe(start);
    expect(reduce(start, Action.Redo())).toBe(start);
  });

  it('restores a removed threat and the records it culled, links and all, in one undo', () => {
    const removed = reduce(recordedStart, applied.RemoveThreat);
    expect(removed.present.mitigations).toEqual([]);
    expect(removed.present.assumptions).toEqual([]);
    expect(reduce(removed, Action.Undo()).present).toBe(recordedStart.present);
  });

  it('keeps history and saved identity for an unchanged route', () => {
    const before = stateFor(applied.SetFlowWaypoints);
    const next = reduce(
      before,
      Action.SetFlowWaypoints({
        ...applied.SetFlowWaypoints,
        waypoints: [],
      }),
    );
    expect(next).toBe(before);
  });

  it('drops the future once an edit lands on an undone model', () => {
    const undone = reduce(reduce(start, applied.AddElement), Action.Undo());
    expect(undone.future).toHaveLength(1);
    expect(reduce(undone, applied.MoveElement).future).toEqual([]);
  });
});

describe('a threat', () => {
  it('goes with the detach that takes its last element, and one undo brings it back with what it culled', () => {
    const detached = reduce(recordedStart, applied.DetachThreat);
    expect(detached.present.threats.map((threat) => threat.id)).not.toContain(
      firstThreat,
    );
    expect(detached.present.mitigations).toEqual([]);
    expect(detached.past).toHaveLength(1);
    expect(reduce(detached, Action.Undo()).present).toBe(recordedStart.present);
  });

  it('stays where the detach leaves it another element', () => {
    const attached = reduce(recordedStart, applied.AttachThreat);
    const detached = reduce(attached, applied.DetachThreat);
    expect(
      detached.present.threats.find((threat) => threat.id === firstThreat)
        ?.elements,
    ).toEqual([processElement]);
  });

  it('goes with a replace that takes its last element, and one undo brings it back with what it culled', () => {
    const replaced = reduce(
      recordedStart,
      Action.ReplaceThreat({ threat: { ...sampleThreat, elements: [] } }),
    );
    expect(replaced.present.threats.map((threat) => threat.id)).not.toContain(
      firstThreat,
    );
    expect(replaced.present.mitigations).toEqual([]);
    expect(replaced.present.assumptions).toEqual([]);
    expect(replaced.past).toHaveLength(1);
    expect(reduce(replaced, Action.Undo()).present).toBe(recordedStart.present);
  });
});

const held = (state: State) =>
  state.present.threats.find((threat) => threat.id === firstThreat);

describe('a threat that applies to the model', () => {
  it('keeps its elements when it is applied to the model, and stays on them when its model link goes', () => {
    expect(held(modelWideStart)).toEqual({
      ...sampleThreat,
      appliesToModel: true,
    });
    expect(held(reduce(modelWideStart, applied.UnlinkThreatFromModel))).toEqual(
      sampleThreat,
    );
  });

  it('stays in the model when its only element goes, and goes with its model link after that, one undo bringing it back with what it culled', () => {
    const detached = reduce(modelWideStart, applied.DetachThreat);
    expect(held(detached)).toEqual({
      ...sampleThreat,
      elements: [],
      appliesToModel: true,
    });
    expect(detached.present.mitigations).toEqual([heldMitigation]);

    const removed = reduce(detached, applied.UnlinkThreatFromModel);
    expect(held(removed)).toBeUndefined();
    expect(removed.present.mitigations).toEqual([]);
    expect(reduce(removed, Action.Undo()).present).toBe(detached.present);
  });

  it('keeps history alone for a link it already holds, or an unlink of one it does not', () => {
    expect(reduce(modelWideStart, applied.LinkThreatToModel)).toBe(
      modelWideStart,
    );
    expect(reduce(recordedStart, applied.UnlinkThreatFromModel)).toBe(
      recordedStart,
    );
  });
});

describe('a record', () => {
  it('goes with the unlink that takes its last threat, and one undo brings it back linked', () => {
    const unlinked = reduce(recordedStart, applied.UnlinkMitigation);
    expect(unlinked.present.mitigations).toEqual([]);
    expect(unlinked.past).toHaveLength(1);
    expect(reduce(unlinked, Action.Undo()).present.mitigations).toEqual([
      heldMitigation,
    ]);
  });

  it('stays on its other threats when one of them is unlinked', () => {
    const shared = reduce(recordedStart, applied.LinkAssumption);
    const unlinked = reduce(shared, applied.UnlinkAssumption);
    expect(unlinked.present.assumptions).toEqual([
      { ...heldAssumption, threats: [secondThreat] },
    ]);
  });

  it('changes status as one undo step without moving any threat status', () => {
    const changed = reduce(
      reduce(recordedStart, applied.SetMitigationStatus),
      applied.SetAssumptionStatus,
    );
    expect(changed.past).toHaveLength(2);
    expect(changed.present.threats).toBe(recordedStart.present.threats);
  });

  it('keeps history alone for a status or a link it already holds', () => {
    expect(
      reduce(
        recordedStart,
        Action.SetMitigationStatus({
          mitigationId: firstMitigation,
          status: 'proposed',
        }),
      ),
    ).toBe(recordedStart);
    expect(reduce(recordedStart, refused.LinkAssumption)).toBe(recordedStart);
  });
});

describe('an assumption that applies to the model', () => {
  const [modelScoped] = modelScopedStart.present.assumptions;
  const unlinkFromThreat = Action.UnlinkAssumption({
    assumptionId: firstAssumption,
    threatId: firstThreat,
  });

  it('keeps its threat links when it is applied to the model', () => {
    expect(modelScoped).toEqual({ ...heldAssumption, appliesToModel: true });
  });

  it('stays in the model when its only threat link goes, and goes with its model link after that, one undo bringing it back', () => {
    const threatless = reduce(modelScopedStart, unlinkFromThreat);
    expect(threatless.present.assumptions).toEqual([
      { ...modelScoped, threats: [] },
    ]);
    const removed = reduce(threatless, applied.UnlinkAssumptionFromModel);
    expect(removed.present.assumptions).toEqual([]);
    expect(reduce(removed, Action.Undo()).present).toBe(threatless.present);
  });

  it('stays on its threat when its model link goes', () => {
    expect(
      reduce(modelScopedStart, applied.UnlinkAssumptionFromModel).present
        .assumptions,
    ).toEqual([heldAssumption]);
  });
});

describe('the model metadata', () => {
  it('commits the title and the description as one undo step each', () => {
    const retitled = reduce(start, applied.SetModelMetadata);
    const described = reduce(
      retitled,
      Action.SetModelMetadata({ change: { description: 'Shared models.' } }),
    );
    expect(described.present.metadata).toMatchObject({
      title: 'Retitled model',
      description: 'Shared models.',
    });
    expect(described.past).toHaveLength(2);
    expect(reduce(described, Action.Undo()).present.metadata).toBe(
      retitled.present.metadata,
    );
  });

  it('keeps history alone for a value the model already holds', () => {
    expect(
      reduce(
        start,
        Action.SetModelMetadata({
          change: { title: start.present.metadata.title },
        }),
      ),
    ).toBe(start);
  });
});

const details = (state: State) => {
  const element = drawnElementById(state, noteElement);
  return {
    description: element?.description,
    outOfScope: element?.outOfScope,
    reasonOutOfScope: element?.reasonOutOfScope,
  };
};

const detailed = (state: State, change: ElementDetailsChange) =>
  reduce(state, Action.SetElementDetails({ elementId: noteElement, change }));

describe('the element details', () => {
  it('commits the description, the flag and the reason on a note as one undo step each', () => {
    const described = detailed(noteStart, { description: 'Draft only.' });
    const flagged = detailed(described, { outOfScope: true });
    const reasoned = detailed(flagged, { reasonOutOfScope: 'Not deployed.' });
    expect(details(reasoned)).toEqual({
      description: 'Draft only.',
      outOfScope: true,
      reasonOutOfScope: 'Not deployed.',
    });
    expect(reasoned.past).toHaveLength(3);
    expect(reduce(reasoned, Action.Undo()).present).toBe(flagged.present);
  });

  it('keeps the reason when the flag clears, and the flag when the reason changes', () => {
    const outOfScope = detailed(noteStart, {
      outOfScope: true,
      reasonOutOfScope: 'Not deployed.',
    });
    expect(details(detailed(outOfScope, { outOfScope: false }))).toMatchObject({
      outOfScope: false,
      reasonOutOfScope: 'Not deployed.',
    });
    expect(
      details(detailed(outOfScope, { reasonOutOfScope: '' })),
    ).toMatchObject({ outOfScope: true, reasonOutOfScope: '' });
  });

  it('keeps history alone for a value the element already holds', () => {
    expect(detailed(noteStart, { outOfScope: false })).toBe(noteStart);
  });

  it('records a refused character or an unknown element as the model names it, leaving the model alone', () => {
    const refusedReason = detailed(noteStart, {
      reasonOutOfScope: `Not${softHyphen}deployed`,
    });
    expect(refusedReason.present).toBe(noteStart.present);
    expect(refusedReason.lastFailure).toMatchObject({
      failure: { _tag: 'RefusedCharacter' },
    });
    expect(
      reduce(noteStart, refused.SetElementDetails).lastFailure,
    ).toMatchObject({ failure: { _tag: 'UnknownElement' } });
  });
});

const accentsOf = (state: State) =>
  [processElement, actorElement, noteElement].map(
    (id) => drawnElementById(state, id)?.accent,
  );

describe('an accent', () => {
  const accented = reduce(noteStart, applied.SetAccent);

  it('reaches every element named as one undo step, and clears as another', () => {
    expect(accentsOf(accented)).toEqual(['s2', 's2', undefined]);
    expect(accented.past).toHaveLength(1);
    const cleared = reduce(
      accented,
      Action.SetAccent({
        diagramId: mainDiagram,
        elementIds: [processElement, actorElement],
        accent: undefined,
      }),
    );
    expect(accentsOf(cleared)).toEqual([undefined, undefined, undefined]);
    expect(cleared.present).toEqual(noteStart.present);
    expect(reduce(cleared, Action.Undo()).present).toBe(accented.present);
    expect(reduce(accented, Action.Undo()).present).toBe(noteStart.present);
  });

  it('keeps history alone where every element named already holds the key', () => {
    expect(reduce(accented, applied.SetAccent)).toBe(accented);
  });

  it('gives a note the key as it gives any other element, as one undo step', () => {
    const noted = reduce(
      noteStart,
      Action.SetAccent({
        diagramId: mainDiagram,
        elementIds: [processElement, noteElement],
        accent: 'l1',
      }),
    );
    expect(accentsOf(noted)).toEqual(['l1', undefined, 'l1']);
    expect(noted.past).toHaveLength(1);
    expect(noted.lastFailure).toBeUndefined();
  });
});

describe('the model panel', () => {
  const selected = reduce(start, Action.Select({ elementIds: [actorElement] }));
  const shown = reduce(selected, Action.ShowModelPanel());

  it('shows in place of the selection, clearing it, with no history and no unsaved work', () => {
    expect(shown.modelPanel).toBe(true);
    expect(shown.selection).toEqual([]);
    expect(shown.present).toBe(start.present);
    expect(shown.past).toEqual([]);
  });

  it('gives way to a selection, and stays through a cleared one', () => {
    expect(
      reduce(shown, Action.Select({ elementIds: [actorElement] })).modelPanel,
    ).toBe(false);
    expect(reduce(shown, Action.Select({ elementIds: [] }))).toBe(shown);
  });

  it('hides on request, and is the same state where it is not shown', () => {
    expect(reduce(shown, Action.HideModelPanel()).modelPanel).toBe(false);
    expect(reduce(start, Action.HideModelPanel())).toBe(start);
    expect(reduce(shown, Action.ShowModelPanel())).toBe(shown);
  });

  it('stays through an edit another tab made, and closes on a new model', () => {
    const elsewhere = reduce(start, applied.SetModelMetadata);
    expect(
      reduce(shown, Action.Followed({ state: result(elsewhere) })).modelPanel,
    ).toBe(true);
    expect(reduce(shown, studioActions.Opened).modelPanel).toBe(false);
    expect(reduce(shown, Action.Closed({ locale: 'en-CA' })).modelPanel).toBe(
      false,
    );
  });
});

describe('selection', () => {
  it('follows what a view selects', () => {
    const selected = reduce(
      start,
      Action.Select({ elementIds: [actorElement] }),
    );
    expect(selected.selection).toEqual([actorElement]);
    expect(
      reduce(selected, Action.Select({ elementIds: [] })).selection,
    ).toEqual([]);
  });

  it('clears when the element it names is removed', () => {
    const selected = reduce(
      start,
      Action.Select({ elementIds: [processElement] }),
    );
    expect(reduce(selected, removedProcess).selection).toEqual([]);
  });

  it('stays on an element another removal does not touch', () => {
    const selected = reduce(
      start,
      Action.Select({ elementIds: [actorElement] }),
    );
    expect(reduce(selected, removedProcess).selection).toEqual([actorElement]);
  });

  it('clears every removed member of a multi-selection', () => {
    const selected = reduce(
      start,
      Action.Select({ elementIds: [actorElement, processElement] }),
    );
    expect(reduce(selected, applied.RemoveElements).selection).toEqual([]);
  });
});

const show = (chosen: DiagramId): Action =>
  Action.SelectDiagram({ diagramId: chosen });

describe('the active diagram', () => {
  const twoStart = initialState(twoDiagramModel);

  it('moves to the diagram chosen, with no history and no unsaved work', () => {
    const switched = reduce(twoStart, show(secondDiagram));
    expect(activeDiagramId(switched)).toBe(secondDiagram);
    expect(switched.present).toBe(twoStart.present);
    expect(switched.saved).toBe(twoStart.saved);
    expect(switched.past).toEqual([]);
    expect(switched.future).toEqual([]);
    expect(reduce(switched, Action.Undo())).toBe(switched);
  });

  it('is the same state when the diagram chosen is the one on screen', () => {
    expect(reduce(twoStart, show(mainDiagram))).toBe(twoStart);
    const switched = reduce(twoStart, show(secondDiagram));
    expect(reduce(switched, show(secondDiagram))).toBe(switched);
  });

  it('clears the selection and closes the inline editor, which belong to the diagram left', () => {
    const editing = reduce(
      reduce(twoStart, Action.Select({ elementIds: [actorElement] })),
      Action.InlineEditing({
        editor: { kind: 'name', elementId: actorElement },
      }),
    );
    const switched = reduce(editing, show(secondDiagram));
    expect(switched.selection).toEqual([]);
    expect(switched.inlineEditor).toBeUndefined();
  });

  it('refuses a diagram the model does not hold and stays where it is', () => {
    const unknown = reduce(twoStart, show(diagramId('diagram-missing')));
    expect(activeDiagramId(unknown)).toBe(mainDiagram);
    expect(unknown.lastFailure).toEqual(
      StudioFailure.Operation({
        failure: OperationFailure.UnknownDiagram({
          diagramId: diagramId('diagram-missing'),
        }),
      }),
    );
  });

  it('stays through an edit and its undo, an edit being the only thing the stacks hold', () => {
    const switched = reduce(twoStart, show(secondDiagram));
    const edited = reduce(
      switched,
      Action.RenameElement({ elementId: otherElement, name: 'Renamed' }),
    );
    expect(activeDiagramId(edited)).toBe(secondDiagram);
    expect(activeDiagramId(reduce(edited, Action.Undo()))).toBe(secondDiagram);
  });

  it('falls back to the first diagram while the model no longer holds the one named', () => {
    const switched = reduce(twoStart, show(secondDiagram));
    const opened = reduce(
      switched,
      Action.Opened({
        model: sampleModel,
        name: 'one.yaml',
        source: nativeSource,
        divergences: [],
      }),
    );
    expect(opened.activeDiagram).toBeUndefined();
    expect(activeDiagramId(opened)).toBe(mainDiagram);
  });

  it('shows the diagram it adds, and shows the first again once the add is undone', () => {
    const selected = reduce(
      start,
      Action.Select({ elementIds: [actorElement] }),
    );
    const added = reduce(selected, applied.AddDiagram);
    expect(activeDiagramId(added)).toBe(secondDiagram);
    expect(added.selection).toEqual([]);
    expect(added.past).toHaveLength(1);
    expect(activeDiagramId(reduce(added, Action.Undo()))).toBe(mainDiagram);
    expect(reduce(start, refused.AddDiagram)).toMatchObject({
      present: start.present,
      activeDiagram: undefined,
    });
  });

  it('resets on a new model and on closing, with the rest of the view state', () => {
    const switched = reduce(twoStart, show(secondDiagram));
    expect(
      reduce(switched, studioActions.Imported).activeDiagram,
    ).toBeUndefined();
    expect(
      reduce(switched, Action.Closed({ locale: 'en-CA' })).activeDiagram,
    ).toBeUndefined();
  });
});

describe('the inline editor', () => {
  const editor = { kind: 'name', elementId: processElement } as const;
  const opened = reduce(start, Action.InlineEditing({ editor }));

  it('follows what the canvas opens and closes', () => {
    expect(opened.inlineEditor).toEqual(editor);
    expect(
      reduce(opened, Action.InlineEditing({ editor: undefined })).inlineEditor,
    ).toBeUndefined();
  });

  it('stays out of the undo stacks, an edit being the only thing they hold', () => {
    expect(opened.past).toEqual([]);
    expect(opened.present).toBe(start.present);
    const edited = reduce(opened, applied.RenameElement);
    expect(reduce(edited, Action.Undo()).inlineEditor).toEqual(editor);
  });

  it('closes when the element it names is removed', () => {
    expect(reduce(opened, removedProcess).inlineEditor).toBeUndefined();
  });
});

describe('the file lifecycle', () => {
  it('opens on a fresh history, with the opened model already saved', () => {
    const working = reduce(start, applied.AddElement);
    const opened = reduce(working, studioActions.Opened);
    expect(opened.present).toBe(emptyModel);
    expect(opened.saved).toBe(emptyModel);
    expect(opened.past).toEqual([]);
    expect(opened.future).toEqual([]);
    expect(opened.file).toEqual(
      FileLifecycle.Opened({ name: 'model.json', source: foreignSource }),
    );
  });

  it('keeps nothing of what the read dropped, which describes the file', () => {
    const opened = reduce(
      start,
      Action.Opened({
        model: emptyModel,
        name: 'model.json',
        source: foreignSource,
        divergences: [
          {
            subject: { kind: 'model' },
            detail: {
              code: 'key-undeclared',
              parameters: { path: 'unknownRoot' },
            },
            reason: 'undeclared',
          },
        ],
      }),
    );

    expect(JSON.stringify(opened)).not.toContain('unknownRoot');
  });

  it('names the file a first save writes to, having had none', () => {
    const working = reduce(start, applied.AddElement);
    const saved = reduce(
      working,
      Action.Saved({
        model: working.present,
        name: 'new.yaml',
        source: nativeSource,
      }),
    );
    expect(saved.saved).toBe(working.present);
    expect(saved.past).toBe(working.past);
    expect(saved.file).toEqual(
      FileLifecycle.Opened({ name: 'new.yaml', source: nativeSource }),
    );
  });

  it('leaves what was done while the file was written unsaved', () => {
    const working = reduce(start, applied.AddElement);
    const further = reduce(working, applied.AddThreat);
    const landed = reduce(
      further,
      Action.Saved({
        model: working.present,
        name: 'new.yaml',
        source: nativeSource,
      }),
    );

    expect(landed.saved).toBe(working.present);
    expect(landed.present).toBe(further.present);
  });

  it('moves the open file, and what a save merges onto, when a save writes elsewhere', () => {
    const opened = reduce(
      start,
      Action.Opened({
        model: sampleModel,
        name: 'model.json',
        source: foreignSource,
        divergences: [],
      }),
    );
    const working = reduce(opened, applied.AddElement);
    const saved = reduce(
      working,
      Action.Saved({
        model: working.present,
        name: 'model.yaml',
        source: nativeSource,
      }),
    );
    expect(saved.saved).toBe(working.present);
    expect(saved.file).toEqual(
      FileLifecycle.Opened({ name: 'model.yaml', source: nativeSource }),
    );
  });

  it('converts an open Threat Dragon file to an unsaved Saerskriven model under its new name', () => {
    const opened = reduce(start, studioActions.Opened);
    const working = reduce(opened, applied.AddElement);
    const converted = reduce(working, Action.Converted({ name: 'model.yaml' }));
    expect(converted.present).toBe(working.present);
    expect(converted.past).toBe(working.past);
    expect(converted.saved).not.toBe(converted.present);
    expect(converted.file).toEqual(
      FileLifecycle.Opened({
        name: 'model.yaml',
        source: { format: 'saerskriven-yaml', document: undefined },
      }),
    );
  });

  it('converts nothing that is a Saerskriven model already, or no file', () => {
    const saved = reduce(start, studioActions.Saved);
    expect(reduce(saved, studioActions.Converted)).toBe(saved);
    expect(reduce(start, studioActions.Converted)).toBe(start);
  });

  it('keeps the retained document out of the undo stacks', () => {
    const opened = reduce(start, studioActions.Opened);
    const working = reduce(opened, applied.AddElement);
    expect(reduce(working, Action.Undo()).file).toBe(opened.file);
  });

  it('closes back to the state the studio booted in, keeping nothing of the file', () => {
    const working = reduce(
      withHistory,
      Action.Select({ elementIds: [actorElement] }),
    );
    expect(working.past).toHaveLength(1);
    expect(working.future).toHaveLength(1);

    const closed = reduce(working, Action.Closed({ locale: 'en-CA' }));

    expect(closed.file).toEqual(FileLifecycle.NoFile());
    expect(closed.present).toBe(placeholderModel);
    expect(closed.saved).toBe(placeholderModel);
    expect(closed.past).toEqual([]);
    expect(closed.future).toEqual([]);
    expect(closed.selection).toEqual([]);
  });
});

const result = (state: State) => ({
  present: state.present,
  past: state.past,
  future: state.future,
  saved: state.saved,
  file: state.file,
  recoveryCurrent: state.recoveryCurrent,
  opensAnother: false,
  saves: false,
});

describe('following another tab', () => {
  const working = reduce(
    reduce(
      reduce(withHistory, Action.Select({ elementIds: [actorElement] })),
      Action.InlineEditing({
        editor: { kind: 'name', elementId: actorElement },
      }),
    ),
    refused.RemoveElements,
  );
  const edited = reduce(withHistory, applied.AddElement);
  const elsewhere = reduce(
    edited,
    Action.Saved({
      model: edited.present,
      name: 'elsewhere.yaml',
      source: nativeSource,
    }),
  );
  it('adopts the model, both stacks, the saved point and the file another tab reached, and clears the last refusal', () => {
    expect(working.lastFailure).toBeDefined();

    const followed = reduce(
      working,
      Action.Followed({ state: result(elsewhere) }),
    );

    expect(result(followed)).toEqual(result(elsewhere));
    expect(followed.present).toBe(elsewhere.present);
    expect(followed.past).toBe(elsewhere.past);
    expect(followed.lastFailure).toBeUndefined();
  });

  it('counts a model another tab opened as one of its own, whatever its file is called, and a new name as none', () => {
    const renamed = result(elsewhere);

    expect(reduce(working, Action.Followed({ state: renamed })).sitting).toBe(
      working.sitting,
    );
    expect(
      reduce(
        working,
        Action.Followed({
          state: { ...renamed, file: working.file, opensAnother: true },
        }),
      ).sitting,
    ).toBe(working.sitting + 1);
  });

  it('keeps the selection and the open field where the model still draws them', () => {
    const followed = reduce(
      working,
      Action.Followed({ state: result(elsewhere) }),
    );

    expect(followed.selection).toBe(working.selection);
    expect(followed.inlineEditor).toBe(working.inlineEditor);
  });

  it('drops the selection and closes the field over an element the model no longer draws', () => {
    const followed = reduce(
      working,
      Action.Followed({ state: result(initialState(placeholderModel)) }),
    );

    expect(followed.selection).toEqual([]);
    expect(followed.inlineEditor).toBeUndefined();
  });

  it('keeps the diagram on screen to this tab, falling back where the adopted model lacks it', () => {
    const shown = reduce(
      initialState(twoDiagramModel),
      Action.SelectDiagram({ diagramId: secondDiagram }),
    );

    const same = reduce(
      shown,
      Action.Followed({ state: result(initialState(twoDiagramModel)) }),
    );
    const without = reduce(
      shown,
      Action.Followed({ state: result(initialState(sampleModel)) }),
    );

    expect(same.activeDiagram).toBe(secondDiagram);
    expect(activeDiagramId(same)).toBe(secondDiagram);
    expect(activeDiagramId(without)).toBe(mainDiagram);
  });
});

const elsewhereSaved = initialState(sampleModel);

describe('a refusal outside the model', () => {
  it.each(['OpenRefused', 'SaveRefused'] as const)(
    'records %s with its file policy',
    (refusal) => {
      const opened = reduce(start, studioActions.Opened);
      const next = reduce(opened, studioActions[refusal]);
      expect(next.file).toEqual(
        refusal === 'OpenRefused' ? FileLifecycle.NoFile() : opened.file,
      );
      expect(next.present).toBe(opened.present);
      expect(next.saved).toBe(opened.saved);
    },
  );

  it('closes an open name where another tab opened a model with the same element, and not where it edited this one', () => {
    const naming = reduce(
      start,
      Action.InlineEditing({
        editor: { kind: 'name', elementId: start.present.elements[0].id },
      }),
    );
    const theirs = result(elsewhereSaved);

    expect(
      reduce(naming, Action.Followed({ state: theirs })).inlineEditor,
    ).toEqual(naming.inlineEditor);
    expect(
      reduce(
        naming,
        Action.Followed({ state: { ...theirs, opensAnother: true } }),
      ).inlineEditor,
    ).toBeUndefined();
  });

  describe('a save', () => {
    const failed = reduce(start, studioActions.SaveRefused);
    const working = reduce(failed, applied.AddElement);

    it('stays through an edit, an undo and a redo, to the saved model and back, where another refusal goes', () => {
      const back = reduce(working, Action.Undo());

      for (const state of [
        working,
        reduce(working, applied.AddThreat),
        back,
        reduce(back, Action.Redo()),
      ]) {
        expect(state.lastFailure).toEqual(failed.lastFailure);
      }
      expect(
        reduce(reduce(start, studioActions.OpenRefused), applied.AddElement)
          .lastFailure,
      ).toBeUndefined();
    });

    it('is shown again after a later refusal, by the next edit or its dismissal, and goes with its own', () => {
      const refusedToo = reduce(working, studioActions.OpenRefused);

      expect(refusedToo.lastFailure?._tag).toBe('File');
      expect(reduce(refusedToo, applied.AddThreat).lastFailure).toEqual(
        failed.lastFailure,
      );
      const dismissed = reduce(refusedToo, Action.DismissFailure());
      expect(dismissed.lastFailure).toEqual(failed.lastFailure);
      const gone = reduce(dismissed, Action.DismissFailure());
      expect(gone.lastFailure).toBeUndefined();
      expect(reduce(gone, applied.AddThreat).lastFailure).toBeUndefined();
    });

    it('goes once a save goes through, here or in another tab that has gone on since', () => {
      const saved = reduce(working, studioActions.Saved);
      expect(saved.lastFailure).toBeUndefined();
      expect(reduce(saved, applied.AddThreat).lastFailure).toBeUndefined();
      const theirs = result(reduce(elsewhereSaved, applied.AddElement));
      expect(
        reduce(working, Action.Followed({ state: { ...theirs, saves: true } }))
          .lastFailure,
      ).toBeUndefined();
    });

    it('stays while another tab edits, and goes with the model it was about', () => {
      const theirs = result(reduce(start, applied.AddElement));

      expect(
        reduce(working, Action.Followed({ state: theirs })).lastFailure,
      ).toEqual(failed.lastFailure);
      expect(
        reduce(
          working,
          Action.Followed({ state: { ...theirs, opensAnother: true } }),
        ).lastFailure,
      ).toBeUndefined();
      expect(reduce(working, studioActions.Opened).lastFailure).toBeUndefined();
    });
  });

  it('records why nothing read the file, leaving the model alone', () => {
    const next = reduce(start, studioActions.ReadFailed);
    expect(next.present).toBe(start.present);
    expect(next.past).toEqual([]);
    expect(next.lastFailure).toEqual(
      StudioFailure.Read({
        name: 'model.yaml',
        failure: ReadFailure.MalformedText({ message: 'not YAML' }),
      }),
    );
  });

  it('records a recent file that is no longer there, letting go of the open file as a failed open does', () => {
    const opened = reduce(withHistory, studioActions.Opened);
    const next = reduce(opened, studioActions.RecentFileGone);

    expect(next.lastFailure).toEqual(
      StudioFailure.RecentFileGone({ name: 'moved.yaml' }),
    );
    expect(next.file).toEqual(FileLifecycle.NoFile());
    expect(next.present).toBe(opened.present);
    expect(next.saved).toBe(opened.saved);
  });

  it('records what the platform said when no file arrived at all', () => {
    const next = reduce(start, studioActions.OpenRefused);
    expect(next.lastFailure).toEqual(
      StudioFailure.File({ reason: 'the browser said no' }),
    );
  });

  it('clears a stale refusal once a save lands', () => {
    const stuck = reduce(start, studioActions.OpenRefused);
    expect(reduce(stuck, studioActions.Saved).lastFailure).toBeUndefined();
  });

  it('puts a refusal away on a dismissal, moving neither model nor stacks', () => {
    const stuck = reduce(withHistory, studioActions.OpenRefused);
    const next = reduce(stuck, studioActions.DismissFailure);

    expect(next.lastFailure).toBeUndefined();
    expect(next.present).toBe(stuck.present);
    expect(next.past).toBe(stuck.past);
    expect(next.future).toBe(stuck.future);
    expect(next.saved).toBe(stuck.saved);
    expect(next.file).toBe(stuck.file);
  });

  it('records a later refusal after a dismissal', () => {
    const dismissed = reduce(
      reduce(start, studioActions.OpenRefused),
      studioActions.DismissFailure,
    );

    expect(reduce(dismissed, studioActions.ReadFailed).lastFailure).toEqual(
      StudioFailure.Read({
        name: 'model.yaml',
        failure: ReadFailure.MalformedText({ message: 'not YAML' }),
      }),
    );
  });

  it('keeps the state it was handed where there is no refusal to dismiss', () => {
    expect(reduce(start, studioActions.DismissFailure)).toBe(start);
  });
});
