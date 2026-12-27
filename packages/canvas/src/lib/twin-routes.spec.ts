import type { Point } from '@saerskriven/model';
import { elementId } from '@saerskriven/model/fixtures';
import { boxIndexOf } from './box-index.js';
import { uncrossedTwins, type SidedLine } from './twin-routes.js';

const left = { element: elementId('el-left'), side: 'right' } as const;
const right = { element: elementId('el-right'), side: 'left' } as const;

const between = (
  fromY: number,
  corridor: number,
  toY: number,
): readonly Point[] => [
  { x: 0, y: fromY },
  { x: corridor, y: fromY },
  { x: corridor, y: toY },
  { x: 300, y: toY },
];

const joined = (line: readonly Point[]): SidedLine => ({
  line,
  source: left,
  target: right,
});

const upper = between(20, 40, 220);
const lower = between(40, 260, 240);

describe('uncrossedTwins', () => {
  it('gives two lines that cross the way of the other, each between its own ends', () => {
    expect(
      uncrossedTwins([joined(upper), joined(lower)], boxIndexOf([])),
    ).toEqual([between(20, 260, 220), between(40, 40, 240)]);
  });

  it('does so for a line and its reply', () => {
    const reply: SidedLine = {
      line: [...lower].map((_, at) => lower[lower.length - 1 - at]),
      source: right,
      target: left,
    };
    const [first, second] = uncrossedTwins(
      [joined(upper), reply],
      boxIndexOf([]),
    );
    expect(first).toEqual(between(20, 260, 220));
    expect(second[0]).toEqual({ x: 300, y: 240 });
    expect(second[1]).toEqual({ x: 40, y: 240 });
  });

  it('turns one a little sooner or later where they meet in one corridor', () => {
    const [first, second] = uncrossedTwins(
      [joined(between(20, 150, 120)), joined(between(120, 150, 220))],
      boxIndexOf([]),
    );
    expect(first[1].x).not.toBe(second[1].x);
  });

  it('keeps lines that part already, and those that join other elements', () => {
    const parted = [
      joined(between(20, 260, 220)),
      joined(between(40, 40, 240)),
    ];
    expect(uncrossedTwins(parted, boxIndexOf([]))).toEqual(
      parted.map(({ line }) => line),
    );
    const elsewhere: SidedLine = {
      ...joined(lower),
      target: { element: elementId('el-other'), side: 'left' },
    };
    expect(uncrossedTwins([joined(upper), elsewhere], boxIndexOf([]))).toEqual([
      upper,
      lower,
    ]);
  });

  it('keeps lines that cross where parting them would enter a box', () => {
    const wall = [
      { id: elementId('el-wall'), minX: 100, minY: 15, maxX: 200, maxY: 25 },
      { id: elementId('el-floor'), minX: 100, minY: 235, maxX: 200, maxY: 245 },
    ];
    expect(
      uncrossedTwins([joined(upper), joined(lower)], boxIndexOf(wall)),
    ).toEqual([upper, lower]);
  });
});
