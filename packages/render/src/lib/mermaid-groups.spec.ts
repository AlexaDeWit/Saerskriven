import type { NodeBox } from '@saerskriven/canvas';
import {
  mermaidGroups,
  type GroupBoundary,
  type GroupMember,
} from './mermaid-groups.js';

const cornersOf = ({ position, size }: NodeBox) => [
  position,
  { x: position.x + size.width, y: position.y + size.height },
];

const box = (
  id: string,
  [x, y, width, height]: readonly [number, number, number, number],
  listed: readonly string[] = [],
): GroupBoundary => {
  const drawn = { position: { x, y }, size: { width, height } };
  return { id, box: drawn, points: cornersOf(drawn), listed };
};

const curve = (
  id: string,
  listed: readonly string[] = [],
  points: GroupBoundary['points'] = [
    { x: 900, y: 0 },
    { x: 900, y: 400 },
  ],
): GroupBoundary => ({ id, points, listed });

const node = (id: string, x: number, y = 100): GroupMember => ({
  id,
  points: cornersOf({
    position: { x, y },
    size: { width: 50, height: 50 },
  }),
});

const end = (...xs: readonly number[]): GroupMember => ({
  id: 'end',
  points: xs.map((x) => ({ x, y: 120 })),
});

const nesting = (
  boundaries: readonly GroupBoundary[],
  nodes: readonly GroupMember[],
  ends: readonly GroupMember[] = [],
) => {
  const { shown, within } = mermaidGroups(boundaries, nodes, ends);
  return {
    shown: boundaries.map(({ id }) => id).filter((id) => shown.has(id)),
    within: Object.fromEntries(within),
  };
};

