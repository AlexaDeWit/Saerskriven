import type { Locale } from '@saerskriven/i18n';
import type {
  DetectionFailure,
  Divergence,
  ImportFormat,
  ReadFailure,
  RetainedSource,
} from '@saerskriven/formats';
import type {
  Accent,
  Assumption,
  AssumptionId,
  AssumptionStatus,
  BoundaryShape,
  Decimals,
  Diagram,
  DiagramId,
  DrawnElement,
  ElementDetailsChange,
  ElementId,
  ElementProperties,
  Mitigation,
  MitigationId,
  MitigationStatus,
  Model,
  ModelMetadataChange,
  Placement,
  Point,
  Side,
  Size,
  Threat,
  ThreatId,
} from '@saerskriven/model';
import { Data } from 'effect';
import type { InlineEditor, State } from './state.js';
import type { SyncedState } from './sync.js';

/**
 * Every state change the reducer accepts. An edit of an element's geometry or
 * accent carries `diagramId`, the diagram on screen it was made on. An edit
 * that writes geometry carries `decimals`, the count its model operation
 * stores at, and says `undefined` where it means the operation to store what
 * it computes. `Converted` makes the open file, in a format that leaves
 * something off, a Saerskriven model under `name` with nothing saved yet.
 * `Saved` carries the model that was written, which an edit made during the
 * write has already left behind. `Joined` gives the model on screen the steps
 * another tab took before this one opened. `Closed` starts a new model in `locale`.
 */
