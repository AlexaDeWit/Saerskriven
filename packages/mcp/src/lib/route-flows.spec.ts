import { layoutDiagram } from '@saerskriven/canvas';
import { saerskrivenYamlCodec } from '@saerskriven/formats';
import { drawnElements, geometryLimits, type Model } from '@saerskriven/model';
import {
  attached,
  boxAt,
  flowBetween,
  flowFrom,
  modelWith,
} from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import { drawingChecks } from './drawing-checks.js';
import { editableModel } from './edit.fixtures.js';
import { applyEdits, modelEditSchema, type ModelEdit } from './edits.js';
import type { EditInput } from './edit.fixtures.js';
import { largeModel, ownModel } from './large-model.fixtures.js';

const everyDiagram = (model: Model): ModelEdit[] =>
  model.diagrams.map((diagram) => ({
    op: 'route_flows',
    diagram: diagram.id,
  }));

const parsed = (edits: readonly unknown[]): ModelEdit[] =>
  edits.map((edit) => modelEditSchema.parse(edit));

const edited = (model: Model, edits: readonly unknown[]): Model =>
  Result.getOrThrow(applyEdits(model, parsed(edits))).model;

const flowPlacements = (model: Model): Map<string, unknown> =>
  new Map(
    model.diagrams[0].placements.flatMap((placement) =>
      'waypoints' in placement ? [[placement.element, placement]] : [],
    ),
  );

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

const nodesOf = (model: Model): unknown[] =>
  model.diagrams.map((diagram) =>
    diagram.placements.filter((placement) => !('waypoints' in placement)),
  );

const changed = (edit: EditInput): string[] => {
  const held = flowPlacements(editableModel);
  return [...flowPlacements(edited(editableModel, [edit]))]
    .filter(([id, placement]) => held.get(id) !== placement)
    .map(([id]) => id);
};

describe.each([
  ['Saerskriven’s own model', ownModel()],
  ['sixteen copies of it', largeModel(16)],
])('route_flows on every diagram of %s', (_name, model) => {
  const before = drawingChecks(model);
  const after = edited(model, everyDiagram(model));
  const checks = drawingChecks(after);

  it('draws every segment of every flow horizontally or vertically', () => {
    expect(slantedSegments(model).length).toBeGreaterThan(0);
    expect(slantedSegments(after)).toEqual([]);
  });

  it('runs no flow through a box that is not one of its ends', () => {
    expect(checks.crossed).toEqual([]);
  });

  it('leaves no more crossing flows or covered labels than the drawing had', () => {
    expect(checks.flowCrossings.length).toBeLessThanOrEqual(
      before.flowCrossings.length,
    );
    expect(checks.labelOverlaps.length).toBeLessThanOrEqual(
      before.labelOverlaps.length,
    );
  });

  it('keeps every element, its name and what holds it, and moves no box', () => {
    expect(after.elements).toEqual(model.elements);
    expect(nodesOf(after)).toEqual(nodesOf(model));
  });

  it('changes nothing when it runs a second time', () => {
    expect(edited(after, everyDiagram(after))).toBe(after);
  });
});

describe('the flows route_flows routes', () => {
  it('routes every flow of the diagram where none is named', () => {
    const main = { ...editableModel, diagrams: [editableModel.diagrams[0]] };
    expect(slantedSegments(main).length).toBeGreaterThan(0);
    expect(
      slantedSegments(
        edited(main, [{ op: 'route_flows', diagram: 'diagram-main' }]),
      ),
    ).toEqual([]);
  });

  it('routes the flows named, and those with an end on an element named, and no other', () => {
    expect(
      changed({
        op: 'route_flows',
        diagram: 'diagram-main',
        flows: ['element-order-flow'],
      }),
    ).toEqual(['element-order-flow']);
    const onCustomer = drawnElements(
      editableModel,
      editableModel.diagrams[0],
    ).flatMap((drawn) =>
      drawn.kind === 'flow' &&
      [drawn.source, drawn.target].some(
        (end) => end.kind === 'attached' && end.element === 'element-customer',
      )
        ? [drawn.id]
        : [],
    );
    expect(onCustomer.length).toBeGreaterThan(0);
    expect(
      changed({
        op: 'route_flows',
        diagram: 'diagram-main',
        elements: ['element-customer'],
      }),
    ).toEqual(onCustomer);
    expect(
      changed({
        op: 'route_flows',
        diagram: 'diagram-main',
        elements: ['element-db'],
      }),
    ).toEqual([]);
  });

  it.each([
    [
      'a diagram the model does not hold',
      { op: 'route_flows', diagram: 'diagram-ghost' },
      'UnknownDiagram',
    ],
    [
      'an id the model does not hold',
      {
        op: 'route_flows',
        diagram: 'diagram-main',
        elements: ['element-ghost'],
      },
      'UnknownElement',
    ],
    [
      'an element the diagram does not draw',
      {
        op: 'route_flows',
        diagram: 'diagram-empty',
        elements: ['element-api'],
      },
      'ElementNotOnDiagram',
    ],
    [
      'a flow that is no flow',
      { op: 'route_flows', diagram: 'diagram-main', flows: ['element-api'] },
      'NotFlowElement',
    ],
    [
      'an element that is no actor, process or store',
      {
        op: 'route_flows',
        diagram: 'diagram-main',
        elements: ['element-order-flow'],
      },
      'NotFlowAnchor',
    ],
  ] as const)('refuses %s', (_case, edit, tag) => {
    const outcome = applyEdits(editableModel, parsed([edit]));
    expect(
      Result.isFailure(outcome) ? outcome.failure.failure._tag : undefined,
    ).toBe(tag);
  });

  it('refuses an empty list of flows or elements', () => {
    for (const named of [{ flows: [] }, { elements: [] }]) {
      expect(
        modelEditSchema.safeParse({
          op: 'route_flows',
          diagram: 'diagram-main',
          ...named,
        }).success,
      ).toBe(false);
    }
  });
});

describe('routes beside the limits of the drawing the file can hold', () => {
  const { bound } = geometryLimits;
  const model = modelWith({
    elements: [
      boxAt('el-a', bound - 2000, 0, 'process', { width: 1990, height: 100 }),
      boxAt('el-c', bound - 2000, 400, 'store', { width: 1990, height: 100 }),
      boxAt('el-wall', bound - 3000, 150, 'actor', {
        width: 2990,
        height: 200,
      }),
      boxAt('el-b', -bound, -bound, 'process', { width: 1990, height: 1990 }),
      flowFrom('el-f1', 'el-a', 'el-c'),
      {
        ...flowBetween(
          { kind: 'free', position: { x: -bound + 500, y: -bound + 2500 } },
          attached('el-b'),
          [],
        ),
        id: 'el-f2',
        name: 'Loose',
      },
    ],
  });

  it('keeps every bend within them, so the file it writes reads back', () => {
    const after = edited(model, everyDiagram(model));
    const read = saerskrivenYamlCodec.read(
      saerskrivenYamlCodec.write(after).output,
    );
    expect(Result.isSuccess(read)).toBe(true);
    expect(slantedSegments(after)).toEqual([]);
    expect(drawingChecks(after).crossed).toEqual([]);
  });
});
