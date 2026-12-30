import { elementId } from '../fixtures.js';
import { geometryLimits, type Point } from './geometry.js';
import { withinGeometryLimits, type Placement } from './placements.js';

describe('withinGeometryLimits', () => {
  const element = elementId('el-one');
  const { bound } = geometryLimits;
  const end = { x: bound, y: -bound };
  const past = { x: 0, y: -bound - 1 };
  const placedAt = (point: Point): readonly Placement[] => [
    { element, position: point, size: { width: 10, height: 10 } },
    {
      element,
      shape: { kind: 'curve', waypoints: [{ x: 0, y: 0 }, point] },
    },
    { element, waypoints: [], source: {}, target: { position: point } },
  ];

  it('holds a box, a curve and a flow end up to the bound, and none past it', () => {
    expect(placedAt(end).map(withinGeometryLimits)).toEqual([true, true, true]);
    expect(placedAt(past).map(withinGeometryLimits)).toEqual([
      false,
      false,
      false,
    ]);
  });
});
