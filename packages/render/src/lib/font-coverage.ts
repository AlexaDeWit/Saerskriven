import { Result } from 'effect';

const undrawable = /[\s\p{Cc}\p{Default_Ignorable_Code_Point}]/u;

const tableRecordBytes = 16;

const encodingRecordBytes = 8;

const characterMapTag = 0x63_6d_61_70;

const unicodePlatform = 0;

const windowsPlatform = 3;

const windowsUnicodeEncodings: readonly number[] = [1, 10];

type GlyphLookup = (codePoint: number) => boolean;

/**
 * The characters of `source` that none of `fonts` holds a glyph for, each
 * once, in the order they appear. A PDF or a PNG set in those faces draws a
 * box for each. A character whose composed or decomposed form a face holds is
 * drawn as that form. White space, control characters and the characters that draw
 * nothing are left out. A face this cannot read could hold any of them, so
 * with one among `fonts`, or with no face at all, it answers none.
 */
export function undrawnCharacters(
  source: string,
  fonts: readonly Uint8Array[],
): readonly string[] {
  return Result.getOrElse(
    Result.try(() => {
      const lookups = fonts.map(glyphLookup);
      return lookups.length === 0 || lookups.includes(undefined)
        ? []
        : [...new Set(source)].filter(
            (character) =>
              !undrawable.test(character) &&
              !lookups.some(
                (holds) => holds !== undefined && drawnBy(holds, character),
              ),
          );
    }),
    () => [],
  );
}

function drawnBy(holds: GlyphLookup, character: string): boolean {
  return [character, character.normalize(), character.normalize('NFD')].some(
    (form) => Array.from(form, (part) => part.codePointAt(0) ?? 0).every(holds),
  );
}

function glyphLookup(font: Uint8Array): GlyphLookup | undefined {
  const view = new DataView(font.buffer, font.byteOffset, font.byteLength);
  const table = characterMap(view);
  const lookups =
    table === undefined
      ? []
      : unicodeSubtables(view, table).flatMap((at) => {
          const format = view.getUint16(at);
          if (format === 4) {
            return [segmentLookup(view, at)];
          }
          return format === 12 ? [groupLookup(view, at)] : [];
        });
  return lookups.length === 0
    ? undefined
    : (codePoint) => lookups.some((holds) => holds(codePoint));
}

function characterMap(view: DataView): number | undefined {
  const record = upTo(view.getUint16(4))
    .map((index) => 12 + index * tableRecordBytes)
    .find((at) => view.getUint32(at) === characterMapTag);
  return record === undefined ? undefined : view.getUint32(record + 8);
}

function unicodeSubtables(view: DataView, table: number): readonly number[] {
  return upTo(view.getUint16(table + 2)).flatMap((index) => {
    const at = table + 4 + index * encodingRecordBytes;
    const platform = view.getUint16(at);
    const encoding = view.getUint16(at + 2);
    return platform === unicodePlatform ||
      (platform === windowsPlatform &&
        windowsUnicodeEncodings.includes(encoding))
      ? [table + view.getUint32(at + 4)]
      : [];
  });
}

function segmentLookup(view: DataView, at: number): GlyphLookup {
  const bytes = view.getUint16(at + 6);
  const ends = at + 14;
  const starts = ends + bytes + 2;
  const deltas = starts + bytes;
  const offsets = deltas + bytes;
  const segments = upTo(bytes / 2).map((index) => {
    const step = index * 2;
    return {
      end: view.getUint16(ends + step),
      start: view.getUint16(starts + step),
      delta: view.getUint16(deltas + step),
      offset: view.getUint16(offsets + step),
      offsetAt: offsets + step,
    };
  });
  return (codePoint) => {
    const segment = segments.find(({ end }) => codePoint <= end);
    if (segment === undefined || codePoint < segment.start) {
      return false;
    }
    const glyph =
      segment.offset === 0
        ? codePoint
        : view.getUint16(
            segment.offsetAt + segment.offset + (codePoint - segment.start) * 2,
          );
    return glyph !== 0 && (glyph + segment.delta) % 0x1_00_00 !== 0;
  };
}

function groupLookup(view: DataView, at: number): GlyphLookup {
  const groups = upTo(view.getUint32(at + 12)).map((index) => {
    const group = at + 16 + index * 12;
    return {
      start: view.getUint32(group),
      end: view.getUint32(group + 4),
      glyph: view.getUint32(group + 8),
    };
  });
  return (codePoint) =>
    groups.some(
      ({ start, end, glyph }) =>
        codePoint >= start &&
        codePoint <= end &&
        glyph + codePoint - start !== 0,
    );
}

function upTo(count: number): readonly number[] {
  return Array.from({ length: count }, (_, index) => index);
}
