import { placeElements, routeFlows } from '@saerskriven/canvas';
import {
  OperationFailure,
  acceptedTextSchema,
  accentSchema,
  addDiagram,
  addElement,
  addRelationship,
  assumptionIdSchema,
  boundaryShapeSchema,
  diagramIdSchema,
  diagramsNamed,
  diagramsOf,
  droppedRecords,
  droppedThreats,
  editNote,
  elementDetailsChangeSchema,
  elementIdSchema,
  elementsToPlace,
  flowsToRoute,
  mergeElements,
  mergeOutcome,
  modelMetadataChangeSchema,
  moveElement,
  placeElement,
  pointSchema,
  reconnectFlow,
  removeDiagram,
  removeElement,
  removeRelationship,
  renameDiagram,
  renameElement,
  resizeElement,
  reverseFlow,
  setAccent,
  setBoundaryShape,
  setElementBoxes,
  setFlowDirection,
  setFlowEndPosition,
  setFlowRoutes,
  setFlowWaypoints,
  setModelMetadata,
  setElementDetails,
  setElementProperties,
  unresolvedReferences,
  sideSchema,
  sizeSchema,
  threatIdSchema,
  unplaceElement,
  waypointsSchema,
  type DiagramId,
  type Model,
  type ParseIssue,
  type RecordReference,
  type Threat,
} from '@saerskriven/model';
import { Result } from 'effect';
import { z } from 'zod';
import {
  addedElement,
  addedElementSchema,
  consistentPropertyEdit,
  keptLinksField,
  keptTagsField,
  diagramNaming,
  editedProperties,
  placementEditSchema,
  placementFor,
  propertyEditSchema,
} from './element-edits.js';
import { flowEndSchema } from './element-rows.js';
import {
  EditFailure,
  describeEditRefusal,
  unappliedEdit,
  type ReferenceHolder,
} from './operation-failure.js';
import {
  applyRegisterEdit,
  isRegisterEdit,
  registerEditSchemas,
} from './register-edits.js';

const noAccent = 'none';

const elementEditSchema = z.object({
  element: elementIdSchema.describe('The id of the element to edit.'),
});

const relationshipEditSchema = elementEditSchema.extend({
  list: z
    .enum(['containedElements', 'crossingFlows', 'trustBoundaryIds'])
    .describe(
      "The relationship list: a trust boundary's `containedElements` or `crossingFlows`, or a flow's `trustBoundaryIds`.",
    ),
  related: elementIdSchema.describe(
    'The id to add to or take out of the list.',
  ),
});

const diagramEditSchema = z.object({
  diagram: diagramIdSchema.describe(`The diagram. ${diagramNaming}`),
});

const onDiagramSchema = z.object({
  diagram: diagramIdSchema
    .optional()
    .describe(
      `The diagram whose drawing the edit changes. ${diagramNaming} Needed only for an element on more than one diagram, which the edit refuses without it.`,
    ),
});

const drawnEditSchema = elementEditSchema.extend(onDiagramSchema.shape);

/**
 * `add_*` and `replace_*` edits take whole records. Every other edit changes
 * only what it names. The threat, mitigation and assumption variants are
 * {@link registerEditSchemas}.
 */