describe('mermaidGroups', () => {
  it('groups what is drawn wholly inside a box, its edges included, and leaves out what sticks out of it', () => {
    expect(
      nesting(
        [box('zone', [0, 100, 200, 100])],
        [node('at-the-corner', 0), node('across', 170), node('outside', 300)],
      ),
    ).toEqual({ shown: ['zone'], within: { 'at-the-corner': 'zone' } });
  });

  it('puts each node in the innermost box around it, and each box in the next one out', () => {
    expect(
      nesting(
        [
          box('inner', [20, 20, 200, 200]),
          box('outermost', [0, 0, 600, 600]),
          box('middle', [10, 10, 400, 400]),
        ],
        [node('a', 50), node('b', 300), node('c', 500)],
      ),
    ).toEqual({
      shown: ['inner', 'outermost', 'middle'],
      within: {
        a: 'inner',
        inner: 'middle',
        b: 'middle',
        middle: 'outermost',
        c: 'outermost',
      },
    });
  });

  it('nests boxes that hold the same nodes by which one is drawn inside the other', () => {
    expect(
      nesting(
        [box('inner', [20, 20, 200, 200]), box('outer', [0, 0, 600, 600])],
        [node('a', 50)],
      ).within,
    ).toEqual({ a: 'inner', inner: 'outer' });
  });

  it('leaves out both of two boxes that share a node and nest in neither order, and keeps the box around them', () => {
    expect(
      nesting(
        [
          box('left', [10, 10, 300, 300]),
          box('right', [200, 10, 300, 300]),
          box('around', [0, 0, 600, 600]),
        ],
        [node('a', 50), node('shared', 220), node('b', 400)],
      ),
    ).toEqual({
      shown: ['around'],
      within: { a: 'around', shared: 'around', b: 'around' },
    });
  });

  it('keeps two boxes that overlap where no node is', () => {
    expect(
      nesting(
        [box('left', [0, 0, 300, 300]), box('right', [250, 0, 300, 300])],
        [node('a', 50), node('b', 400)],
      ),
    ).toEqual({
      shown: ['left', 'right'],
      within: { a: 'left', b: 'right' },
    });
  });

  it('puts a box that sticks out of another inside it where the other holds all of its nodes and more', () => {
    expect(
      nesting(
        [box('wide', [0, 0, 300, 300]), box('across', [200, 0, 300, 300])],
        [node('a', 50), node('b', 220)],
      ).within,
    ).toEqual({ a: 'wide', b: 'across', across: 'wide' });
  });

  it('leaves out two boxes that hold the same nodes with neither inside the other', () => {
    expect(
      nesting(
        [box('left', [0, 0, 300, 300]), box('right', [200, 0, 300, 300])],
        [node('shared', 220)],
      ),
    ).toEqual({ shown: [], within: {} });
  });

  it('adds what the file lists to what is drawn, through every boundary held', () => {
    expect(
      nesting(
        [
          box('outer', [0, 0, 100, 300], ['listed-zone']),
          curve('listed-zone', ['far', 'unknown']),
        ],
        [node('near', 20), node('far', 700)],
      ).within,
    ).toEqual({ near: 'outer', far: 'listed-zone', 'listed-zone': 'outer' });
  });

  it('puts a curve drawn in a box inside it, where both hold the same node', () => {
    expect(
      nesting(
        [
          curve(
            'curve',
            ['a'],
            [
              { x: 30, y: 30 },
              { x: 90, y: 200 },
            ],
          ),
          box('zone', [0, 0, 300, 300]),
        ],
        [node('a', 100)],
      ).within,
    ).toEqual({ a: 'curve', curve: 'zone' });
  });

  it('leaves out a curve that lists nothing and a box that holds no node', () => {
    expect(
      nesting(
        [
          curve('curve'),
          box('empty', [0, 0, 300, 300]),
          box('around-the-empty', [0, 0, 400, 400]),
        ],
        [node('a', 700)],
      ),
    ).toEqual({ shown: [], within: {} });
  });

  it('leaves out boundaries that list each other, and keeps the one that lists them', () => {
    const cycle = [curve('one', ['other', 'a']), curve('other', ['one'])];
    expect(
      nesting([...cycle, curve('around', ['one'])], [node('a', 0)]),
    ).toEqual({ shown: ['around'], within: { a: 'around' } });
  });

  it('leaves out two boxes drawn in one place', () => {
    const place = [0, 0, 300, 300] as const;
    expect(
      nesting([box('one', place), box('two', place)], [node('a', 50)]),
    ).toEqual({ shown: [], within: {} });
  });

  describe('a flow end', () => {
    const left = box('left', [0, 0, 300, 300]);
    const right = box('right', [200, 0, 300, 300]);
    const around = box('around', [-50, -50, 900, 600]);

    it('goes in the innermost box it is drawn in', () => {
      expect(
        nesting([around, left], [node('a', 50), node('b', 600)], [end(280)])
          .within,
      ).toMatchObject({ end: 'left', left: 'around' });
    });

    it('leaves both of two boxes shown where it is drawn in each, and goes in the box around them', () => {
      const nodes = [node('a', 50), node('b', 400)];
      expect(nesting([left, right], nodes, [end(250)])).toEqual({
        shown: ['left', 'right'],
        within: { a: 'left', b: 'right' },
      });
      expect(nesting([left, right, around], nodes, [end(250)])).toEqual({
        shown: ['left', 'right', 'around'],
        within: {
          a: 'left',
          b: 'right',
          left: 'around',
          right: 'around',
          end: 'around',
        },
      });
    });

    it('nests no box in another that holds the same nodes, and shows no box that holds no node', () => {
      expect(
        nesting([left, right], [node('shared', 220)], [end(20)]).shown,
      ).toEqual([]);
      expect(nesting([left], [node('a', 700)], [end(20)])).toEqual({
        shown: [],
        within: {},
      });
    });

    it('goes in a box only where every place it is drawn at is inside, and there is one', () => {
      const nodes = [node('a', 50), node('b', 400)];
      expect(
        nesting([left, right, around], nodes, [end(20, 480)]).within,
      ).toMatchObject({ end: 'around' });
      expect(nesting([left], nodes, [end()]).within).toEqual({ a: 'left' });
    });
  });
});