export type Action = Data.TaggedEnum<{
  SetElementProperties: {
    readonly elementId: ElementId;
    readonly properties: ElementProperties;
  };
  SetElementDetails: {
    readonly elementId: ElementId;
    readonly change: ElementDetailsChange;
  };
  SetAccent: {
    readonly diagramId: DiagramId;
    readonly elementIds: readonly ElementId[];
    readonly accent: Accent | undefined;
  };
  AddElement: {
    readonly diagramId: DiagramId;
    readonly element: DrawnElement;
    readonly decimals: Decimals | undefined;
  };
  PlaceElements: {
    readonly diagramId: DiagramId;
    readonly placements: readonly Placement[];
    readonly decimals: Decimals | undefined;
  };
  MergeElements: {
    readonly elementId: ElementId;
    readonly intoId: ElementId;
  };
  InsertFragment: { readonly diagramId: DiagramId; readonly fragment: Model };
  ArrangeElements: {
    readonly diagramId: DiagramId;
    readonly moves: readonly {
      readonly elementId: ElementId;
      readonly offset: Point;
    }[];
    readonly decimals: Decimals | undefined;
  };
  ReconnectFlow: {
    readonly diagramId: DiagramId;
    readonly elementId: ElementId;
    readonly side: 'source' | 'target';
    readonly endpointId: ElementId;
    readonly anchor?: Side;
  };
  SetFlowDirection: {
    readonly elementId: ElementId;
    readonly bidirectional: boolean;
  };
  SetFlowEndPosition: {
    readonly diagramId: DiagramId;
    readonly elementId: ElementId;
    readonly side: 'source' | 'target';
    readonly position: Point;
    readonly decimals: Decimals | undefined;
  };
  SetAwayEndPosition: {
    readonly diagramId: DiagramId;
    readonly elementId: ElementId;
    readonly side: 'source' | 'target';
    readonly position: Point;
    readonly decimals: Decimals | undefined;
  };
  ReverseFlow: { readonly elementId: ElementId };
  SetBoundaryShape: {
    readonly diagramId: DiagramId;
    readonly elementId: ElementId;
    readonly shape: BoundaryShape;
    readonly decimals: Decimals | undefined;
  };
  RemoveElements: {
    readonly elementIds: readonly ElementId[];
    readonly decimals: Decimals | undefined;
  };
  DeleteFromDiagram: {
    readonly diagramId: DiagramId;
    readonly elementIds: readonly ElementId[];
    readonly decimals: Decimals | undefined;
  };
  MoveElement: {
    readonly diagramId: DiagramId;
    readonly elementId: ElementId;
    readonly offset: Point;
    readonly decimals: Decimals | undefined;
  };
  MoveElements: {
    readonly diagramId: DiagramId;
    readonly elementIds: readonly ElementId[];
    readonly offset: Point;
    readonly decimals: Decimals | undefined;
  };
  ResizeElement: {
    readonly diagramId: DiagramId;
    readonly elementId: ElementId;
    readonly offset: Point;
    readonly size: Size;
    readonly decimals: Decimals | undefined;
  };
  RenameElement: { readonly elementId: ElementId; readonly name: string };
  EditNote: { readonly elementId: ElementId; readonly text: string };
  SetFlowWaypoints: {
    readonly diagramId: DiagramId;
    readonly elementId: ElementId;
    readonly waypoints: readonly Point[];
    readonly decimals: Decimals | undefined;
  };
  AddThreat: { readonly threat: Threat };
  RemoveThreat: { readonly threatId: ThreatId };
  ReplaceThreat: { readonly threat: Threat };
  AttachThreat: { readonly threatId: ThreatId; readonly elementId: ElementId };
  DetachThreat: { readonly threatId: ThreatId; readonly elementId: ElementId };
  LinkThreatToModel: { readonly threatId: ThreatId };
  UnlinkThreatFromModel: { readonly threatId: ThreatId };
  AddMitigation: { readonly mitigation: Mitigation };
  ReplaceMitigation: { readonly mitigation: Mitigation };
  LinkMitigation: {
    readonly mitigationId: MitigationId;
    readonly threatId: ThreatId;
  };
  UnlinkMitigation: {
    readonly mitigationId: MitigationId;
    readonly threatId: ThreatId;
  };
  SetMitigationStatus: {
    readonly mitigationId: MitigationId;
    readonly status: MitigationStatus;
  };
  AddAssumption: { readonly assumption: Assumption };
  ReplaceAssumption: { readonly assumption: Assumption };
  LinkAssumption: {
    readonly assumptionId: AssumptionId;
    readonly threatId: ThreatId;
  };
  UnlinkAssumption: {
    readonly assumptionId: AssumptionId;
    readonly threatId: ThreatId;
  };
  SetAssumptionStatus: {
    readonly assumptionId: AssumptionId;
    readonly status: AssumptionStatus;
  };
  LinkAssumptionToElement: {
    readonly assumptionId: AssumptionId;
    readonly elementId: ElementId;
  };
  UnlinkAssumptionFromElement: {
    readonly assumptionId: AssumptionId;
    readonly elementId: ElementId;
  };
  LinkAssumptionToModel: { readonly assumptionId: AssumptionId };
  UnlinkAssumptionFromModel: { readonly assumptionId: AssumptionId };
  SetModelMetadata: { readonly change: ModelMetadataChange };
  AddDiagram: { readonly diagram: Pick<Diagram, 'id' | 'title'> };
  RenameDiagram: { readonly diagramId: DiagramId; readonly title: string };
  MoveDiagram: {
    readonly diagramId: DiagramId;
    readonly towards: 'start' | 'end';
  };
  DeleteDiagram: {
    readonly diagramId: DiagramId;
    readonly decimals: Decimals | undefined;
  };
  Undo: {};
  Redo: {};
  SelectDiagram: { readonly diagramId: DiagramId };
  Select: { readonly elementIds: readonly ElementId[] };
  ShowModelPanel: {};
  HideModelPanel: {};
  InlineEditing: { readonly editor: InlineEditor | undefined };
  Opened: {
    readonly model: Model;
    readonly name: string;
    readonly source: RetainedSource;
    readonly divergences: readonly Divergence[];
  };
  Imported: {
    readonly model: Model;
    readonly name: string;
    readonly format: ImportFormat;
    readonly divergences: readonly Divergence[];
  };
  Saved: {
    readonly model: Model;
    readonly name: string;
    readonly source: RetainedSource;
  };
  Converted: { readonly name: string };
  Closed: { readonly locale: Locale };
  Followed: { readonly state: SyncedState };
  Joined: { readonly history: Pick<State, 'past' | 'future' | 'saved'> };
  ReadFailed: {
    readonly name: string;
    readonly failure: ReadFailure | DetectionFailure;
  };
  OpenRefused: { readonly reason: string };
  SaveRefused: { readonly name: string; readonly reason: string };
  RecentFileGone: { readonly name: string };
  DismissFailure: {};
}>;

/** Constructors and matching helpers for store actions. */
export const Action = Data.taggedEnum<Action>();