export const modelEditSchema = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('add_element'),
    diagram: diagramIdSchema.describe(
      `The diagram the element joins. ${diagramNaming}`,
    ),
    element: addedElementSchema,
  }),
  elementEditSchema
    .extend(propertyEditSchema.shape)
    .extend({
      op: z.literal('set_element_properties'),
    })
    .refine(consistentPropertyEdit, {
      message:
        'Unset fields must belong to the element kind and cannot also have a value.',
    }),
  relationshipEditSchema.extend({ op: z.literal('add_relationship') }),
  relationshipEditSchema.extend({ op: z.literal('remove_relationship') }),
  elementEditSchema.extend({ op: z.literal('remove_element') }),
  placementEditSchema.extend({ op: z.literal('place_element') }),
  elementEditSchema.extend({
    op: z.literal('unplace_element'),
    diagram: diagramIdSchema.describe(
      `The diagram to take the element off. ${diagramNaming}`,
    ),
  }),
  elementEditSchema.extend({
    op: z.literal('merge_elements'),
    element: elementIdSchema.describe(
      'The id of the element to merge, which the model no longer holds afterwards.',
    ),
    into: elementIdSchema.describe(
      'The id of the element of the same kind it merges into, which keeps its id, name, details and properties.',
    ),
  }),
  drawnEditSchema.extend({
    op: z.literal('move_element'),
    offset: pointSchema.describe('How far to translate the element.'),
  }),
  drawnEditSchema.extend({
    op: z.literal('resize_element'),
    size: sizeSchema,
  }),
  drawnEditSchema.extend({
    op: z.literal('set_boundary_shape'),
    shape: boundaryShapeSchema.describe(
      'A box with its position and size, or a curve through at least two points, replacing the shape the trust boundary has whichever of the two it is.',
    ),
  }),
  elementEditSchema.extend({
    op: z.literal('rename_element'),
    name: acceptedTextSchema,
  }),
  elementEditSchema.extend({
    op: z.literal('edit_note'),
    text: acceptedTextSchema,
  }),
  elementEditSchema.extend(elementDetailsChangeSchema.shape).extend({
    op: z.literal('set_element_details'),
    links: keptLinksField,
    tags: keptTagsField,
  }),
  onDiagramSchema.extend({
    op: z.literal('set_accent'),
    elements: z
      .array(elementIdSchema)
      .min(1)
      .describe('The ids of the elements whose accent is set or cleared.'),
    accent: z
      .union([accentSchema, z.literal(noAccent)])
      .describe(
        'The accent key every named element takes, `s1` to `s4` strong or `l1` to `l4` light, or "none" to clear theirs.',
      ),
  }),
  drawnEditSchema.extend({
    op: z.literal('set_flow_waypoints'),
    waypoints: waypointsSchema,
  }),
  elementEditSchema.extend({
    op: z.literal('set_flow_direction'),
    bidirectional: z
      .boolean()
      .describe(
        'Whether data moves both ways along the flow. The flow keeps its id, so the threats attached to it stay attached.',
      ),
  }),
  drawnEditSchema.extend({
    op: z.literal('reconnect_flow'),
    diagram: onDiagramSchema.shape.diagram.describe(
      `The diagram whose drawing \`anchor\` pins the end on, which has to place \`endpoint\`. ${diagramNaming} Needed only for a flow on more than one diagram, which the edit refuses without it.`,
    ),
    side: flowEndSchema,
    endpoint: elementIdSchema.describe(
      'The actor, process or store the end moves to.',
    ),
    anchor: sideSchema
      .optional()
      .describe(
        'The side of the endpoint the flow fastens to. Left out, the renderer chooses.',
      ),
  }),
  drawnEditSchema.extend({
    op: z.literal('set_flow_end_position'),
    side: flowEndSchema,
    position: pointSchema.describe(
      'The canvas position the end is freed at, or moved to where it is free already.',
    ),
  }),
  elementEditSchema.extend({ op: z.literal('reverse_flow') }),
  diagramEditSchema.extend({
    op: z.literal('route_flows'),
    elements: z
      .array(elementIdSchema)
      .min(1)
      .optional()
      .describe(
        'Route the flows with an end attached to one of these elements of the diagram.',
      ),
    flows: z
      .array(elementIdSchema)
      .min(1)
      .optional()
      .describe('Route these flows of the diagram.'),
  }),
  diagramEditSchema.extend({
    op: z.literal('lay_out_diagram'),
    elements: z
      .array(elementIdSchema)
      .min(1)
      .optional()
      .describe(
        'Move only these actors, processes, stores, notes and box boundaries, a boundary with all it holds. Default: all of them.',
      ),
    pinned: z
      .array(elementIdSchema)
      .min(1)
      .optional()
      .describe('Keep these where they are.'),
    direction: z
      .enum(['right', 'down'])
      .optional()
      .describe('The way flows run from layer to layer. Default right.'),
  }),
  ...registerEditSchemas,
  z.object({
    op: z.literal('add_diagram'),
    diagram: diagramIdSchema.describe('The id of the new diagram.'),
    title: acceptedTextSchema,
  }),
  diagramEditSchema.extend({
    op: z.literal('rename_diagram'),
    title: acceptedTextSchema,
  }),
  diagramEditSchema.extend({ op: z.literal('remove_diagram') }),
  modelMetadataChangeSchema
    .extend({ op: z.literal('set_model_metadata') })
    .describe(
      'Sets any of the model title, owner, description and contributors. A field left out keeps its value, and `contributors` replaces the whole list.',
    ),
]);

