import { ShareLinkFailure } from '@saerskriven/formats/share-link';
import type { DiagramShare, DiagramShareFailure } from '@saerskriven/model';
import { Data } from 'effect';
import { diagramTitle } from '../messages/diagram-title.js';
import type { Speaker } from '../messages/said.js';
import { LinkFailure } from '../store/state.js';
import type { NoticeText } from '../ui/detail-lines.js';
import { describeOperation, linkFailureLines } from '../ui/failure-notice.js';

/** What a one-diagram link carries and leaves out, without the model it holds. */
export type DiagramShareCounts = Omit<DiagramShare, 'model'>;

/**
 * What the last Share or Share diagram did, as data the report region words.
 * `Shared` is a link to the model on the clipboard, with its length in
 * characters, and `DiagramShared` a link to one diagram, with that diagram's
 * stored title and what the link carries and leaves out. `Refused` is a link
 * that was not written, `Unshareable` a diagram the model would not cut out,
 * and `ClipboardRefused` a link the browser would not take, with the text it
 * raised.
 */
export type ShareNotice = Data.TaggedEnum<{
  Shared: { readonly length: number };
  DiagramShared: {
    readonly length: number;
    readonly diagram: string;
    readonly counts: DiagramShareCounts;
  };
  Refused: { readonly failure: LinkFailure };
  Unshareable: { readonly failure: DiagramShareFailure };
  ClipboardRefused: { readonly reason: string };
}>;

/** Constructors for {@link ShareNotice}, plus Effect's `$is` and `$match`. */
export const ShareNotice = Data.taggedEnum<ShareNotice>();

/**
 * A share notice in the reader's language. A link past the length a link may
 * hold points to Save, and the one written says who can read it. A
 * one-diagram link also counts what it leaves out, what travels because it
 * applies to the whole model, and the flow ends it holds free, each only
 * where there is one.
 */
export function describeShareNotice(
  t: Speaker,
  notice: ShareNotice,
): NoticeText {
  return ShareNotice.$match(notice, {
    Shared: ({ length }) => ({
      headline: t('reports.shared', { length }),
      details: [t('reports.shared-disclosure')],
    }),
    DiagramShared: ({ length, diagram, counts }) => ({
      headline: t('reports.shared-diagram', {
        length,
        diagram: diagramTitle(diagram, t),
      }),
      details: [
        ...listed(t, 'reports.shared-diagram-left-out', [
          ['reports.count-other-diagrams', counts.left.diagrams],
          ['reports.count-elements', counts.left.elements],
          ['reports.count-threats', counts.left.threats],
          ['reports.count-mitigations', counts.left.mitigations],
          ['reports.count-assumptions', counts.left.assumptions],
        ]),
        ...listed(t, 'reports.shared-diagram-model-wide', [
          ['reports.count-threats', counts.modelThreats],
          ['reports.count-assumptions', counts.modelAssumptions],
        ]),
        ...(counts.freedEnds > 0
          ? [
              t('reports.shared-diagram-freed-ends', {
                count: counts.freedEnds,
              }),
            ]
          : []),
        t('reports.shared-diagram-disclosure'),
      ],
    }),
    Refused: ({ failure }) => ({
      headline: t(
        tooLarge(failure) ? 'reports.share-too-large' : 'reports.share-refused',
      ),
      details: linkFailureLines(t, failure),
    }),
    Unshareable: ({ failure }) => ({
      headline: t('reports.share-refused'),
      details: describeOperation(t, failure),
    }),
    ClipboardRefused: ({ reason }) => ({
      headline: t('reports.share-clipboard-refused'),
      details: [reason],
    }),
  });
}

type CountId =
  | 'reports.count-other-diagrams'
  | 'reports.count-elements'
  | 'reports.count-threats'
  | 'reports.count-mitigations'
  | 'reports.count-assumptions';

function listed(
  t: Speaker,
  sentence:
    | 'reports.shared-diagram-left-out'
    | 'reports.shared-diagram-model-wide',
  counts: readonly (readonly [CountId, number])[],
): readonly string[] {
  const items = counts
    .filter(([, count]) => count > 0)
    .map(([id, count]) => t(id, { count }));
  return items.length === 0 ? [] : [t(sentence, { items })];
}

function tooLarge(failure: LinkFailure): boolean {
  return (
    LinkFailure.$is('Codec')(failure) &&
    (ShareLinkFailure.$is('TooLong')(failure.failure) ||
      ShareLinkFailure.$is('PastReadBound')(failure.failure))
  );
}
