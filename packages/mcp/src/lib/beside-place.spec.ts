import {
  boxesShareArea,
  lineEntersBox,
  nodeBox,
  type NodeBox,
} from '@saerskriven/canvas';
import { drawnElements, type Model } from '@saerskriven/model';
import {
  boxAt,
  curveBoundary,
  flowFrom,
  modelWith,
} from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import { applyBatch, type EditInput } from './batch.fixtures.js';
import { drawingChecks } from './drawing-checks.js';
import { boxesOf } from './element-edits.js';
import { describeEditRefusal } from './operation-failure.js';

const overlap = (one: NodeBox, other: NodeBox): boolean =>
  boxesShareArea(nodeBox(one), nodeBox(other));

const drawing = modelWith({
  elements: [
    boxAt('api', 400, 400),
    boxAt('worker', 800, 400),
    boxAt('below', 400, 620),
    curveBoundary('edge', [
      { x: 300, y: 200 },
      { x: 300, y: 700 },
    ]),
    flowFrom('calls', 'api', 'worker'),
  ],
});

const adding = (id: string, beside: string): EditInput => ({
  op: 'add_element',
  diagram: 'd',
  element: { id, kind: 'store', name: id, placement: { beside } },
});

const boxesIn = (model: Model) =>
  new Map(
    model.diagrams
      .flatMap((diagram) => drawnElements(model, diagram))
      .flatMap((drawn) =>
        boxesOf(drawn).map((box) => [String(drawn.id), box] as const),
      ),
  );

const added = (edits: readonly EditInput[]): Model =>
  Result.getOrThrow(applyBatch(drawing, edits)).model;