/** One edit of a batch. */
export type ModelEdit = z.infer<typeof modelEditSchema>;

/** Edit names follow the schema so tool documentation cannot omit a variant. */
export const editOps: readonly ModelEdit['op'][] = modelEditSchema.options.map(
  (option) => option.shape.op.value,
);

/** Which edit of a batch the server or the model refused, and why. */
export type RefusedEdit = {
  readonly index: number;
  readonly failure: OperationFailure | EditFailure;
};

/** What one `merge_elements` edit of a batch moved onto the element it kept, and dropped. */
export const mergeReportSchema = z.object({
  element: elementIdSchema.describe(
    'The element merged, which the model no longer holds.',
  ),
  into: elementIdSchema.describe(
    'The element it merged into, which kept its id, name, details and properties.',
  ),
  movedOn: z
    .array(diagramIdSchema)
    .describe(
      'The diagrams whose drawing of `element` became the drawing of `into`, with its geometry and accent.',
    ),
  droppedOn: z
    .array(diagramIdSchema)
    .describe(
      'The diagrams that already drew `into`, where the drawing of `element` was dropped and its flows there attach to `into`.',
    ),
  threats: z
    .array(threatIdSchema)
    .describe('The threats attached to `element`, which attach to `into`.'),
  assumptions: z
    .array(assumptionIdSchema)
    .describe('The assumptions linking `element`, which link `into`.'),
  flows: z
    .array(elementIdSchema)
    .describe(
      'The flows with an end attached to `element`, which attach to `into`.',
    ),
});

/** What one `merge_elements` edit moved and dropped. */
export type MergeReport = z.infer<typeof mergeReportSchema>;

/**
 * A batch applied: the model it produced, the records and threats it culled,
 * and what each merge of it moved and dropped.
 */
export type AppliedBatch = {
  readonly model: Model;
  readonly culled: readonly RecordReference[];
  readonly culledThreats: readonly Threat[];
  readonly merged: readonly MergeReport[];
};

/**
 * One step of a batch: the edits it makes, worked out from the model as the
 * steps before it left it, so a step can patch a record an earlier step
 * added. A refusal is the step's own.
 */
export type EditStep = (
  model: Model,
) => Result.Result<readonly ModelEdit[], OperationFailure | EditFailure>;

/**
 * Applies a batch in order and returns its first refusal. An edit may store
 * an id that names something a later edit of the batch adds: whether each
 * stored id names something is checked once the last edit has run, and a
 * reference that still names nothing refuses the batch at the edit that
 * stored it (`UnresolvedReference`). Every other check runs at its edit.
 * `culled` names, once each, every record an edit other than
 * `remove_mitigation` or `remove_assumption` took out of the model, and
 * `culledThreats` every threat an edit other than `remove_threat` did, in
 * both cases where the model the batch started from held it. `merged`
 * reports each `merge_elements` edit in order, read from the model the edit
 * applied to. The caller owns file writes.
 */
export function applyEdits(
  model: Model,
  edits: readonly ModelEdit[],
): Result.Result<AppliedBatch, RefusedEdit> {
  return applySteps(
    model,
    edits.map((edit) => () => Result.succeed([edit])),
  );
}

/**
 * {@link applyEdits} over steps, each expanded against the model the steps
 * before it produced. A refusal names the step's index, whichever of its
 * edits was refused.
 */
