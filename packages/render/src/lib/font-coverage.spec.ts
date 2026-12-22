import { bundledFonts, fontBytes } from '../render.fixtures.js';
import { undrawnCharacters } from './font-coverage.js';

const faces = fontBytes(bundledFonts());

const bytesOf = (size: number, ...values: readonly number[]): number[] =>
  values.flatMap((value) =>
    Array.from(
      { length: size },
      (_, index) => Math.floor(value / 256 ** (size - 1 - index)) % 256,
    ),
  );

const word = (...values: readonly number[]) => bytesOf(2, ...values);

const long = (...values: readonly number[]) => bytesOf(4, ...values);

const faceOf = (
  subtable: readonly number[],
  platform = 3,
  encoding = 1,
): Uint8Array =>
  new Uint8Array([
    ...long(0x1_00_00),
    ...word(1, 0, 0, 0),
    ...long(0x63_6d_61_70, 0, 28, 12 + subtable.length),
    ...word(0, 1, platform, encoding),
    ...long(12),
    ...subtable,
  ]);

const segments = [
  ...word(4, 0, 0, 6, 0, 0, 0),
  ...word(0x42, 0x62, 0xff_ff),
  ...word(0),
  ...word(0x41, 0x61, 0xff_ff),
  ...word(0, 0xff_9f, 1),
  ...word(6, 0, 0),
  ...word(7, 0),
];

const groups = [...word(12, 0), ...long(0, 0, 1, 0x1_f5_12, 0x1_f5_13, 9)];

describe('undrawnCharacters', () => {
  it('names what no bundled face holds, each once, in order of appearance', () => {
    expect(
      undrawnCharacters('Å β Ж → \u6f22 \u2713 \u6f22 \u{1f512}', faces),
    ).toEqual(['\u6f22', '\u2713', '\u{1f512}']);
  });

  it('leaves out what draws nothing', () => {
    expect(undrawnCharacters('a\n\t\u3000\u200d\ufe0f\u0007', faces)).toEqual(
      [],
    );
  });

  it('takes a character drawn through another form of it as drawn', () => {
    expect(undrawnCharacters('\u212b \u212a \u226e', faces)).toEqual([]);
  });

  it('reads the segments of a face, through its glyph array too', () => {
    expect(undrawnCharacters('ABCab\u{1f512}', [faceOf(segments)])).toEqual([
      'B',
      'C',
      'a',
      '\u{1f512}',
    ]);
  });

  it('reads the groups of a face past the first plane', () => {
    expect(
      undrawnCharacters('A\u{1f512}\u{1f513}\u{1f514}', [
        faceOf(groups, 3, 10),
      ]),
    ).toEqual(['A', '\u{1f514}']);
  });

  it('takes a character any one of the faces holds as drawn', () => {
    expect(
      undrawnCharacters('A\u{1f512}', [faceOf(segments), faceOf(groups, 0, 4)]),
    ).toEqual([]);
  });

  it.each([
    ['no face', []],
    ['a face it cannot read', [...faces, new Uint8Array([1, 2, 3])]],
    ['a glyph array cut short', [faceOf(segments.slice(0, -4))]],
    ['a face with no Unicode table', [...faces, faceOf(segments, 1, 0)]],
    ['a table in a form it does not know', [...faces, faceOf(word(6, 0))]],
  ])('answers none with %s, since it cannot tell', (_, offered) => {
    expect(undrawnCharacters('A\u6f22', offered)).toEqual([]);
  });
});
