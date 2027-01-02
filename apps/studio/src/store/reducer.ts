import {
  addAssumption,
  addDiagram,
  addMitigation,
  linkAssumption,
  linkAssumptionToElement,
  linkAssumptionToModel,
  linkMitigation,
  linkThreatToModel,
  replaceAssumption,
  replaceMitigation,
  setAssumptionStatus,
  setModelMetadata,
  setMitigationStatus,
  unlinkAssumption,
  unlinkAssumptionFromElement,
  unlinkAssumptionFromModel,
  unlinkMitigation,
  unlinkThreatFromModel,
  addElement,
  setElementDetails,
  setElementProperties,
  insertFragment,
  renameDiagram,
  reconnectFlow,
  addThreat,
  attachThreat,
  detachThreat,
  editNote,
  elementIdsIn,
  moveDiagram,
  moveElement,
  removeDiagram,
  removeElement,
  removeThreat,
  renameElement,
  replaceThreat,
  resizeElement,
  reverseFlow,
  mergeElements,
  placeElement,
  unplaceElement,
  setAccent,
  setBoundaryShape,
  setFlowDirection,
  setAwayEndPosition,
  setFlowEndPosition,
  setFlowWaypoints,
  OperationFailure,
  type Decimals,
  type Diagram,
  type DiagramId,
  type ElementId,
  type Model,
} from '@saerskriven/model';
import { Result } from 'effect';
import { Action } from './actions.js';
import { deletionsOn, everyDeletionOn, type Deletion } from './deletion.js';
import { activeDiagram, activeDiagramId, holdsDiagram } from './selectors.js';
import { sameSelection } from './selection.js';
import {
  FileLifecycle,
  StudioFailure,
  initialState,
  placeholderIn,
  type State,
} from './state.js';
import type { SyncedState } from './sync.js';

