import {
  acceptedTextSchema,
  accentField,
  linksSchema,
  givenTagsSchema,
  normalizedTags,
  accentSchema,
  autoExtent,
  autoPlacement,
  boundaryPlacementSchema,
  boundaryShapeSchema,
  diagramIdSchema,
  drawnActorSchema,
  drawnFlowSchema,
  drawnProcessSchema,
  drawnStoreSchema,
  drawnTextSchema,
  drawnTrustBoundarySchema,
  elementIdSchema,
  elementPropertiesSchema,
  flowPlacementSchema,
  geometryLimits,
  nodePlacementSchema,
  waypointsSchema,
  type BoundaryShape,
  type DrawnElement,
  type ElementProperties,
  type Placement,
  type Point,
} from '@saerskriven/model';
import { z } from 'zod';
import { overlap, type Box } from './canvas-geometry.js';

/** The `links` an added element, threat, mitigation or assumption takes. */
export const linksField = linksSchema.describe(
  'Links to pages outside the model, such as a source file or a ticket: each a one-line `label` and an absolute http or https `url` with no user name or password. Nothing fetches them.',
);

/** The `tags` an added element or threat takes. */
export const tagsField = givenTagsSchema
  .optional()
  .describe(
    'Tags marking the sets the record belongs to, such as a release, a team or a part of the system: free text, each one line of at most 64 characters, trimmed, matched exactly with case, and kept once where given twice. A tag never changes a status, a severity, a flag or coverage.',
  );

const creationDefaults = z.object({
  id: elementIdSchema,
  name: acceptedTextSchema,
  description: acceptedTextSchema.default(''),
  outOfScope: z.boolean().default(false),
  reasonOutOfScope: acceptedTextSchema.default(''),
  links: linksField,
  tags: tagsField,
});

const nodeGeometrySchema = z.union([
  z.literal('auto'),
  nodePlacementSchema.pick({ position: true, size: true }),
]);

const placedDefaults = creationDefaults.extend({
  placement: nodeGeometrySchema.describe(
    'A position and size, or "auto" for the next place on the shared grid outside every box boundary.',
  ),
});

/** Creation keeps model fields, replacing node geometry with the placement choice. */
export const addedElementSchema = z.discriminatedUnion('kind', [
  drawnActorSchema
    .omit({ position: true, size: true })
    .extend(placedDefaults.shape),
  drawnProcessSchema
    .omit({ position: true, size: true })
    .extend(placedDefaults.shape),
  drawnStoreSchema
    .omit({ position: true, size: true })
    .extend(placedDefaults.shape),
  drawnTextSchema
    .omit({ position: true, size: true })
    .extend(placedDefaults.shape),
  drawnTrustBoundarySchema.extend(creationDefaults.shape).extend({
    shape: z
      .union([z.literal('auto'), boundaryShapeSchema])
      .describe(
        'A box or a curve, or, on a new boundary, "auto" for an empty box above the drawing, to fill with lay_out_diagram and its `contain`.',
      ),
  }),
  drawnFlowSchema.extend(creationDefaults.shape).extend({
    waypoints: waypointsSchema.default([]),
    bidirectional: z.boolean().default(false),
  }),
]);

const propertyNames = [
  ...new Set(
    elementPropertiesSchema.options.flatMap(
      (variant) => variant.keyof().options,
    ),
  ),
].filter((name) => name !== 'kind');

/** JSON names cleared fields explicitly because it cannot encode undefined. */
export const propertyEditSchema = z.object({
  properties: elementPropertiesSchema,
  unset: z.array(z.enum(propertyNames)).optional(),
});

/** Clearing uses only this kind's fields and cannot also assign them. */
export function consistentPropertyEdit(
  input: z.infer<typeof propertyEditSchema>,
): boolean {
  const allowed = new Set<string>(
    elementPropertiesSchema.options.flatMap((variant) =>
      variant.shape.kind.value === input.properties.kind
        ? variant.keyof().options
        : [],
    ),
  );
  return (input.unset ?? []).every(
    (field) => allowed.has(field) && !Object.hasOwn(input.properties, field),
  );
}

/**
 * What `place_element` takes: an element the model holds, the diagram to
 * place it on, and its geometry and accent there. The geometry is a node's
 * as `add_element` takes it, a trust boundary's shape, or a flow's route,
 * whose ends hold what a placement's ends hold, since which element each end
 * attaches to is the flow's.
 */
