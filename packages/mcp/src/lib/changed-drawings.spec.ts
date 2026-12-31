import type { Model } from '@saerskriven/model';
import {
  boxAt,
  flowFrom,
  modelWith,
  sharedModel,
} from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import { changeSteps, readChanges } from './change.js';
import { changedDrawings } from './changed-drawings.js';
import { editableModel } from './edit.fixtures.js';
import { applySteps } from './edits.js';

const drawingsAfter = (
  changes: Parameters<typeof readChanges>[0],
  before: Model = editableModel,
) => {
  const { model } = Result.getOrThrow(
    applySteps(before, changeSteps(Result.getOrThrow(readChanges(changes)))),
  );
  return changedDrawings(before, model);
};

const listing = (containedElements: string[]) =>
  ({
    op: 'put',
    record: 'element',
    id: 'payments-zone',
    containedElements,
  }) as const;

describe('the drawings a batch changed', () => {
  it('names the diagram an element moved on, with the problems it has now', () => {
    const [store] = editableModel.diagrams.flatMap(({ placements }) =>
      placements.filter(({ element }) => element === 'element-db'),
    );
    const [api] = editableModel.diagrams.flatMap(({ placements }) =>
      placements.filter(({ element }) => element === 'element-api'),
    );
    const offset =
      store !== undefined &&
      api !== undefined &&
      'position' in store &&
      'position' in api
        ? {
            x: api.position.x - store.position.x,
            y: api.position.y - store.position.y,
          }
        : { x: 0, y: 0 };
    const [moved, ...others] = drawingsAfter([
      { op: 'move_element', element: 'element-db', offset },
    ]);
    expect(moved?.diagram).toBe('diagram-main');
    expect(moved?.problems).toBeGreaterThan(0);
    expect(moved?.first?.[0]).toBe(
      'the boxes of "element-api" (Order API) and "element-db" (Order database) overlap',
    );
    expect(others).toEqual([]);
  });

  it('names a flow left unlabelled from its ends', () => {
    const crossing = modelWith({
      elements: [
        boxAt('el-a', 0, 0, 'actor', undefined, 'Clerk'),
        boxAt('el-b', 600, 400, 'process', undefined, 'Desk'),
        boxAt('el-c', 0, 400),
        boxAt('el-d', 600, 0),
        flowFrom('el-one', 'el-a', 'el-b', ''),
        flowFrom('el-two', 'el-c', 'el-d', 'Return'),
      ],
    });
    const [drawn] = drawingsAfter(
      [{ op: 'move_element', element: 'el-a', offset: { x: 1, y: 0 } }],
      crossing,
    );
    expect(drawn?.first).toEqual([
      'flows "el-one" (Flow from Clerk to Desk) and "el-two" (Return) cross',
    ]);
  });

  it('names five problems and says how many more there are and where', () => {
    const [drawn] = drawingsAfter(
      ['one', 'two', 'three', 'four'].map((id) => ({
        op: 'put' as const,
        record: 'element' as const,
        id: `store-${id}`,
        kind: 'store' as const,
        name: id,
        diagram: 'diagram-empty',
        placement: {
          position: { x: 0, y: 0 },
          size: { width: 120, height: 60 },
        },
      })),
    );
    expect(drawn?.problems).toBe(6);
    expect(drawn?.first).toHaveLength(6);
    expect(drawn?.first?.at(-1)).toContain('and 1 more');
  });

  it('names a diagram an element was first drawn on', () => {
    expect(
      drawingsAfter([
        {
          op: 'place_element',
          element: 'element-db',
          diagram: 'diagram-empty',
          placement: 'auto',
        },
      ]),
    ).toEqual([{ diagram: 'diagram-empty', problems: 0 }]);
  });

  it('names a diagram whose flow took another name, since a label has a size', () => {
    expect(
      drawingsAfter([
        {
          op: 'put',
          record: 'element',
          id: 'element-order-flow',
          name: 'Orders, returns and refunds',
        },
      ]).map(({ diagram }) => diagram),
    ).toEqual(['diagram-main']);
  });

  it('names every diagram that shows the name an element took, on a flow end drawn away included', () => {
    expect(
      drawingsAfter(
        [{ op: 'put', record: 'element', id: 'card-vault', name: 'Vault' }],
        sharedModel,
      ).map(({ diagram }) => diagram),
    ).toEqual(['overview', 'payments']);
  });

  it('names a diagram whose flow an open threat now stands on, since its badge widens the label', () => {
    const threat = {
      op: 'put',
      record: 'threat',
      id: 'threat-new',
      title: 'New',
      category: 'STRIDE/tampering',
      severity: 'high',
      status: 'open',
      description: '',
    } as const;
    expect(
      drawingsAfter([{ ...threat, elements: ['sign-in'] }], sharedModel).map(
        ({ diagram }) => diagram,
      ),
    ).toEqual(['overview']);
  });

  it('names a diagram whose box lists other contained elements, and none for a curve or another order', () => {
    const curved = (['overview', 'payments'] as const).map(
      (diagram) =>
        ({
          op: 'set_boundary_shape',
          element: 'payments-zone',
          diagram,
          shape: {
            kind: 'curve',
            waypoints: [
              { x: 0, y: 0 },
              { x: 10, y: 400 },
            ],
          },
        }) as const,
    );
    const { model } = Result.getOrThrow(
      applySteps(
        sharedModel,
        changeSteps(Result.getOrThrow(readChanges(curved))),
      ),
    );
    expect(
      drawingsAfter([listing(['payments-api'])], sharedModel).map(
        ({ diagram }) => diagram,
      ),
    ).toEqual(['payments']);
    expect(
      drawingsAfter([listing(['card-vault', 'payments-api'])], sharedModel),
    ).toEqual([]);
    expect(drawingsAfter([listing([])], model)).toEqual([]);
  });

  it('names none for the name of a note, which only its text draws', () => {
    expect(
      drawingsAfter(
        [{ op: 'put', record: 'element', id: 'legend', name: 'Legend' }],
        sharedModel,
      ),
    ).toEqual([]);
  });

  it('names none for a side pinned where the end is drawn already', () => {
    const pinned = (['top', 'right', 'bottom', 'left'] as const).map((anchor) =>
      drawingsAfter(
        [
          {
            op: 'reconnect_flow',
            element: 'sign-in',
            side: 'source',
            endpoint: 'customer',
            anchor,
          },
        ],
        sharedModel,
      ).map(({ diagram }) => diagram),
    );
    expect(pinned).toEqual([['overview'], [], ['overview'], ['overview']]);
  });

  it.each([
    [
      'an empty list of contained elements where none was recorded',
      {
        op: 'put',
        record: 'element',
        id: 'element-perimeter',
        containedElements: [],
      },
    ],
    [
      'a fact, a description and an accent of an element',
      {
        op: 'put',
        record: 'element',
        id: 'element-db',
        description: 'Holds every order.',
        isEncrypted: true,
        accent: 's1',
      },
    ],
    [
      'a threat',
      {
        op: 'put',
        record: 'threat',
        id: 'threat-tamper-order',
        severity: 'high',
      },
    ],
    [
      'an empty diagram',
      { op: 'put', record: 'diagram', id: 'diagram-new', title: 'New' },
    ],
    [
      'the title of a diagram',
      { op: 'put', record: 'diagram', id: 'diagram-main', title: 'Main' },
    ],
  ] as const)('names none for a change of %s', (_, change) => {
    expect(drawingsAfter([change])).toEqual([]);
  });
});
