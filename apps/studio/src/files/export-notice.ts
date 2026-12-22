import { listedCharacters, type SvgDocument } from '@saerskriven/render';
import { Data } from 'effect';
import { assetFailureLine, type AssetFailure } from '../asset-failure.js';
import type { Speaker } from '../messages/said.js';
import type { NoticeText } from '../ui/detail-lines.js';

type UnplacedFlow = SvgDocument['unplaced'][number];

/**
 * A report from the last export, as data the report region words. Every
 * variant but `Incomplete` is a refusal, which stands until dismissed or
 * replaced. `Incomplete` is a written export that left a flow out, or holds
 * characters no bundled face draws, or both. A reason, a compiler sentence or
 * a rasterizer sentence is the text a browser or a compiler raised, and stays
 * a literal line.
 */
export type ExportNotice = Data.TaggedEnum<{
  Incomplete: {
    readonly unplaced: readonly UnplacedFlow[];
    readonly undrawn: readonly string[];
  };
  WriteRefused: { readonly reason: string };
  AssetsUnavailable: {
    readonly reader: 'compiler' | 'rasterizer';
    readonly failure: AssetFailure;
  };
  CompileRefused: { readonly sentences: readonly string[] };
  NoPdf: {};
  DrawRefused: { readonly sentence: string };
}>;

/** Constructors for {@link ExportNotice}, plus Effect's `$is` and `$match`. */
export const ExportNotice = Data.taggedEnum<ExportNotice>();

/** Whether a notice reports a refused export rather than a written one. */
export function isRefusal(notice: ExportNotice): boolean {
  return !ExportNotice.$is('Incomplete')(notice);
}

/** An export notice in the reader's language, with ids and raised text unchanged. */
export function describeExportNotice(
  t: Speaker,
  notice: ExportNotice,
): NoticeText {
  return ExportNotice.$match(notice, {
    Incomplete: ({ unplaced, undrawn }) => {
      const lost = undrawn.length === 0 ? [] : [undrawnLine(t, undrawn)];
      const left = unplaced.map(({ flow, side, element }) =>
        t(
          side === 'source'
            ? 'reports.unplaced-source'
            : 'reports.unplaced-target',
          { flow, element },
        ),
      );
      return left.length === 0
        ? { headline: lost.join(''), details: [] }
        : { headline: t('reports.unplaced'), details: [...left, ...lost] };
    },
    WriteRefused: ({ reason }) => ({
      headline: t('reports.write-refused'),
      details: [reason],
    }),
    AssetsUnavailable: ({ reader, failure }) => ({
      headline: t(
        reader === 'compiler'
          ? 'reports.compiler-unavailable'
          : 'reports.rasterizer-unavailable',
      ),
      details: [assetFailureLine(t, failure)],
    }),
    CompileRefused: ({ sentences }) => ({
      headline: t('reports.compile-refused'),
      details: sentences,
    }),
    NoPdf: () => ({ headline: t('reports.no-pdf'), details: [] }),
    DrawRefused: ({ sentence }) => ({
      headline: t('reports.draw-refused'),
      details: [sentence],
    }),
  });
}

function undrawnLine(t: Speaker, undrawn: readonly string[]): string {
  return t('reports.undrawn', {
    count: undrawn.length,
    characters: listedCharacters(undrawn),
  });
}
