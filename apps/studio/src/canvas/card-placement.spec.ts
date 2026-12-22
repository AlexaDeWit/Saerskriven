import { besideBox } from './card-placement.js';

const size = { width: 200, height: 100 };

const room = { width: 1000, top: 100, bottom: 600 };

const boxAt = (minX: number, minY: number, width = 100, height = 80) => ({
  minX,
  minY,
  maxX: minX + width,
  maxY: minY + height,
});

describe('besideBox', () => {
  it('stands right of the box, level with its top, where there is room', () => {
    expect(besideBox(boxAt(300, 200), size, room)).toEqual({
      left: 416,
      top: 200,
    });
  });

  it('stands left of it where the right has no room', () => {
    expect(besideBox(boxAt(800, 200), size, room)).toEqual({
      left: 584,
      top: 200,
    });
  });

  it('stands under it, or else over it, where neither side has room', () => {
    expect(besideBox(boxAt(50, 200, 900), size, room)).toEqual({
      left: 50,
      top: 296,
    });
    expect(besideBox(boxAt(50, 480, 900), size, room)).toEqual({
      left: 50,
      top: 364,
    });
  });

  it('goes over a box whose space under it ends above the foot of the room', () => {
    const { top } = besideBox(boxAt(50, 410, 900), size, room);

    expect(top + size.height).toBeLessThanOrEqual(410);
  });

  it('keeps between the top and the foot of the room beside a box that reaches past them', () => {
    expect(besideBox(boxAt(300, 20), size, room).top).toBe(100);
    expect(besideBox(boxAt(300, 580), size, room).top).toBe(500);
  });

  it('stands over a box that fills the room, at the right edge', () => {
    expect(besideBox(boxAt(10, 10, 980, 580), size, room)).toEqual({
      left: 792,
      top: 100,
    });
  });

  it.each([
    ['left', boxAt(-900, 200)],
    ['right', boxAt(2000, 200)],
  ])('stays inside the room for a box out of view on the %s', (_, box) => {
    const { left } = besideBox(box, size, room);

    expect(left).toBeGreaterThanOrEqual(8);
    expect(left + size.width).toBeLessThanOrEqual(room.width - 8);
  });

  it('keeps to the left edge in a room narrower than the card', () => {
    expect(besideBox(boxAt(20, 20), size, { ...room, width: 150 }).left).toBe(
      8,
    );
  });
});
