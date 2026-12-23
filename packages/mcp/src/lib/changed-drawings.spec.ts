import type { Model } from '@saerskriven/model';
import { sharedModel } from '@saerskriven/model/fixtures';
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
    expect(others).toEqual([]);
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
