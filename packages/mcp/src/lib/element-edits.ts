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
import { Result } from 'effect';
import { z } from 'zod';
import { overlap, type Box } from './canvas-geometry.js';
import { EditFailure } from './operation-failure.js';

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
    'A position and size, or "auto" for the next clear place on the shared grid, outside every box boundary.',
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
 * touches nothing drawn as a box, and those elements, which a boundary's box
 * is drawn above. So neither puts an element in a boundary nobody named, and
 * either is refused where the file's geometry limits leave it no place.
 */
export type AutoPlace = {
  readonly index: number;
  readonly drawn: readonly DrawnElement[];
};

/** Resolves placement without discarding optional model properties. */
export function addedElement(
  input: z.infer<typeof addedElementSchema>,
  place: AutoPlace,
): Result.Result<DrawnElement, EditFailure> {
  const tagged =
    input.tags === undefined
      ? input
      : { ...input, tags: normalizedTags(input.tags) };
  if (tagged.kind === 'trust-boundary') {
    const { shape, ...boundary } = tagged;
    return Result.map(
      shape === 'auto' ? boxAbove(place) : Result.succeed(shape),
      (drawn) => ({ ...boundary, shape: drawn }),
    );
  }
  if (!('placement' in tagged)) return Result.succeed(tagged);
  const { placement, ...element } = tagged;
  return Result.map(nodeGeometry(placement, place), (geometry) => ({
    ...element,
    ...geometry,
  }));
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
): Result.Result<Placement, EditFailure> {
  const held = { element: edit.element, ...accentField(edit) };
  const { placement } = edit;
  if (placement === 'auto' && boundary) {
    return Result.map(boxAbove(place), (shape) => ({ ...held, shape }));
  }
  return placement === 'auto' || 'position' in placement
    ? Result.map(nodeGeometry(placement, place), (geometry) => ({
        ...held,
        ...geometry,
      }))
    : Result.succeed({ ...held, ...placement });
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
): Result.Result<
  Exclude<z.infer<typeof nodeGeometrySchema>, 'auto'>,
  EditFailure
> {
  if (choice !== 'auto') {
    return Result.succeed(choice);
  }
  const taken = drawn
    .flatMap(boxesOf)
    .sort((one, other) => other.size.height - one.size.height);
  for (let at = index; ; at += 1) {
    const place = placeAt(at);
    if (place.position.y > geometryLimits.bound) {
      return noPlace('a `position` and `size`');
    }
    if (!taken.some((box) => overlap(box, place))) {
      return Result.succeed(place);
    }
  }
}

function noPlace(instead: string): Result.Result<never, EditFailure> {
  return Result.fail(
    EditFailure.RefusedChange({
      reason: `the drawing leaves no \`"auto"\` place within the limits of a file, so give the element ${instead}`,
    }),
  );
}

/** The box an element is drawn as, or none for a flow or a curve boundary. */
export function boxesOf(element: DrawnElement): readonly Box[] {
  if (element.kind === 'flow') {
    return [];
  }
  if (element.kind === 'trust-boundary') {
    return element.shape.kind === 'box' ? [element.shape] : [];
  }
  return [element];
}

const boxGap = 80;

function boxAbove({
  drawn,
}: AutoPlace): Result.Result<BoundaryShape, EditFailure> {
  const points = drawn.flatMap(pointsOf);
  const { x, y } = autoPlacement(0);
  const position = {
    x: points.reduce((least, point) => Math.min(least, point.x), x),
    y:
      points.reduce((least, point) => Math.min(least, point.y), y) -
      boxGap -
      autoExtent.height,
  };
  return position.y < -geometryLimits.bound
    ? noPlace('a box or a curve as its `shape`')
    : Result.succeed({ kind: 'box', position, size: autoExtent });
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