export function applySteps(
  model: Model,
  steps: readonly EditStep[],
): Result.Result<AppliedBatch, RefusedEdit> {
  const heldRecords = new Set([
    ...model.mitigations.map(({ id }) => recordKey({ kind: 'mitigation', id })),
    ...model.assumptions.map(({ id }) => recordKey({ kind: 'assumption', id })),
  ]);
  const heldThreats = new Set<string>(model.threats.map(({ id }) => id));
  return Result.flatMap(
    steps.reduce<Result.Result<RunningBatch, RefusedEdit>>(
      (carried, step, index) =>
        Result.flatMap(carried, (batch) =>
          Result.flatMap(
            Result.mapError(step(batch.model), (failure) => ({
              index,
              failure,
            })),
            (edits) =>
              edits.reduce<Result.Result<RunningBatch, RefusedEdit>>(
                (within, edit) =>
                  Result.flatMap(within, (running) =>
                    appliedTo(running, edit, index),
                  ),
                Result.succeed(batch),
              ),
          ),
        ),
      Result.succeed({
        model,
        culled: [],
        culledThreats: [],
        merged: [],
        stored: new Map(),
      }),
    ),
    (batch) => {
      const unresolved = firstUnresolved(batch);
      return unresolved === undefined
        ? Result.succeed({
            model: batch.model,
            culled: firstOfEach(batch.culled, recordKey, heldRecords),
            culledThreats: firstOfEach(
              batch.culledThreats,
              (threat) => threat.id,
              heldThreats,
            ),
            merged: batch.merged,
          })
        : Result.fail(unresolved);
    },
  );
}

function appliedTo(
  batch: RunningBatch,
  edit: ModelEdit,
  index: number,
): Result.Result<RunningBatch, RefusedEdit> {
  return Result.mapBoth(applyEdit(batch.model, edit), {
    onFailure: (failure) => ({ index, failure }),
    onSuccess: (next) => ({
      model: next,
      culled: [
        ...batch.culled,
        ...(isRecordRemoval(edit) ? [] : droppedRecords(batch.model, next)),
      ],
      culledThreats: [
        ...batch.culledThreats,
        ...(edit.op === 'remove_threat'
          ? []
          : droppedThreats(batch.model, next)),
      ],
      merged:
        edit.op === 'merge_elements'
          ? [...batch.merged, mergeReport(batch.model, edit)]
          : batch.merged,
      stored: storedBy(batch.stored, next, index),
    }),
  });
}

type RunningBatch = AppliedBatch & {
  readonly stored: ReadonlyMap<string, number>;
};

function storedBy(
  stored: ReadonlyMap<string, number>,
  model: Model,
  index: number,
): ReadonlyMap<string, number> {
  return new Map(
    unresolvedReferences(model).map((issue) => {
      const key = unresolvedKey(model, issue);
      return [key, stored.get(key) ?? index];
    }),
  );
}

function firstUnresolved(batch: RunningBatch): RefusedEdit | undefined {
  const first = unresolvedReferences(batch.model)
    .map((issue) => ({
      issue,
      index: batch.stored.get(unresolvedKey(batch.model, issue)) ?? 0,
    }))
    .reduce<{ issue: ParseIssue; index: number } | undefined>(
      (earliest, candidate) =>
        earliest === undefined || candidate.index < earliest.index
          ? candidate
          : earliest,
      undefined,
    );
  return first === undefined
    ? undefined
    : {
        index: first.index,
        failure: EditFailure.UnresolvedReference({
          holder: referenceHolder(batch.model, first.issue),
          issue: { ...first.issue, path: first.issue.path.slice(2) },
        }),
      };
}

function unresolvedKey(model: Model, issue: ParseIssue): string {
  const { kind, id } = referenceHolder(model, issue);
  const [, , field] = issue.path;
  return JSON.stringify([kind, id, field, issue.detail]);
}

function referenceHolder(model: Model, issue: ParseIssue): ReferenceHolder {
  const [register, at] = issue.path;
  const position = typeof at === 'number' ? at : -1;
  switch (register) {
    case 'threats':
      return { kind: 'threat', id: model.threats[position]?.id ?? '' };
    case 'mitigations':
      return { kind: 'mitigation', id: model.mitigations[position]?.id ?? '' };
    case 'assumptions':
      return { kind: 'assumption', id: model.assumptions[position]?.id ?? '' };
    default:
      return { kind: 'element', id: model.elements[position]?.id ?? '' };
  }
}

/** Which edit was refused and what was said of it, as lines for a result. */
export function renderRefusedEdit(
  refused: RefusedEdit,
  noun: 'edit' | 'change' = 'edit',
  opAt?: (index: number) => string,
): readonly string[] {
  const op = opAt === undefined ? '' : ` (${opAt(refused.index)})`;
  return [
    `The ${noun} at index ${String(refused.index)}${op} was refused, so none of the batch was applied and the file is as it was.`,
    describeEditRefusal(refused.failure, noun),
  ];
}

