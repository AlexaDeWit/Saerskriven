import * as fc from 'fast-check';
import { assumptionStatusSchema, type AssumptionInput } from './assumptions.js';
import { threatCategorySchema, type ThreatCategory } from './categories.js';
import {
  drawnElementSchema,
  type DrawnElementInput,
  type DrawnFlowEndpointInput,
} from './drawn-elements.js';
import { sides } from './geometry.js';
import type { Link } from './links.js';
import { mitigationStatusSchema, type MitigationInput } from './mitigations.js';
import type { DrawnDiagramInput, ModelMetadataInput } from './model.js';
import { accentSchema } from './placements.js';
import {
  severitySchema,
  threatStatusSchema,
  type ThreatInput,
} from './threats.js';
import { acceptedTextSchema } from './text.js';

type ElementKind = DrawnElementInput['kind'];

const elementKinds: readonly ElementKind[] = drawnElementSchema.options.map(
  (option) => option.shape.kind.value,
);

const awkwardText = [
  '',
  ' leading space',
  'trailing space ',
  'two\nlines',
  '# hash',
  '- dash',
  'key: value',
  'null',
  '42',
  '"quoted"',
  'tab\there',
];

const acceptedByTheModel = (text: string): boolean =>
  acceptedTextSchema.safeParse(text).success;

const textArbitrary = fc
  .oneof(
    fc.string(),
    fc.string({ unit: 'grapheme' }),
    fc.constantFrom(...awkwardText),
  )
  .filter(acceptedByTheModel);

const namedTextArbitrary = fc
  .oneof(
    fc.string({ minLength: 1 }),
    fc.constantFrom(...awkwardText.filter((text) => text.length > 0)),
  )
  .filter(acceptedByTheModel);

const linkArbitrary: fc.Arbitrary<Link> = fc.record({
  label: fc.constantFrom(
    'Design page',
    '[issue](#12) *starred*',
    'key: value',
    '"quoted" <tag>',
    'Åtgärd',
  ),
  url: fc.constantFrom(
    'https://example.com/',
    'http://example.org/a/b?c=1&d=%20#e',
    'https://example.com/path_(with)_parens',
    'HTTPS://EXAMPLE.COM:8443/x',
  ),
});

const linksArbitrary = fc.option(
  fc.array(linkArbitrary, { minLength: 1, maxLength: 2 }),
  { nil: undefined },
);

function withLinksOf<Held extends object>(
  arbitrary: fc.Arbitrary<Held>,
): fc.Arbitrary<Held & { readonly links?: Link[] }> {
  return fc
    .tuple(arbitrary, linksArbitrary)
    .map(([held, links]) => (links === undefined ? held : { ...held, links }));
}

const tagsArbitrary = fc.option(
  fc.uniqueArray(
    fc.constantFrom(
      'release-2',
      'Team A',
      '*starred* [x](#y)',
      'key: value',
      'Åtgärd',
      '#hash <b>',
    ),
    { minLength: 1, maxLength: 3 },
  ),
  { nil: undefined },
);

function withTagsOf<Held extends object>(
  arbitrary: fc.Arbitrary<Held>,
): fc.Arbitrary<Held & { readonly tags?: string[] }> {
  return fc
    .tuple(arbitrary, tagsArbitrary)
    .map(([held, tags]) => (tags === undefined ? held : { ...held, tags }));
}

const coordinateArbitrary = fc
  .double({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true })
  .filter((value) => !Object.is(value, -0));

const extentArbitrary = fc
  .double({ min: 1, max: 1000, noNaN: true, noDefaultInfinity: true })
  .filter((value) => value > 0);

const pointArbitrary = fc.record({
  x: coordinateArbitrary,
  y: coordinateArbitrary,
});

const sizeArbitrary = fc.record({
  width: extentArbitrary,
  height: extentArbitrary,
});

type CategoryVariant = (typeof threatCategorySchema)['options'][number];

const categoryArbitrary: fc.Arbitrary<ThreatCategory> = fc
  .oneof(...threatCategorySchema.options.map(categoryCandidatesOf))
  .map((candidate) => threatCategorySchema.parse(candidate));

