import { sampledCurve } from '@saerskriven/canvas';
import { quotedForTerminal } from '@saerskriven/formats';
import {
  acceptedTextSchema,
  accentField,
  linksSchema,
  givenTagsSchema,
  normalizedTags,
  accentSchema,
  autoExtent,
  autoPlacement,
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
  type ElementId,
  type ElementProperties,
  type Placement,
  type Point,
} from '@saerskriven/model';
import { Result } from 'effect';
import { z } from 'zod';
import { placeBeside } from './beside-place.js';
import { overlap, type Box } from './canvas-geometry.js';
import { EditFailure } from './operation-failure.js';

/** The `links` an added element, threat, mitigation or assumption takes. */
export const linksField = linksSchema.describe(
  'Links to pages outside the model, such as a source file or a ticket: a one-line `label` and an absolute http or https `url` each. Nothing fetches them.',
);

/** The `tags` an added element or threat takes. */
export const tagsField = givenTagsSchema
  .optional()
  .describe(
    'The sets the record belongs to, such as a release or a team: each one line of at most 64 characters, matched exactly with case.',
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

const besideSchema = z.object({ beside: elementIdSchema });

const nodeGeometrySchema = z.union([
  z.literal('auto'),
  besideSchema,
  nodePlacementSchema.pick({ position: true, size: true }),
]);

const placedDefaults = creationDefaults.extend({
  placement: nodeGeometrySchema.describe(
    'A position and size, `{beside}` for the nearest clear place beside an element its diagram draws as a box, or "auto" for the next clear one; both keep outside every box boundary.',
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
      .union([z.literal('auto'), besideSchema, boundaryShapeSchema])
      .describe(
        'A box or a curve, or, on a new boundary, an empty box: `{beside}` for one near an element, "auto" for one above the drawing.',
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
 * attaches to is the flow's. Left out, the element is drawn as another diagram
 * draws it.
 */
export const placementEditSchema = z.object({
  element: elementIdSchema,
  diagram: diagramIdSchema,
  placement: z
    .union([
      nodeGeometrySchema,
      z.object({ shape: z.union([besideSchema, boundaryShapeSchema]) }),
      flowPlacementSchema
        .pick({ source: true, target: true })
        .extend({ waypoints: waypointsSchema.default([]) }),
    ])
    .optional(),
  accent: accentSchema.optional(),
});

/**
 * What an `"auto"` place, or one beside an element, is worked out from: how
 * many elements the diagram draws, from which a node takes the first place on
 * the shared grid that touches nothing drawn as a box, those elements, which a
 * boundary's box is drawn above, and the routes its flows are drawn along. So
 * none puts an element in a boundary nobody named, and each is refused where
 * the file's geometry limits leave it no place.
 */
export type AutoPlace = {
  readonly index: number;
  readonly drawn: readonly DrawnElement[];
  readonly routes: () => readonly (readonly Point[])[];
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
    return Result.map(boundaryShape(shape, place), (drawn) => ({
      ...boundary,
      shape: drawn,
    }));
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
 * element is one, for a trust boundary. An edit that gives none takes
 * `elsewhere`, how another diagram draws the element, with the accent the edit
 * gives where it gives one.
 */
export function placementFor(
  edit: z.infer<typeof placementEditSchema>,
  place: AutoPlace,
  boundary: boolean,
  elsewhere: Placement | undefined,
): Result.Result<Placement, EditFailure> {
  const held = { element: edit.element, ...accentField(edit) };
  const { placement } = edit;
  if (placement === undefined) {
    return elsewhere === undefined
      ? Result.fail(
          EditFailure.RefusedChange({
            reason:
              'no other diagram draws the element, so there is no drawing to copy: give a `placement`',
          }),
        )
      : Result.succeed({ ...elsewhere, ...accentField(edit) });
  }
  if (placement === 'auto' && boundary) {
    return Result.map(boxAbove(place), (shape) => ({ ...held, shape }));
  }
  if (placement === 'auto' || 'position' in placement) {
    return Result.map(nodeGeometry(placement, place), (geometry) => ({
      ...held,
      ...geometry,
    }));
  }
  if ('beside' in placement) {
    return Result.map(besideBox(placement.beside, place), (box) =>
      boundary
        ? { ...held, shape: { kind: 'box', ...box } }
        : { ...held, ...box },
    );
  }
  return 'shape' in placement
    ? Result.map(boundaryShape(placement.shape, place), (shape) => ({
        ...held,
        shape,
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

function besideBox(
  beside: ElementId,
  { drawn, routes }: AutoPlace,
): Result.Result<Box, EditFailure> {
  const [target] = drawn.filter(({ id }) => id === beside).flatMap(boxesOf);
  if (target === undefined) {
    return Result.fail(
      EditFailure.RefusedChange({
        reason: `the diagram draws no box for ${quotedForTerminal(beside)} to place it beside`,
      }),
    );
  }
  const curves = drawn.flatMap((element) =>
    element.kind === 'trust-boundary' && element.shape.kind === 'curve'
      ? [sampledCurve(element.shape.waypoints)]
      : [],
  );
  const place = placeBeside(
    target,
    drawn.filter(({ id }) => id !== beside).flatMap(boxesOf),
    [...routes(), ...curves],
  );
  return place === undefined
    ? noPlace('"auto", or a `position` and `size`')
    : Result.succeed(place);
}

function boundaryShape(
  shape: 'auto' | z.infer<typeof besideSchema> | BoundaryShape,
  place: AutoPlace,
): Result.Result<BoundaryShape, EditFailure> {
  if (shape === 'auto') {
    return boxAbove(place);
  }
  return 'beside' in shape
    ? Result.map(besideBox(shape.beside, place), (box) => ({
        kind: 'box',
        ...box,
      }))
    : Result.succeed(shape);
}

function nodeGeometry(
  choice: z.infer<typeof nodeGeometrySchema>,
  place: AutoPlace,
): Result.Result<Box, EditFailure> {
  if (choice !== 'auto') {
    return 'beside' in choice
      ? besideBox(choice.beside, place)
      : Result.succeed(choice);
  }
  const { index, drawn } = place;
  const taken = drawn.flatMap(boxesOf);
  taken.sort((one, other) => other.size.height - one.size.height);
  for (let at = index; ; at += 1) {
    const next = placeAt(at);
    if (next.position.y > geometryLimits.bound) {
      return noPlace('a `position` and `size`');
    }
    if (!taken.some((box) => overlap(box, next))) {
      return Result.succeed(next);
    }
  }
}

function noPlace(instead: string): Result.Result<never, EditFailure> {
  return Result.fail(
    EditFailure.RefusedChange({
      reason: `the drawing leaves no such place, so give the element ${instead}`,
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