function applyEdit(
  model: Model,
  edit: ModelEdit,
): Result.Result<Model, OperationFailure | EditFailure> {
  return Result.flatMap(onDiagramNamed(model, edit), (named) =>
    edited(model, named),
  );
}

function edited(
  model: Model,
  edit: ModelEdit,
): Result.Result<Model, OperationFailure> {
  if (isRegisterEdit(edit)) {
    return applyRegisterEdit(model, edit);
  }
  switch (edit.op) {
    case 'add_element':
      return addElement(
        model,
        edit.diagram,
        addedElement(edit.element, placementIndex(model, edit.diagram)),
        undefined,
        'later',
      );
    case 'set_element_properties':
      return setElementProperties(
        model,
        edit.element,
        editedProperties(edit),
        'later',
      );
    case 'add_relationship':
      return addRelationship(
        model,
        edit.element,
        edit.list,
        edit.related,
        'later',
      );
    case 'remove_relationship':
      return removeRelationship(
        model,
        edit.element,
        edit.list,
        edit.related,
        'later',
      );
    case 'remove_element':
      return removeElement(model, edit.element);
    case 'place_element':
      return placeElement(
        model,
        edit.diagram,
        placementFor(edit, placementIndex(model, edit.diagram)),
      );
    case 'unplace_element':
      return unplaceElement(model, edit.diagram, edit.element);
    case 'merge_elements':
      return mergeElements(model, edit.element, edit.into);
    case 'move_element':
      return onItsDiagram(model, edit, (diagram) =>
        moveElement(model, diagram, edit.element, edit.offset),
      );
    case 'resize_element':
      return onItsDiagram(model, edit, (diagram) =>
        resizeElement(model, diagram, edit.element, edit.size),
      );
    case 'set_boundary_shape':
      return onItsDiagram(model, edit, (diagram) =>
        setBoundaryShape(model, diagram, edit.element, edit.shape),
      );
    case 'rename_element':
      return renameElement(model, edit.element, edit.name);
    case 'edit_note':
      return editNote(model, edit.element, edit.text);
    case 'set_element_details':
      return setElementDetails(model, edit.element, edit);
    case 'set_accent':
      return accented(model, edit);
    case 'set_flow_waypoints':
      return onItsDiagram(model, edit, (diagram) =>
        setFlowWaypoints(model, diagram, edit.element, edit.waypoints),
      );
    case 'set_flow_direction':
      return setFlowDirection(model, edit.element, edit.bidirectional);
    case 'reconnect_flow':
      return onItsDiagram(model, edit, (diagram) =>
        reconnectFlow(
          model,
          diagram,
          edit.element,
          edit.side,
          edit.endpoint,
          edit.anchor,
        ),
      );
    case 'set_flow_end_position':
      return onItsDiagram(model, edit, (diagram) =>
        setFlowEndPosition(
          model,
          diagram,
          edit.element,
          edit.side,
          edit.position,
        ),
      );
    case 'reverse_flow':
      return reverseFlow(model, edit.element);
    case 'route_flows':
      return routedFlows(model, edit);
    case 'lay_out_diagram':
      return laidOutDiagram(model, edit);
    case 'add_diagram':
      return addDiagram(model, { id: edit.diagram, title: edit.title });
    case 'rename_diagram':
      return renameDiagram(model, edit.diagram, edit.title);
    case 'remove_diagram':
      return removeDiagram(model, edit.diagram);
    case 'set_model_metadata':
      return setModelMetadata(model, edit);
    default:
      return unappliedEdit(edit);
  }
}

function onDiagramNamed<
  Edit extends {
    readonly op: string;
    readonly diagram?: DiagramId | undefined;
  },
>(model: Model, edit: Edit): Result.Result<Edit, EditFailure> {
  if (edit.op === 'add_diagram' || edit.diagram === undefined) {
    return Result.succeed(edit);
  }
  const named = diagramsNamed(model.diagrams, edit.diagram);
  const [first] = named;
  if (first === undefined) {
    return Result.succeed(edit);
  }
  return first.id === edit.diagram || named.length === 1
    ? Result.succeed({ ...edit, diagram: first.id })
    : Result.fail(
        EditFailure.AmbiguousDiagram({
          name: edit.diagram,
          diagramIds: named.map(({ id }) => id),
        }),
      );
}

