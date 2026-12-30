import {
  boxesOverlap,
  boxesShareArea,
  boxHolds,
  boxMeetsEllipse,
  boxOfPoints,
  boxSegmentGap,
  cornersOfBox,
  lineEntersBox,
  segmentMeetsBox,
  segmentsOfBox,
  segmentsOfPolyline,
  shiftedBy,
  type Box,
  type Ellipse,
} from './geometry.js';

const unitBox: Box = { minX: 0, minY: 0, maxX: 100, maxY: 100 };

const wideBox: Box = { minX: 0, minY: 0, maxX: 200, maxY: 100 };

const wideEllipse: Ellipse = {
  centre: { x: 100, y: 50 },
  radiusX: 100,
  radiusY: 50,
};

describe('boxOfPoints', () => {
  it('holds every point it is given', () => {
    expect(
      boxOfPoints([
        { x: 10, y: -4 },
        { x: -6, y: 30 },
      ]),
    ).toEqual({ minX: -6, minY: -4, maxX: 10, maxY: 30 });
  });

  it('gives no box for no points', () => {
    expect(boxOfPoints([])).toBeUndefined();
  });

  it('holds a run of a million points', () => {
    const points = Array.from({ length: 1_000_000 }, (_, index) => ({
      x: index,
      y: 0 - index,
    }));

    expect(boxOfPoints(points)).toEqual({
      minX: 0,
      minY: -999_999,
      maxX: 999_999,
      maxY: 0,
    });
  });
});

describe('segmentsOfPolyline', () => {
  it('runs one segment between each pair in turn', () => {
    expect(
      segmentsOfPolyline([
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
      ]),
    ).toEqual([
      { from: { x: 0, y: 0 }, to: { x: 10, y: 0 } },
      { from: { x: 10, y: 0 }, to: { x: 10, y: 10 } },
    ]);
  });

  it('runs nothing between one point and itself alone', () => {
    expect(segmentsOfPolyline([{ x: 0, y: 0 }])).toEqual([]);
  });
});

describe('segmentsOfBox', () => {
  it('closes the four sides back on the corner it started from', () => {
    const sides = segmentsOfBox(unitBox);
    expect(sides).toHaveLength(4);
    expect(sides[3].to).toEqual(sides[0].from);
  });
});

describe('cornersOfBox and shiftedBy', () => {
  it('names the four corners and moves a point by an offset', () => {
    expect(cornersOfBox(unitBox)).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ]);
    expect(shiftedBy({ x: 1, y: 2 }, { x: 10, y: 20 })).toEqual({
      x: 11,
      y: 22,
    });
  });
});

describe('boxesOverlap', () => {
  it('counts a shared edge as an overlap', () => {
    expect(
      boxesOverlap(unitBox, { minX: 100, minY: 0, maxX: 200, maxY: 100 }),
    ).toBe(true);
  });

  it('leaves a box beside it clear', () => {
    expect(
      boxesOverlap(unitBox, { minX: 101, minY: 0, maxX: 200, maxY: 100 }),
    ).toBe(false);
  });
});

describe('boxMeetsEllipse', () => {
  it('meets a box the ellipse reaches into along its longer axis', () => {
    expect(
      boxMeetsEllipse(
        { minX: 180, minY: 40, maxX: 220, maxY: 60 },
        wideEllipse,
      ),
    ).toBe(true);
  });

  it('counts a box its edge only touches', () => {
    expect(
      boxMeetsEllipse(
        { minX: 200, minY: 40, maxX: 220, maxY: 60 },
        wideEllipse,
      ),
    ).toBe(true);
  });

  it('measures each axis in its own radius', () => {
    expect(
      boxMeetsEllipse(
        { minX: 150, minY: 80, maxX: 160, maxY: 90 },
        wideEllipse,
      ),
    ).toBe(true);
    expect(
      boxMeetsEllipse(
        { minX: 95, minY: 105, maxX: 105, maxY: 110 },
        wideEllipse,
      ),
    ).toBe(false);
  });

  it('leaves a box in the corner of its bounding box clear', () => {
    const corner: Box = { minX: 180, minY: 90, maxX: 200, maxY: 100 };
    expect(boxesOverlap(corner, wideBox)).toBe(true);
    expect(boxMeetsEllipse(corner, wideEllipse)).toBe(false);
  });
});

