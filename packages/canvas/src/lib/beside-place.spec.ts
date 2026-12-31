import { placeBeside } from './beside-place.js';
import { boxesShareArea, grownBox, lineEntersBox } from './geometry.js';
import { centreOf, nodeBox, type NodeBox } from './handles.js';

const boxAt = (
  x: number,
  y: number,
  size = { width: 120, height: 80 },
): NodeBox => ({ position: { x, y }, size });

const target = boxAt(7, 13);

const placed = (...given: Parameters<typeof placeBeside>): NodeBox => {
  const box = placeBeside(...given);
  if (box === undefined) {
    throw new Error('No clear place');
  }
  return box;
};

const inLine = (one: NodeBox, other: NodeBox): boolean =>
  centreOf(one).x === centreOf(other).x ||
  centreOf(one).y === centreOf(other).y;

describe('placeBeside', () => {
  it('puts the box in line with the one it goes beside, with room for a flow', () => {
    const box = placed(target, [], []);
    expect(inLine(box, target)).toBe(true);
    expect(boxesShareArea(grownBox(nodeBox(target), 80), nodeBox(box))).toBe(
      false,
    );
  });

  it('keeps the room of a layout to every other box, and on the grid off the line', () => {
    const cross = [
      boxAt(7, -300, { width: 120, height: 280 }),
      boxAt(7, 130, { width: 120, height: 280 }),
      boxAt(-500, 13, { width: 480, height: 80 }),
      boxAt(160, 13, { width: 480, height: 80 }),
    ];
    const box = placed(target, cross, []);
    for (const other of cross) {
      expect(boxesShareArea(grownBox(nodeBox(other), 50), nodeBox(box))).toBe(
        false,
      );
    }
    expect([box.position.x % 25, box.position.y % 25].map(Math.abs)).toEqual([
      0, 0,
    ]);
  });

  it('keeps off a line drawn across the nearest place', () => {
    const near = placed(target, [], []);
    const { x, y } = centreOf(near);
    const line = [
      { x: x - 40, y: y - 30 },
      { x: x + 40, y: y + 30 },
    ];
    expect(lineEntersBox(line, nodeBox(placed(target, [], [line])))).toBe(
      false,
    );
  });

  it('goes outside a box around the one it goes beside, however large', () => {
    const around = boxAt(-3000, -3000, { width: 6000, height: 6000 });
    expect(
      boxesShareArea(nodeBox(around), nodeBox(placed(target, [around], []))),
    ).toBe(false);
  });

  it('gives none where lines leave no place clear', () => {
    const rows = Array.from({ length: 200 }, (_, index) => [
      { x: -5000, y: index * 50 - 5000 },
      { x: 5000, y: index * 50 - 5000 },
    ]);
    expect(placeBeside(target, [], rows)).toBeUndefined();
  });
});