function placementIndex(model: Model, diagramId: string): number {
  return (
    model.diagrams.find((diagram) => diagram.id === diagramId)?.placements
      .length ?? 0
  );
}

function onItsDiagram(
  model: Model,
  { element: elementId, diagram: named }: z.infer<typeof drawnEditSchema>,
  edit: (diagramId: DiagramId) => Result.Result<Model, OperationFailure>,
): Result.Result<Model, OperationFailure> {
  if (named !== undefined) {
    return edit(named);
  }
  const diagrams = diagramsOf(model, elementId);
  const [diagram] = diagrams;
  if (diagram === undefined) {
    return Result.fail(OperationFailure.UnknownElement({ elementId }));
  }
  return diagrams.length === 1
    ? edit(diagram.id)
    : Result.fail(
        OperationFailure.ElementOnSeveralDiagrams({
          elementId,
          diagramIds: diagrams.map(({ id }) => id),
        }),
      );
}

function routedFlows(
  model: Model,
  edit: Extract<ModelEdit, { op: 'route_flows' }>,
): Result.Result<Model, OperationFailure> {
  return Result.flatMap(
    flowsToRoute(model, edit.diagram, edit),
    (flows): Result.Result<Model, OperationFailure> => {
      const diagram = model.diagrams.find(({ id }) => id === edit.diagram);
      return diagram === undefined
        ? Result.succeed(model)
        : setFlowRoutes(model, diagram.id, routeFlows(diagram, model, flows));
    },
  );
}

function laidOutDiagram(
  model: Model,
  edit: Extract<ModelEdit, { op: 'lay_out_diagram' }>,
): Result.Result<Model, OperationFailure> {
  return Result.flatMap(
    elementsToPlace(model, edit.diagram, edit),
    ({ elements, pinned }): Result.Result<Model, OperationFailure> => {
      const diagram = model.diagrams.find(({ id }) => id === edit.diagram);
      if (diagram === undefined) {
        return Result.succeed(model);
      }
      const boxes = placeElements(diagram, model, {
        elements,
        pinned,
        direction: edit.direction,
      });
      return Result.flatMap(
        setElementBoxes(model, diagram.id, boxes),
        (placed): Result.Result<Model, OperationFailure> =>
          Result.flatMap(
            flowsToRoute(placed, diagram.id, {}),
            (flows): Result.Result<Model, OperationFailure> => {
              const drawn = placed.diagrams.find(({ id }) => id === diagram.id);
              return drawn === undefined
                ? Result.succeed(placed)
                : setFlowRoutes(
                    placed,
                    diagram.id,
                    routeFlows(drawn, placed, flows),
                  );
            },
          ),
      );
    },
  );
}

function accented(
  model: Model,
  edit: Extract<ModelEdit, { op: 'set_accent' }>,
): Result.Result<Model, OperationFailure> {
  const accent = edit.accent === noAccent ? undefined : edit.accent;
  return edit.elements.reduce<Result.Result<Model, OperationFailure>>(
    (outcome, element) =>
      Result.flatMap(outcome, (current) =>
        onItsDiagram(current, { element, diagram: edit.diagram }, (diagram) =>
          setAccent(current, diagram, [element], accent),
        ),
      ),
    Result.succeed(model),
  );
}

function mergeReport(
  model: Model,
  { element, into }: Extract<ModelEdit, { op: 'merge_elements' }>,
): MergeReport {
  const outcome = mergeOutcome(model, element, into);
  return {
    element,
    into,
    movedOn: outcome.moved.map(({ id }) => id),
    droppedOn: outcome.dropped.map(({ id }) => id),
    threats: [...outcome.threats],
    assumptions: [...outcome.assumptions],
    flows: [...outcome.flows],
  };
}

function isRecordRemoval(edit: ModelEdit): boolean {
  return edit.op === 'remove_mitigation' || edit.op === 'remove_assumption';
}

function recordKey(record: RecordReference): string {
  return `${record.kind} ${record.id}`;
}

function firstOfEach<Culled>(
  culled: readonly Culled[],
  key: (item: Culled) => string,
  held: ReadonlySet<string>,
): Culled[] {
  return [
    ...new Map(
      culled
        .filter((item) => held.has(key(item)))
        .map((item) => [key(item), item]),
    ).values(),
  ];
}
