import { layoutDiagram } from '@saerskriven/canvas';
import { saerskrivenYamlCodec } from '@saerskriven/formats';
import type { Model } from '@saerskriven/model';
import {
  attached,
  boxAt,
  flowBetween,
  flowFrom,
  modelWith,
} from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import { boundaryReachOn } from './boundary-reach.js';
import { drawingChecks } from './drawing-checks.js';
import { editableModel } from './edit.fixtures.js';
import { applyEdits, modelEditSchema, type ModelEdit } from './edits.js';
import { largeModel, ownModel } from './large-model.fixtures.js';

const everyDiagram = (
  model: Model,
  direction?: 'right' | 'down',
): ModelEdit[] =>
  model.diagrams.map((diagram) => ({
    op: 'lay_out_diagram',
    diagram: diagram.id,
    ...(direction === undefined ? {} : { direction }),
  }));

const parsed = (edits: readonly unknown[]): ModelEdit[] =>
  edits.map((edit) => modelEditSchema.parse(edit));

const edited = (model: Model, edits: readonly unknown[]): Model =>
  Result.getOrThrow(applyEdits(model, parsed(edits))).model;

const slantedSegments = (model: Model): string[] =>
  model.diagrams.flatMap((diagram) =>
    layoutDiagram(diagram, model).edges.flatMap((edge) => {
      const points = [edge.source, ...edge.waypoints, edge.target];
      return points
        .slice(1)
        .filter(
          (end, index) =>
            end.x !== points[index].x && end.y !== points[index].y,
        )
        .map(() => edge.id);
    }),
  );

const holdings = (model: Model): unknown[] =>
  model.diagrams.map((diagram) =>
    boundaryReachOn(diagram, model).map(({ boundary, holds }) => [
      boundary,
      new Set(holds),
    ]),
  );

const nodePlacements = (model: Model, id: string): unknown =>
  model.diagrams
    .flatMap((diagram) => diagram.placements)
    .find((placement) => placement.element === id);

describe.each([
  ['Saerskriven’s own model', ownModel(), 'right'],
  ['Saerskriven’s own model, flowing down', ownModel(), 'down'],
  ['sixteen copies of it', largeModel(16), 'right'],
] as const)(
  'lay_out_diagram on every diagram of %s',
  (_name, model, direction) => {
    const after = edited(model, everyDiagram(model, direction));
    const checks = drawingChecks(after);

    it('moves boxes and leaves none overlapping, no flow through a box and every segment at a right angle', () => {
      expect(after.diagrams).not.toEqual(model.diagrams);
      expect(checks.overlapping).toEqual([]);
      expect(checks.crossed).toEqual([]);
      expect(slantedSegments(after)).toEqual([]);
    });

    it('keeps every element, its id and name, and what each boundary holds', () => {
      expect(after.elements).toEqual(model.elements);
      expect(holdings(after)).toEqual(holdings(model));
      expect(checks.outside).toEqual([]);
    });

    it('changes nothing when it runs a second time', () => {
      expect(edited(after, everyDiagram(after, direction))).toBe(after);
    });
  },
);

const name = (index: number): string => `el-n${String(index).padStart(3, '0')}`;

describe('a layout too large for the file', () => {
  const model = modelWith({
    elements: [
      {
        kind: 'trust-boundary',
        id: 'el-wide',
        name: 'Wide',
        description: '',
        outOfScope: false,
        reasonOutOfScope: '',
        shape: {
          kind: 'box',
          position: { x: 0, y: 0 },
          size: { width: 100_000, height: 1000 },
        },
      },
      ...Array.from({ length: 120 }, (_, index) =>
        boxAt(
          name(index),
          100 + (index % 10) * 9100,
          100 + Math.floor(index / 10) * 60,
          'process',
          { width: 9000, height: 40 },
        ),
      ),
      ...Array.from({ length: 119 }, (_, index) =>
        flowFrom(`el-f${String(index)}`, name(index), name(index + 1)),
      ),
      {
        ...flowBetween(
          attached(name(0)),
          { kind: 'free', position: { x: 5000, y: 900 } },
          [],
        ),
        id: 'el-loose',
        name: 'Loose',
      },
    ],
  });

  it('keeps that boundary where it was, so the file it writes reads back with every boundary holding what it held', () => {
    const after = edited(model, everyDiagram(model));
    const read = saerskrivenYamlCodec.read(
      saerskrivenYamlCodec.write(after).output,
    );
    expect(Result.isSuccess(read)).toBe(true);
    expect(holdings(after)).toEqual(holdings(model));
    expect(nodePlacements(after, 'el-wide')).toBe(
      nodePlacements(model, 'el-wide'),
    );
  });
});

describe('the elements lay_out_diagram moves', () => {
  it('keeps a pinned element and every element left out of `elements` where it was', () => {
    const after = edited(editableModel, [
      {
        op: 'lay_out_diagram',
        diagram: 'diagram-main',
        elements: ['element-customer', 'element-api'],
        pinned: ['element-api'],
      },
    ]);
    const moved = editableModel.diagrams[0].placements
      .filter((placement) => !('waypoints' in placement))
      .map(({ element }) => element)
      .filter(
        (id) => nodePlacements(after, id) !== nodePlacements(editableModel, id),
      );
    expect(moved).toEqual(['element-customer']);
  });

  it.each([
    [
      'a diagram the model does not hold',
      { op: 'lay_out_diagram', diagram: 'diagram-ghost' },
      'UnknownDiagram',
    ],
    [
      'an id the model does not hold',
      {
        op: 'lay_out_diagram',
        diagram: 'diagram-main',
        pinned: ['element-ghost'],
      },
      'UnknownElement',
    ],
    [
      'an element the diagram does not draw',
      {
        op: 'lay_out_diagram',
        diagram: 'diagram-empty',
        elements: ['element-api'],
      },
      'ElementNotOnDiagram',
    ],
    [
      'a flow, which has no box to move',
      {
        op: 'lay_out_diagram',
        diagram: 'diagram-main',
        elements: ['element-order-flow'],
      },
      'NotBoxElement',
    ],
  ] as const)('refuses %s', (_case, edit, tag) => {
    const outcome = applyEdits(editableModel, parsed([edit]));
    expect(
      Result.isFailure(outcome) ? outcome.failure.failure._tag : undefined,
    ).toBe(tag);
  });

  it('refuses an empty list of elements or pinned elements, and an unknown direction', () => {
    for (const named of [
      { elements: [] },
      { pinned: [] },
      { direction: 'left' },
    ]) {
      expect(
        modelEditSchema.safeParse({
          op: 'lay_out_diagram',
          diagram: 'diagram-main',
          ...named,
        }).success,
      ).toBe(false);
    }
  });
});
