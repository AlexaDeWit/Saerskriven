import { polylinesMeet, routesCross } from './canvas-geometry.js';

describe('the geometry of a laid-out diagram', () => {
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

  it('counts two routes as crossing where they meet anywhere but a point where both end, or the stretch they share from it', () => {
    const route = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ];
    expect(
      routesCross(route, [
        { x: 0, y: 0 },
        { x: 0, y: 10 },
      ]),
    ).toBe(false);
    expect(
      routesCross(route, [
        { x: 10, y: 10 },
        { x: 20, y: 10 },
      ]),
    ).toBe(false);
    expect(
      routesCross(route, [
        { x: 5, y: -5 },
        { x: 5, y: 5 },
      ]),
    ).toBe(true);
    expect(
      routesCross(route, [
        { x: 0, y: 0 },
        { x: 5, y: 0 },
      ]),
    ).toBe(true);
    expect(
      routesCross(route, [
        { x: 0, y: 0 },
        { x: 5, y: 0 },
        { x: 5, y: -10 },
      ]),
    ).toBe(false);
    expect(
      routesCross(route, [
        { x: 0, y: 0 },
        { x: 5, y: 0 },
        { x: 5, y: 5 },
        { x: 15, y: 5 },
      ]),
    ).toBe(true);
    expect(
      routesCross(route, [
        { x: 10, y: 10 },
        { x: 10, y: 0 },
        { x: 0, y: 0 },
      ]),
    ).toBe(true);
    expect(
      routesCross(route, [
        { x: 2, y: 0 },
        { x: 8, y: 0 },
      ]),
    ).toBe(true);
    expect(
      routesCross(route, [
        { x: 20, y: 0 },
        { x: 10, y: 5 },
      ]),
    ).toBe(true);
  });
});
