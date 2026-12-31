import { layoutDiagram } from '@saerskriven/canvas';
import { geometryLimits, type Point } from '@saerskriven/model';
import {
  boxAt,
  curveBoundary,
  flowFrom,
  modelWith,
} from '@saerskriven/model/fixtures';
import { drawnCrossingsOn } from './boundary-reach.js';
import { withFittedCurves } from './fitted-curves.js';

const drawn = (curve: readonly Point[], ...others: readonly unknown[]) =>
  modelWith({
    elements: [
      curveBoundary('tb-curve', curve),
      boxAt('el-left', 0, 0),
      boxAt('el-right', 800, 600),
      flowFrom('el-f', 'el-left', 'el-right'),
      ...others,
    ],
  });

const long = [
  { x: 400, y: -100 },
  { x: 450, y: 1500 },
  { x: 400, y: 3100 },
];

const fitted = (model: ReturnType<typeof drawn>, before = model) =>
  withFittedCurves(model, model.diagrams[0], {
    curves: drawnCrossingsOn(layoutDiagram(before.diagrams[0], before)).curves,
    uncounted: new Set(),
  });

const curveOf = (model: ReturnType<typeof drawn>) =>
  model.diagrams[0].placements.flatMap((placement) =>
    'shape' in placement && placement.shape.kind === 'curve'
      ? placement.shape.waypoints
      : [],
  );

describe('a curve fitted to its drawing', () => {
  it('runs a little past both ends of the drawing, each point keeping its place across it', () => {
    const points = curveOf(fitted(drawn(long)));
    expect(points.map(({ x }) => x)).toEqual([400, 450, 400]);
    expect(points[0].y).toBeLessThan(0);
    expect(points[2].y).toBeGreaterThan(680);
    expect(points[2].y).toBeLessThan(800);
  });

  it('is drawn on past a flow it crossed before the drawing changed, and no longer does', () => {
    const short = [
      { x: 400, y: -500 },
      { x: 400, y: -300 },
    ];
    expect(curveOf(fitted(drawn(short), drawn(long)))[1].y).toBeGreaterThan(
      680,
    );
  });

  it('stays as it is where it slants, or would run past the limits of a file', () => {
    const slanted = drawn([
      { x: 0, y: -100 },
      { x: 700, y: 900 },
    ]);
    expect(fitted(slanted)).toBe(slanted);
    const far = drawn(long, boxAt('el-far', 0, geometryLimits.bound - 80));
    expect(fitted(far)).toBe(far);
  });

  it('stays as it is where it would then cross another flow, or run through a box', () => {
    const short = [
      { x: 400, y: -500 },
      { x: 400, y: -300 },
    ];
    const apart = drawn(short);
    expect(fitted(apart)).toBe(apart);
    const through = drawn(
      [
        { x: 400, y: -100 },
        { x: 400, y: 700 },
      ],
      boxAt('el-below', 350, 900),
    );
    expect(fitted(through)).toBe(through);
  });
});