describe('segmentMeetsBox', () => {
  it('meets a box it runs through', () => {
    expect(
      segmentMeetsBox(
        { from: { x: -50, y: 50 }, to: { x: 150, y: 50 } },
        unitBox,
      ),
    ).toBe(true);
  });

  it('meets a box it ends inside', () => {
    expect(
      segmentMeetsBox(
        { from: { x: -50, y: 50 }, to: { x: 50, y: 50 } },
        unitBox,
      ),
    ).toBe(true);
  });

  it('clears a box it passes beside', () => {
    expect(
      segmentMeetsBox(
        { from: { x: -50, y: 200 }, to: { x: 150, y: 200 } },
        unitBox,
      ),
    ).toBe(false);
  });

  it('clears a box whose corner a diagonal passes outside of', () => {
    expect(
      segmentMeetsBox(
        { from: { x: 140, y: 80 }, to: { x: 80, y: 140 } },
        unitBox,
      ),
    ).toBe(false);
  });

  it('reads a run of no length as the point it stands at', () => {
    expect(
      segmentMeetsBox(
        { from: { x: 50, y: 50 }, to: { x: 50, y: 50 } },
        unitBox,
      ),
    ).toBe(true);
    expect(
      segmentMeetsBox(
        { from: { x: 500, y: 50 }, to: { x: 500, y: 50 } },
        unitBox,
      ),
    ).toBe(false);
  });
});

describe('boxSegmentGap', () => {
  it('is zero where the run meets the box', () => {
    expect(
      boxSegmentGap(unitBox, { from: { x: -10, y: 50 }, to: { x: 50, y: 50 } }),
    ).toBe(0);
  });

  it('is the gap across where the box faces the run', () => {
    expect(
      boxSegmentGap(unitBox, {
        from: { x: 20, y: 116 },
        to: { x: 80, y: 116 },
      }),
    ).toBe(16);
  });

  it('is the distance from a corner where a long run passes it', () => {
    expect(
      boxSegmentGap(unitBox, {
        from: { x: 110, y: 250 },
        to: { x: 250, y: 110 },
      }),
    ).toBeCloseTo(160 / Math.SQRT2);
  });

  it('is the distance to the box from a run of no length', () => {
    expect(
      boxSegmentGap(unitBox, {
        from: { x: 130, y: 140 },
        to: { x: 130, y: 140 },
      }),
    ).toBe(50);
  });

  it('is the distance to the near end where the box hangs past it', () => {
    expect(
      boxSegmentGap(unitBox, {
        from: { x: 130, y: 140 },
        to: { x: 300, y: 140 },
      }),
    ).toBe(50);
  });
});

const shifted = (by: number) => ({
  minX: by,
  minY: by,
  maxX: 10 + by,
  maxY: 10 + by,
});

const line = (y: number, end = y) => [
  { x: -5, y },
  { x: 15, y: end },
];

describe('one box against another, or against a line', () => {
  const box = { minX: 0, minY: 0, maxX: 10, maxY: 10 };

  it('counts area shared, but not an edge or a corner', () => {
    expect(boxesShareArea(box, shifted(9))).toBe(true);
    expect(boxesShareArea(box, shifted(10))).toBe(false);
  });

  it('counts a box held by another only where it lies wholly within it', () => {
    expect(boxHolds(box, { ...box, minX: 2, minY: 2 })).toBe(true);
    expect(boxHolds(box, shifted(1))).toBe(false);
  });

  it('counts a line through a box, slanted or straight, but not one along its edge', () => {
    expect(lineEntersBox(line(5), box)).toBe(true);
    expect(lineEntersBox(line(-5, 8), box)).toBe(true);
    expect(lineEntersBox(line(-15, 2), box)).toBe(false);
    expect(lineEntersBox(line(0), box)).toBe(false);
  });
});