/** Refused model operations preserve the model and history, and record the failure. */
export function reduce(state: State, action: Action): State {
  return Action.$match(action, {
    SetElementProperties: ({ elementId, properties }) =>
      edited(state, setElementProperties(state.present, elementId, properties)),
    SetElementDetails: ({ elementId, change }) =>
      edited(state, setElementDetails(state.present, elementId, change)),
    SetAccent: ({ diagramId, elementIds, accent }) =>
      edited(state, setAccent(state.present, diagramId, elementIds, accent)),
    PlaceElements: ({ diagramId, placements, decimals }) =>
      edited(
        state,
        foldedEdits(state.present, placements, (model, placement) =>
          placeElement(model, diagramId, placement, decimals),
        ),
      ),
    MergeElements: ({ elementId, intoId }) =>
      removedElements(state, [elementId], (model, merged) =>
        mergeElements(model, merged, intoId),
      ),
    InsertFragment: ({ diagramId, fragment }) =>
      edited(state, insertFragment(state.present, diagramId, fragment)),
    ReconnectFlow: ({ diagramId, elementId, side, endpointId, anchor }) =>
      edited(
        state,
        reconnectFlow(
          state.present,
          diagramId,
          elementId,
          side,
          endpointId,
          anchor,
        ),
      ),
    SetFlowDirection: ({ elementId, bidirectional }) =>
      edited(state, setFlowDirection(state.present, elementId, bidirectional)),
    SetFlowEndPosition: ({ diagramId, elementId, side, position, decimals }) =>
      edited(
        state,
        setFlowEndPosition(
          state.present,
          diagramId,
          elementId,
          side,
          position,
          decimals,
        ),
      ),
    SetAwayEndPosition: ({ diagramId, elementId, side, position, decimals }) =>
      edited(
        state,
        setAwayEndPosition(
          state.present,
          diagramId,
          elementId,
          side,
          position,
          decimals,
        ),
      ),
    ReverseFlow: ({ elementId }) =>
      edited(state, reverseFlow(state.present, elementId)),
    SetBoundaryShape: ({ diagramId, elementId, shape, decimals }) =>
      edited(
        state,
        setBoundaryShape(state.present, diagramId, elementId, shape, decimals),
      ),
    ArrangeElements: ({ diagramId, moves, decimals }) =>
      edited(
        state,
        foldedEdits(state.present, moves, (model, { elementId, offset }) =>
          moveElement(model, diagramId, elementId, offset, decimals),
        ),
      ),
    AddElement: ({ diagramId, element, decimals }) =>
      edited(state, addElement(state.present, diagramId, element, decimals)),
    RemoveElements: ({ elementIds, decimals }) =>
      removedElements(state, elementIds, (model, removed) =>
        removeElement(model, removed, decimals),
      ),
    DeleteFromDiagram: ({ diagramId, elementIds, decimals }) => {
      if (!holdsDiagram(state.present, diagramId)) {
        return edited(
          state,
          Result.fail(OperationFailure.UnknownDiagram({ diagramId })),
        );
      }
      const deletions = deletionsOn(state.present, diagramId, elementIds);
      return removedElements(
        state,
        deletions.map(({ elementId }) => elementId),
        deletingOn(diagramId, deletions, decimals),
      );
    },
    MoveElement: ({ diagramId, elementId, offset, decimals }) =>
      edited(
        state,
        moveElement(state.present, diagramId, elementId, offset, decimals),
      ),
    MoveElements: ({ diagramId, elementIds, offset, decimals }) =>
      edited(
        state,
        editElements(state.present, elementIds, (model, elementId) =>
          moveElement(model, diagramId, elementId, offset, decimals),
        ),
      ),
    ResizeElement: ({ diagramId, elementId, offset, size, decimals }) =>
      edited(
        state,
        Result.flatMap(
          moveElement(state.present, diagramId, elementId, offset, decimals),
          (moved) => resizeElement(moved, diagramId, elementId, size, decimals),
        ),
      ),
    RenameElement: ({ elementId, name }) =>
      edited(state, renameElement(state.present, elementId, name)),
    EditNote: ({ elementId, text }) =>
      edited(state, editNote(state.present, elementId, text)),
    SetFlowWaypoints: ({ diagramId, elementId, waypoints, decimals }) =>
      edited(
        state,
        setFlowWaypoints(
          state.present,
          diagramId,
          elementId,
          waypoints,
          decimals,
        ),
      ),
    AddThreat: ({ threat }) => edited(state, addThreat(state.present, threat)),
    RemoveThreat: ({ threatId }) =>
      edited(state, removeThreat(state.present, threatId)),
    ReplaceThreat: ({ threat }) =>
      edited(state, replaceThreat(state.present, threat)),
    AttachThreat: ({ threatId, elementId }) =>
      edited(state, attachThreat(state.present, threatId, elementId)),
    DetachThreat: ({ threatId, elementId }) =>
      edited(state, detachThreat(state.present, threatId, elementId)),
    LinkThreatToModel: ({ threatId }) =>
      edited(state, linkThreatToModel(state.present, threatId)),
    UnlinkThreatFromModel: ({ threatId }) =>
      edited(state, unlinkThreatFromModel(state.present, threatId)),
    AddMitigation: ({ mitigation }) =>
      edited(state, addMitigation(state.present, mitigation)),
    ReplaceMitigation: ({ mitigation }) =>
      edited(state, replaceMitigation(state.present, mitigation)),
    LinkMitigation: ({ mitigationId, threatId }) =>
      edited(state, linkMitigation(state.present, mitigationId, threatId)),
    UnlinkMitigation: ({ mitigationId, threatId }) =>
      edited(state, unlinkMitigation(state.present, mitigationId, threatId)),
    SetMitigationStatus: ({ mitigationId, status }) =>
      edited(state, setMitigationStatus(state.present, mitigationId, status)),
    AddAssumption: ({ assumption }) =>
      edited(state, addAssumption(state.present, assumption)),
    ReplaceAssumption: ({ assumption }) =>
      edited(state, replaceAssumption(state.present, assumption)),
    LinkAssumption: ({ assumptionId, threatId }) =>
      edited(state, linkAssumption(state.present, assumptionId, threatId)),
    UnlinkAssumption: ({ assumptionId, threatId }) =>
      edited(state, unlinkAssumption(state.present, assumptionId, threatId)),
    SetAssumptionStatus: ({ assumptionId, status }) =>
      edited(state, setAssumptionStatus(state.present, assumptionId, status)),
    LinkAssumptionToElement: ({ assumptionId, elementId }) =>
      edited(
        state,
        linkAssumptionToElement(state.present, assumptionId, elementId),
      ),
    UnlinkAssumptionFromElement: ({ assumptionId, elementId }) =>
      edited(
        state,
        unlinkAssumptionFromElement(state.present, assumptionId, elementId),
      ),
    LinkAssumptionToModel: ({ assumptionId }) =>
      edited(state, linkAssumptionToModel(state.present, assumptionId)),
    UnlinkAssumptionFromModel: ({ assumptionId }) =>
      edited(state, unlinkAssumptionFromModel(state.present, assumptionId)),
    SetModelMetadata: ({ change }) =>
      edited(state, setModelMetadata(state.present, change)),
    AddDiagram: ({ diagram }) => addedDiagram(state, diagram),
    RenameDiagram: ({ diagramId, title }) =>
      edited(state, renameDiagram(state.present, diagramId, title)),
    MoveDiagram: ({ diagramId, towards }) =>
      edited(
        onNamedDiagram(state),
        moveDiagram(state.present, diagramId, towards),
      ),
    DeleteDiagram: ({ diagramId, decimals }) =>
      deletedDiagram(state, diagramId, decimals),
    Undo: () => undone(state),
    Redo: () => redone(state),
    SelectDiagram: ({ diagramId }) => selectedDiagram(state, diagramId),
    Select: ({ elementIds }) => withSelection(state, elementIds),
    ShowModelPanel: () =>
      state.modelPanel && state.selection.length === 0
        ? state
        : { ...state, selection: [], modelPanel: true },
    HideModelPanel: () =>
      state.modelPanel ? { ...state, modelPanel: false } : state,
    InlineEditing: ({ editor }) => ({ ...state, inlineEditor: editor }),
    Opened: ({ model, name, source }) => ({
      ...nextSitting(state, model),
      file: FileLifecycle.Opened({ name, source }),
    }),
    Imported: ({ model, name }) => arrivedUnsaved(state, model, name),
    Saved: ({ model, name, source }) => ({
      ...state,
      saved: model,
      file: FileLifecycle.Opened({ name, source }),
      lastFailure: undefined,
      failedSave: undefined,
    }),
    Converted: ({ name }) => converted(state, name),
    Closed: ({ locale }) => nextSitting(state, placeholderIn(locale)),
    Followed: ({ state: synced }) => followed(state, synced),
    Joined: ({ history: { past, future, saved } }) => ({
      ...state,
      past,
      future,
      saved,
    }),
    ReadFailed: ({ name, failure }) => ({
      ...state,
      file: letGo(state.file),
      lastFailure: StudioFailure.Read({ name, failure }),
    }),
    OpenRefused: ({ reason }) => ({
      ...state,
      file: letGo(state.file),
      lastFailure: StudioFailure.File({ reason }),
    }),
    SaveRefused: ({ name, reason }) => {
      const failedSave = StudioFailure.Save({ name, reason });
      return { ...state, lastFailure: failedSave, failedSave };
    },
    RecentFileGone: ({ name }) => ({
      ...state,
      file: letGo(state.file),
      lastFailure: StudioFailure.RecentFileGone({ name }),
    }),
    DismissFailure: () =>
      state.lastFailure === undefined
        ? state
        : state.lastFailure === state.failedSave
          ? { ...state, lastFailure: undefined, failedSave: undefined }
          : { ...state, lastFailure: state.failedSave },
  });
}