describe('a place beside an element', () => {
  it('is near it, clear of every box, flow and curve', () => {
    const model = added([adding('cache', 'api'), adding('log', 'api')]);
    const boxes = [...boxesIn(model)];
    const at = (id: string) => boxes.find(([held]) => held === id)?.[1];
    for (const id of ['cache', 'log']) {
      const box = at(id);
      expect(box).toBeDefined();
      expect(
        Math.hypot((box?.position.x ?? 0) - 400, (box?.position.y ?? 0) - 400),
      ).toBeLessThan(600);
      expect(
        boxes.filter(
          ([held, other]) =>
            held !== id && box !== undefined && overlap(box, other),
        ),
      ).toEqual([]);
      expect(
        box === undefined ||
          lineEntersBox(
            [
              { x: 300, y: 200 },
              { x: 300, y: 700 },
            ],
            nodeBox(box),
          ),
      ).toBe(false);
    }
    expect(drawingChecks(model).crossed).toEqual([]);
  });

  it('is outside the boundary the element is in the middle of, however large', () => {
    const inside = modelWith({
      elements: [
        {
          ...boxAt('zone', 0, 0),
          kind: 'trust-boundary',
          shape: {
            kind: 'box',
            position: { x: 0, y: 0 },
            size: { width: 2400, height: 2000 },
          },
        },
        boxAt('api', 1140, 960),
      ],
    });
    const model = Result.getOrThrow(
      applyBatch(inside, [adding('cache', 'api'), adding('log', 'zone')]),
    ).model;
    const boxes = boxesIn(model);
    const zone = boxes.get('zone');
    for (const id of ['cache', 'log']) {
      const box = boxes.get(id);
      expect(
        zone !== undefined && box !== undefined && overlap(zone, box),
      ).toBe(false);
      expect(box).toBeDefined();
    }
  });

  it('runs a flow between the two straight, where there is room in line', () => {
    const model = added([adding('cache', 'api')]);
    const cache = boxesIn(model).get('cache');
    expect((cache?.position.x ?? 0) + (cache?.size.width ?? 0) / 2).toBe(460);
  });

  it('is on the grid but where it is in line, with the room a layout keeps', () => {
    const offGrid = modelWith({
      elements: [boxAt('api', 7, 13), boxAt('worker', 260, 13)],
    });
    const boxes = boxesIn(
      Result.getOrThrow(
        applyBatch(offGrid, [adding('cache', 'api'), adding('log', 'api')]),
      ).model,
    );
    const middle = ({ position, size }: NodeBox) => ({
      x: position.x + size.width / 2,
      y: position.y + size.height / 2,
    });
    const [api, ...others] = ['api', 'worker', 'cache', 'log'].map(
      (id) => boxes.get(id) ?? boxAt(id, 0, 0),
    );
    for (const box of others.slice(1)) {
      for (const axis of ['x', 'y'] as const) {
        expect(
          middle(box)[axis] === middle(api)[axis] ||
            box.position[axis] % 25 === 0,
        ).toBe(true);
      }
    }
    const [worker, cache, log] = others.map(nodeBox);
    for (const [one, other] of [
      [worker, cache],
      [worker, log],
      [cache, log],
    ]) {
      expect(
        boxesShareArea(other, {
          minX: one.minX - 50,
          minY: one.minY - 50,
          maxX: one.maxX + 50,
          maxY: one.maxY + 50,
        }),
      ).toBe(false);
    }
  });

  it('puts an empty box for a boundary there', () => {
    const model = added([
      {
        op: 'add_element',
        diagram: 'd',
        element: {
          id: 'zone',
          kind: 'trust-boundary',
          name: 'Zone',
          shape: { beside: 'worker' },
        },
      },
    ]);
    expect(boxesIn(model).size).toBe(4);
  });

  it('is where place_element draws an element, or a boundary, on another diagram', () => {
    const shared = modelWith({
      diagrams: [
        { id: 'first', title: 'First', elements: [boxAt('api', 0, 0)] },
        {
          id: 'second',
          title: 'Second',
          elements: [
            boxAt('worker', 400, 400),
            {
              ...boxAt('zone', 0, 0),
              kind: 'trust-boundary',
              shape: {
                kind: 'box',
                position: { x: 340, y: 340 },
                size: { width: 300, height: 220 },
              },
            },
          ],
        },
      ],
    });
    const { model } = Result.getOrThrow(
      applyBatch(shared, [
        {
          op: 'place_element',
          element: 'worker',
          diagram: 'first',
          placement: { beside: 'api' },
        },
        {
          op: 'place_element',
          element: 'zone',
          diagram: 'first',
          placement: { beside: 'api' },
        },
      ]),
    );
    const boxes = drawnElements(model, model.diagrams[0]).flatMap(boxesOf);
    expect(boxes).toHaveLength(3);
    expect(
      boxes.some((box, at) =>
        boxes.slice(at + 1).some((other) => overlap(box, other)),
      ),
    ).toBe(false);
  });

  it.each(['edge', 'calls', 'nowhere'])(
    'is refused beside %s, which the diagram draws as no box, naming it',
    (beside) => {
      const refused = applyBatch(drawing, [adding('cache', beside)]);
      expect(
        Result.isFailure(refused)
          ? describeEditRefusal(refused.failure.failure)
          : '',
      ).toContain(`"${beside}"`);
    },
  );
});

const refusal = (edit: EditInput): string => {
  const refused = applyBatch(drawing, [edit]);
  return Result.isFailure(refused)
    ? describeEditRefusal(refused.failure.failure)
    : '';
};

const place = (element: string): EditInput => ({
  op: 'place_element',
  element,
  diagram: 'd',
});

describe('a refusal of a drawing op', () => {
  it('says an element is unknown, or already drawn, before it asks for a placement', () => {
    expect(refusal(place('nowhere'))).not.toContain('placement');
    expect(refusal(place('nowhere'))).toContain('"nowhere"');
    expect(refusal(place('api'))).toContain('already');
  });

  it('says an element is unknown before it says it has no box', () => {
    expect(
      refusal({
        op: 'move_element',
        element: 'nowhere',
        position: { x: 0, y: 0 },
      }),
    ).toBe(
      refusal({
        op: 'move_element',
        element: 'nowhere',
        offset: { x: 0, y: 0 },
      }),
    );
  });
});

describe('move_element to a position', () => {
  it('puts the top left corner of the element there', () => {
    const model = added([
      { op: 'move_element', element: 'api', position: { x: 40, y: 60 } },
    ]);
    expect(boxesIn(model).get('api')?.position).toEqual({
      x: 40,
      y: 60,
    });
  });

  it('is refused for a flow, which has no box', () => {
    expect(
      Result.isFailure(
        applyBatch(drawing, [
          { op: 'move_element', element: 'calls', position: { x: 40, y: 60 } },
        ]),
      ),
    ).toBe(true);
  });
});