export const placementEditSchema = z.object({
  element: elementIdSchema,
  diagram: diagramIdSchema,
  placement: z.union([
    nodeGeometrySchema,
    boundaryPlacementSchema.pick({ shape: true }),
    flowPlacementSchema
      .pick({ source: true, target: true })
      .extend({ waypoints: waypointsSchema.default([]) }),
  ]),
  accent: accentSchema.optional(),
});

/**
 * What an `"auto"` place is worked out from: how many elements the diagram
 * draws, from which a node takes the first place on the shared grid that
 * touches no box boundary, and those elements, which a boundary's box is
 * drawn above. So neither puts an element in a boundary nobody named.
 */
export type AutoPlace = {
  readonly index: number;
  readonly drawn: readonly DrawnElement[];
};

/** Resolves placement without discarding optional model properties. */
export function addedElement(
  input: z.infer<typeof addedElementSchema>,
  place: AutoPlace,
): DrawnElement {
  const tagged =
    input.tags === undefined
      ? input
      : { ...input, tags: normalizedTags(input.tags) };
  if (tagged.kind === 'trust-boundary') {
    const { shape, ...boundary } = tagged;
    return {
      ...boundary,
      shape: shape === 'auto' ? boxAbove(place.drawn) : shape,
    };
  }
  if (!('placement' in tagged)) return tagged;
  const { placement, ...element } = tagged;
  return { ...element, ...nodeGeometry(placement, place) };
}

/**
 * The placement a `place_element` edit asks for, `"auto"` resolved as
 * {@link addedElement} resolves it for a node or, where `boundary` says the
 * element is one, for a trust boundary.
 */
export function placementFor(
  edit: z.infer<typeof placementEditSchema>,
  place: AutoPlace,
  boundary: boolean,
): Placement {
  const held = { element: edit.element, ...accentField(edit) };
  const { placement } = edit;
  if (placement === 'auto' && boundary) {
    return { ...held, shape: boxAbove(place.drawn) };
  }
  return placement === 'auto' || 'position' in placement
    ? { ...held, ...nodeGeometry(placement, place) }
    : { ...held, ...placement };
}

/** Converts the explicit JSON clearing list into the model's property patch. */
export function editedProperties(
  input: z.infer<typeof propertyEditSchema>,
): ElementProperties {
  return Object.assign(
    { ...input.properties },
    Object.fromEntries((input.unset ?? []).map((field) => [field, undefined])),
  );
}

function placeAt(index: number): Box {
  return { position: autoPlacement(index), size: autoExtent };
}

function nodeGeometry(
  choice: z.infer<typeof nodeGeometrySchema>,
  { index, drawn }: AutoPlace,
): Exclude<z.infer<typeof nodeGeometrySchema>, 'auto'> {
  if (choice !== 'auto') {
    return choice;
  }
  const boxes = drawn.flatMap((element) =>
    element.kind === 'trust-boundary' && element.shape.kind === 'box'
      ? [element.shape]
      : [],
  );
  let at = index;
  while (
    boxes.some((box) => overlap(box, placeAt(at))) &&
    placeAt(at).position.y < geometryLimits.bound
  ) {
    at += 1;
  }
  return placeAt(at);
}

const boxGap = 80;

function boxAbove(drawn: readonly DrawnElement[]): BoundaryShape {
  const points = drawn.flatMap(pointsOf);
  const { x, y } = autoPlacement(0);
  return {
    kind: 'box',
    position: {
      x: points.reduce((least, point) => Math.min(least, point.x), x),
      y:
        points.reduce((least, point) => Math.min(least, point.y), y) -
        boxGap -
        autoExtent.height,
    },
    size: autoExtent,
  };
}

function pointsOf(element: DrawnElement): readonly Point[] {
  switch (element.kind) {
    case 'flow':
      return [
        ...element.waypoints,
        ...[element.source, element.target].flatMap((end) =>
          end.kind === 'attached' ? [] : [end.position],
        ),
      ];
    case 'trust-boundary':
      return element.shape.kind === 'box'
        ? [element.shape.position]
        : element.shape.waypoints;
    case 'actor':
    case 'process':
    case 'store':
    case 'text':
    default:
      return [element.position];
  }
}
