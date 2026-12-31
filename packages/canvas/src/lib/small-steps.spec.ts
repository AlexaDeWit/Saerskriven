import type { Point } from '@saerskriven/model';
import { elementId } from '@saerskriven/model/fixtures';
import { boxIndexOf } from './box-index.js';
import { withoutSmallSteps } from './small-steps.js';

const lineOf = (...points: readonly (readonly [number, number])[]): Point[] =>
  points.map(([x, y]) => ({ x, y }));

const boxOf = (minX: number, minY: number, maxX: number, maxY: number) => ({
  id: elementId('el-box'),
  minX,
  minY,
  maxX,
  maxY,
});

const stepped = (step: number): Point[] =>
  lineOf([0, 0], [100, 0], [100, step], [200, step], [200, 90], [300, 90]);

const reversed = (line: readonly Point[]): Point[] =>
  line.map((_, at) => line[line.length - 1 - at]);

const straight = lineOf([0, 0], [200, 0], [200, 90], [300, 90]);

describe('withoutSmallSteps', () => {
  it('moves the run past a small step in line with the end before it', () => {
    expect(withoutSmallSteps([stepped(4)], boxIndexOf([]))).toEqual([straight]);
  });

  it('moves the run before a small step in line with the end past it', () => {
    const [line] = withoutSmallSteps([reversed(stepped(4))], boxIndexOf([]));
    expect(line).toEqual(reversed(straight));
  });

  it('keeps a step that is not small, and one between the two ends', () => {
    const ends = lineOf([0, 0], [100, 0], [100, 4], [200, 4]);
    expect(withoutSmallSteps([stepped(10), ends], boxIndexOf([]))).toEqual([
      stepped(10),
      ends,
    ]);
  });

  it('keeps a small step that a line turns back at', () => {
    const back = lineOf([0, 0], [100, 0], [100, 4], [50, 4], [50, 90], [0, 90]);
    expect(withoutSmallSteps([back], boxIndexOf([]))).toEqual([back]);
  });

  it.each([
    ['a box', boxOf(120, -40, 180, 2)],
    ['the room beside a box', boxOf(120, -40, 180, -5)],
  ])('keeps a small step that takes a line round %s', (_name, box) => {
    expect(withoutSmallSteps([stepped(4)], boxIndexOf([box]))).toEqual([
      stepped(4),
    ]);
  });

  it('keeps a small step that takes a line past another', () => {
    const other = lineOf([150, -90], [150, -5], [180, -5], [180, -90]);
    expect(withoutSmallSteps([stepped(4), other], boxIndexOf([]))).toEqual([
      stepped(4),
      other,
    ]);
  });
});