function categoryCandidatesOf(
  variant: CategoryVariant,
): fc.Arbitrary<Record<string, string>> {
  const methodology = variant.shape.methodology.value;
  return 'options' in variant.shape.category
    ? fc.record({
        methodology: fc.constant(methodology),
        category: fc.constantFrom(...variant.shape.category.options),
      })
    : fc.record({
        methodology: fc.constant(methodology),
        methodologyName: namedTextArbitrary,
        category: namedTextArbitrary,
      });
}

const metadataArbitrary: fc.Arbitrary<ModelMetadataInput> = fc.record({
  title: textArbitrary,
  owner: textArbitrary,
  description: textArbitrary,
  contributors: fc.array(textArbitrary, { maxLength: 3 }),
});

const threatNumbersArbitrary = fc
  .uniqueArray(fc.integer({ min: 1, max: 999 }), { maxLength: 5 })
  .filter((numbers) => numbers.length < 2 || !isAscending(numbers));

/**
 * `parseDrawnModel` input covering every record kind the model has, each
 * diagram owning its elements. Text is drawn through the model's own
 * character rule. Category candidates are built loosely and re-parsed
 * through the union, which pairs each methodology with its own categories.
 * Threat numbers are distinct and never already ascending, so a write has
 * to reorder them. Every element holds an accent or none. Ids are
 * positional, references are drawn from ids already laid out, and a flow's
 * endpoints come from its own diagram, minus the flow.
 */
export const modelInputArbitrary = fc
  .record({
    layout: fc.array(
      fc.array(fc.constantFrom(...elementKinds), {
        maxLength: 4,
      }),
      { maxLength: 3 },
    ),
    threatNumbers: threatNumbersArbitrary,
    mitigationCount: fc.integer({ min: 0, max: 2 }),
    assumptionCount: fc.integer({ min: 0, max: 2 }),
    headroom: fc.integer({ min: 0, max: 20 }),
  })
  .chain((plan) => {
    const elementIds = plan.layout.map((kinds, diagram) =>
      kinds.map((_, element) => `element-${diagram}-${element}`),
    );
    const allElementIds = elementIds.flat();
    const threatIds = plan.threatNumbers.map((_, index) => `threat-${index}`);
    return fc.record({
      metadata: metadataArbitrary,
      diagrams: fc.tuple(
        ...plan.layout.map((kinds, diagram) =>
          diagramArbitrary(`diagram-${diagram}`, kinds, elementIds[diagram]),
        ),
      ),
      threats: fc.tuple(
        ...plan.threatNumbers.map((number, index) =>
          threatArbitrary(threatIds[index], number, allElementIds),
        ),
      ),
      lastIssuedThreatNumber: fc.constant(
        Math.max(0, ...plan.threatNumbers) + plan.headroom,
      ),
      mitigations: fc.tuple(
        ...countTo(plan.mitigationCount).map((index) =>
          mitigationArbitrary(`mitigation-${index}`, threatIds),
        ),
      ),
      assumptions: fc.tuple(
        ...countTo(plan.assumptionCount).map((index) =>
          assumptionArbitrary(`assumption-${index}`, threatIds, allElementIds),
        ),
      ),
    });
  });

function diagramArbitrary(
  id: string,
  kinds: readonly ElementKind[],
  ids: readonly string[],
): fc.Arbitrary<DrawnDiagramInput> {
  return fc.record({
    id: fc.constant(id),
    title: fc.constant(id),
    elements: fc.tuple(
      ...kinds.map((kind, index) =>
        elementArbitrary(
          kind,
          ids[index],
          ids.filter((sibling) => sibling !== ids[index]),
        ),
      ),
    ),
  });
}