function letGo(file: FileLifecycle): FileLifecycle {
  return FileLifecycle.$is('NoFile')(file) ? file : FileLifecycle.NoFile();
}

function converted(state: State, name: string): State {
  return FileLifecycle.$is('Opened')(state.file) &&
    state.file.source.format !== 'saerskriven-yaml'
    ? {
        ...state,
        saved: { ...state.saved },
        file: FileLifecycle.Opened({
          name,
          source: { format: 'saerskriven-yaml', document: undefined },
        }),
      }
    : state;
}

function nextSitting(state: State, model: Model): State {
  return { ...initialState(model), sitting: state.sitting + 1 };
}

function arrivedUnsaved(state: State, model: Model, name: string): State {
  return {
    ...nextSitting(state, model),
    saved: { ...model },
    file: FileLifecycle.Opened({
      name,
      source: { format: 'saerskriven-yaml', document: undefined },
    }),
  };
}

function edited(
  state: State,
  outcome: Result.Result<Model, OperationFailure>,
): State {
  return Result.match(outcome, {
    onFailure: (failure) => ({
      ...state,
      lastFailure: StudioFailure.Operation({ failure }),
    }),
    onSuccess: (present) =>
      present === state.present
        ? state
        : {
            ...state,
            present,
            past: [...state.past, state.present],
            future: [],
            lastFailure: state.failedSave,
          },
  });
}

function addedDiagram(
  state: State,
  diagram: Pick<Diagram, 'id' | 'title'>,
): State {
  const outcome = addDiagram(state.present, diagram);
  const next = edited(state, outcome);
  return Result.isFailure(outcome) ? next : selectedDiagram(next, diagram.id);
}

function onNamedDiagram(state: State): State {
  const shown = activeDiagramId(state);
  return shown === undefined || shown === state.activeDiagram
    ? state
    : { ...state, activeDiagram: shown };
}

function deletedDiagram(
  state: State,
  diagramId: DiagramId,
  decimals: Decimals | undefined,
): State {
  const deletions = everyDeletionOn(state.present, diagramId);
  const outcome = Result.flatMap(
    editElements(
      state.present,
      deletions.map(({ elementId }) => elementId),
      deletingOn(diagramId, deletions, decimals),
    ),
    (emptied) => removeDiagram(emptied, diagramId),
  );
  const next = edited(state, outcome);
  return Result.isFailure(outcome)
    ? next
    : { ...next, ...onScreen(next, next.present, false) };
}

