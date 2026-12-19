import { crosses, inside, polylinesMeet } from './canvas-geometry.js';

const box = { position: { x: 0, y: 0 }, size: { width: 10, height: 10 } };

describe('the geometry of a laid-out diagram', () => {
  it('counts a box inside another only where it lies wholly within it', () => {
    expect(
      inside({ position: { x: 2, y: 2 }, size: { width: 8, height: 8 } }, box),
    ).toBe(true);
    expect(
      inside({ position: { x: 2, y: 2 }, size: { width: 9, height: 8 } }, box),
    ).toBe(false);
  });

  it('counts a route through a box, but not one along its edge', () => {
    expect(
      crosses(
        [
          { x: -5, y: 5 },
          { x: 15, y: 5 },
        ],
        box,
      ),
    ).toBe(true);
    expect(
      crosses(
        [
          { x: -5, y: 0 },
          { x: 15, y: 0 },
        ],
        box,
      ),
    ).toBe(false);
  });

  it('finds where two polylines meet, a touch included, and where they do not', () => {
    const line = [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
    ];
    expect(
      polylinesMeet(line, [
        { x: 0, y: 10 },
        { x: 10, y: 0 },
      ]),
    ).toBe(true);
    expect(
      polylinesMeet(line, [
        { x: 10, y: 10 },
        { x: 20, y: 0 },
      ]),
    ).toBe(true);
    expect(
      polylinesMeet(line, [
        { x: 0, y: 5 },
        { x: 4, y: 9 },
        { x: 4, y: 20 },
      ]),
    ).toBe(false);
  });
});