function elementArbitrary(
  kind: ElementKind,
  id: string,
  siblings: readonly string[],
): fc.Arbitrary<DrawnElementInput> {
  if (kind === 'flow') {
    return fc
      .tuple(
        commonArbitrary(id),
        endpointArbitrary(siblings),
        endpointArbitrary(siblings),
        fc.array(pointArbitrary, { maxLength: 3 }),
        fc.boolean(),
      )
      .map(([common, source, target, waypoints, bidirectional]) => ({
        kind,
        ...common,
        source,
        target,
        waypoints,
        bidirectional,
      }));
  }
  if (kind === 'trust-boundary') {
    return fc
      .tuple(commonArbitrary(id), boundaryShapeArbitrary)
      .map(([common, shape]) => ({ kind, ...common, shape }));
  }
  if (kind === 'text') {
    return fc
      .tuple(commonArbitrary(id), pointArbitrary, sizeArbitrary, textArbitrary)
      .map(([common, position, size, text]) => ({
        kind,
        ...common,
        position,
        size,
        text,
      }));
  }
  return fc
    .tuple(commonArbitrary(id), pointArbitrary, sizeArbitrary)
    .map(([common, position, size]) => ({ kind, ...common, position, size }));
}

function commonArbitrary(id: string) {
  return withTagsOf(withLinksOf(commonFieldsArbitrary(id)));
}

function commonFieldsArbitrary(id: string) {
  return fc.record(
    {
      id: fc.constant(id),
      name: textArbitrary,
      description: textArbitrary,
      outOfScope: fc.boolean(),
      reasonOutOfScope: textArbitrary,
      accent: fc.constantFrom(...accentSchema.options),
    },
    {
      requiredKeys: [
        'id',
        'name',
        'description',
        'outOfScope',
        'reasonOutOfScope',
      ],
    },
  );
}

function endpointArbitrary(
  siblings: readonly string[],
): fc.Arbitrary<DrawnFlowEndpointInput> {
  const free = fc.record({
    kind: fc.constant('free' as const),
    position: pointArbitrary,
  });
  return siblings.length === 0
    ? free
    : fc.oneof(
        free,
        fc.record({
          kind: fc.constant('attached' as const),
          element: fc.constantFrom(...siblings),
        }),
        fc.record({
          kind: fc.constant('attached' as const),
          element: fc.constantFrom(...siblings),
          side: fc.constantFrom(...sides),
        }),
      );
}

const boundaryShapeArbitrary = fc.oneof(
  fc.record({
    kind: fc.constant('box' as const),
    position: pointArbitrary,
    size: sizeArbitrary,
  }),
  fc.record({
    kind: fc.constant('curve' as const),
    waypoints: fc.array(pointArbitrary, { minLength: 2, maxLength: 4 }),
  }),
);

function threatArbitrary(
  id: string,
  number: number,
  elementIds: readonly string[],
): fc.Arbitrary<ThreatInput> {
  return withTagsOf(
    withLinksOf(
      fc.record({
        id: fc.constant(id),
        number: fc.constant(number),
        title: textArbitrary,
        category: categoryArbitrary,
        severity: fc.constantFrom(...severitySchema.options),
        status: fc.constantFrom(...threatStatusSchema.options),
        description: textArbitrary,
        elements: fc.subarray([...elementIds]),
        appliesToModel: fc.boolean(),
      }),
    ),
  );
}

function mitigationArbitrary(
  id: string,
  threatIds: readonly string[],
): fc.Arbitrary<MitigationInput> {
  return withLinksOf(
    fc.record({
      id: fc.constant(id),
      title: textArbitrary,
      prose: textArbitrary,
      status: fc.constantFrom(...mitigationStatusSchema.options),
      threats: fc.subarray([...threatIds]),
    }),
  );
}

function assumptionArbitrary(
  id: string,
  threatIds: readonly string[],
  elementIds: readonly string[],
): fc.Arbitrary<AssumptionInput> {
  return withLinksOf(
    fc.record({
      id: fc.constant(id),
      prose: textArbitrary,
      status: fc.constantFrom(...assumptionStatusSchema.options),
      threats: fc.subarray([...threatIds]),
      elements: fc.subarray([...elementIds]),
      appliesToModel: fc.boolean(),
    }),
  );
}

function countTo(total: number): number[] {
  return [...Array(total).keys()];
}

function isAscending(numbers: readonly number[]): boolean {
  return numbers.every(
    (number, index) => index === 0 || numbers[index - 1] < number,
  );
}