function deletingOn(
  diagramId: DiagramId,
  deletions: readonly Deletion[],
  decimals: Decimals | undefined,
): (
  model: Model,
  elementId: ElementId,
) => Result.Result<Model, OperationFailure> {
  const leaving = new Set<string>(
    deletions.flatMap(({ elementId, fromModel }) =>
      fromModel ? [elementId] : [],
    ),
  );
  return (model, elementId) =>
    leaving.has(elementId)
      ? removeElement(model, elementId, decimals)
      : unplaceElement(model, diagramId, elementId, decimals);
}

function selectedDiagram(state: State, diagramId: DiagramId): State {
  if (!holdsDiagram(state.present, diagramId)) {
    return {
      ...state,
      lastFailure: StudioFailure.Operation({
        failure: OperationFailure.UnknownDiagram({ diagramId }),
      }),
    };
  }
  if (diagramId === activeDiagramId(state)) {
    return state;
  }
  return {
    ...state,
    activeDiagram: diagramId,
    selection: state.selection.length === 0 ? state.selection : [],
    inlineEditor: undefined,
  };
}

function withSelection(state: State, elementIds: readonly ElementId[]): State {
  const selection = [...new Set(elementIds)];
  const modelPanel = state.modelPanel && selection.length === 0;
  return sameSelection(state.selection, selection) &&
    modelPanel === state.modelPanel
    ? state
    : { ...state, selection, modelPanel };
}

function removedElements(
  state: State,
  elementIds: readonly ElementId[],
  remove: (
    model: Model,
    elementId: ElementId,
  ) => Result.Result<Model, OperationFailure>,
): State {
  const removed = new Set(elementIds);
  if (removed.size === 0) {
    return state;
  }
  const outcome = editElements(state.present, [...removed], remove);
  const next = edited(state, outcome);
  if (Result.isFailure(outcome)) {
    return next;
  }
  return {
    ...next,
    selection: next.selection.filter((selected) => !removed.has(selected)),
    inlineEditor:
      next.inlineEditor !== undefined &&
      removed.has(next.inlineEditor.elementId)
        ? undefined
        : next.inlineEditor,
  };
}

function editElements(
  model: Model,
  elementIds: readonly ElementId[],
  edit: (
    current: Model,
    elementId: ElementId,
  ) => Result.Result<Model, OperationFailure>,
): Result.Result<Model, OperationFailure> {
  return foldedEdits(model, [...new Set(elementIds)], edit);
}

function foldedEdits<Item>(
  model: Model,
  items: readonly Item[],
  edit: (current: Model, item: Item) => Result.Result<Model, OperationFailure>,
): Result.Result<Model, OperationFailure> {
  return items.reduce<Result.Result<Model, OperationFailure>>(
    (outcome, item) =>
      Result.flatMap(outcome, (current) => edit(current, item)),
    Result.succeed(model),
  );
}

function followed(state: State, synced: SyncedState): State {
  const { present, past, future, saved, file, recoveryCurrent } = synced;
  const failedSave =
    synced.opensAnother || synced.saves ? undefined : state.failedSave;
  const named = onNamedDiagram(state);
  return {
    ...named,
    present,
    past,
    future,
    saved,
    file,
    recoveryCurrent,
    sitting: synced.opensAnother ? state.sitting + 1 : state.sitting,
    ...onScreen(
      synced.opensAnother ? { ...named, inlineEditor: undefined } : named,
      present,
      false,
    ),
    lastFailure: failedSave,
    failedSave,
  };
}

function onScreen(
  state: State,
  present: Model,
  keepUnheld: boolean,
): Pick<State, 'selection' | 'inlineEditor'> {
  const diagram = activeDiagram({
    present,
    activeDiagram: state.activeDiagram,
  });
  const placed =
    diagram === undefined ? new Set<string>() : elementIdsIn(diagram);
  const held = new Set<string>(present.elements.map(({ id }) => id));
  const kept = (elementId: ElementId): boolean =>
    placed.has(elementId) || (keepUnheld && !held.has(elementId));
  const selection = state.selection.filter(kept);
  return {
    selection: sameSelection(state.selection, selection)
      ? state.selection
      : selection,
    inlineEditor:
      state.inlineEditor !== undefined && kept(state.inlineEditor.elementId)
        ? state.inlineEditor
        : undefined,
  };
}

function undone(state: State): State {
  const previous = state.past.at(-1);
  return previous === undefined
    ? state
    : {
        ...state,
        present: previous,
        past: state.past.slice(0, -1),
        future: [state.present, ...state.future],
        ...onScreen(state, previous, true),
        lastFailure: state.failedSave,
      };
}

function redone(state: State): State {
  const next = state.future.at(0);
  return next === undefined
    ? state
    : {
        ...state,
        present: next,
        past: [...state.past, state.present],
        future: state.future.slice(1),
        ...onScreen(state, next, true),
        lastFailure: state.failedSave,
      };
}
