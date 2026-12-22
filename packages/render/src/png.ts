import {
  defaultRenderTheme,
  type RenderTheme,
  type UnplacedEndpoint,
} from '@saerskriven/canvas';
import type { Locale } from '@saerskriven/i18n';
import type { Diagram, Model } from '@saerskriven/model';
import { Result } from 'effect';
import type { DiagramOptions } from './lib/diagram-options.js';
import { undrawnCharacters } from './lib/font-coverage.js';
import { renderSvg } from './lib/svg-document.js';
import { rasterizeSvg, type ResvgAssets, type ResvgFailure } from './resvg.js';

export { ResvgFailure } from './resvg-failures.js';

const unshownTitle = /<title>[^<]*<\/title>/u;

/** Default raster size on the longer edge, in pixels. */
export const defaultLongEdge = 1568;

/**
 * The face a caller leads the rasterizer's faces with. A family no face
 * carries falls back to the family of the first face offered, so the regular
 * face leading makes the fallback Liberation Sans in every weight and style.
 */
export const drawingFace = 'LiberationSans-Regular.ttf';

/** Orders faces with the requested fallback first, or reports its absence. */
export function ledBy<T>(
  faces: readonly T[],
  named: (face: T) => string,
  leading: string,
  subject: string,
): Result.Result<readonly T[], string> {
  const leads = (face: T): boolean => named(face) === leading;
  return faces.some(leads)
    ? Result.succeed([
        ...faces.filter(leads),
        ...faces.filter((face) => !leads(face)),
      ])
    : Result.fail(`${subject} holds no ${leading}, which text is set in`);
}

/** Rasterizer assets, output size, and resolved appearance. */
export type PngOptions = DiagramOptions & {
  readonly assets: ResvgAssets;
  readonly longEdge?: number;
  readonly theme?: RenderTheme;
};

/**
 * PNG bytes, pixel dimensions, undrawn flow endpoints, and the characters
 * {@link undrawnCharacters} finds no glyph for in the faces.
 */
export type PngImage = {
  readonly png: Uint8Array;
  readonly width: number;
  readonly height: number;
  readonly unplaced: readonly UnplacedEndpoint[];
  readonly undrawn: readonly string[];
};

/**
 * One diagram as a PNG: {@link renderSvg} in `locale`, rasterized on its
 * themed background at `longEdge` pixels on the longer side,
 * {@link defaultLongEdge} by default.
 */
export async function renderPng(
  diagram: Diagram,
  model: Model,
  locale: Locale,
  options: PngOptions,
): Promise<Result.Result<PngImage, ResvgFailure>> {
  const theme = options.theme ?? defaultRenderTheme;
  const drawn = renderSvg(diagram, model, locale, theme, options);
  const raster = await rasterizeSvg(
    drawn.svg,
    options.assets,
    options.longEdge ?? defaultLongEdge,
  );
  return Result.map(raster, (image) => ({
    png: image.png,
    width: image.width,
    height: image.height,
    unplaced: drawn.unplaced,
    undrawn: undrawnCharacters(
      drawn.svg.replace(unshownTitle, ''),
      options.assets.fonts,
    ),
  }));
}
