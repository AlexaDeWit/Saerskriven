import {
  openThreatsBySeverity,
  severitySchema,
  threatFlags,
  type ElementId,
  type Model,
  type Point,
  type Severity,
  type Size,
} from '@saerskriven/model';
import type { ReactElement } from 'react';
import { shiftedBy, type Box } from './geometry.js';
import type { NodeBox } from './handles.js';
import type { CanvasNode } from './layout.js';
import { svgNumber } from './numbers.js';
import { polylinePath, translate } from './paths.js';
import {
  frameReachAt,
  fullZoomFine,
  zoomedOutScale,
  type FrameView,
} from './resize-frame.js';
import { canvasClassNames, severityToneClass } from './stylesheet.js';
import { badgeRadius, strokeWidths } from './tokens.js';

const badgeGap = 3;

const countOffset = -4.25;

const markOffset = 6.25;

const flagMarkOffset = 4;

const secondaryCentre = badgeRadius.primary + badgeGap + badgeRadius.secondary;

/**
 * Order of the severities, worst last. `undecided` ranks zero because it is
 * the absence of an assessment, so the rank also says whether a severity has
 * been assessed at all.
 */
export const severityRank = {
  undecided: 0,
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
} as const satisfies Record<Severity, number>;

/**
 * The marks a threat badge letters, which the app drawing it supplies in its
 * reader's language: one per severity under the count, so the severity reads
 * with the colour ignored, and `flag` inside the flag mark's triangle. The
 * marks of one set differ from each other.
 */
export type BadgeMarks = {
  readonly severity: { readonly [S in Severity]: string };
  readonly flag: string;
};

/**
 * What an element's badge says. A `counted` badge has open threats naming
 * the element: `count` is how many, `severity` the worst assessed among them
 * or `undecided` where none has been assessed, and `secondary` what the
 * second badge carries, how many of them are undecided, zero where every one
 * is. `flagged` is whether any threat naming the element, in any status,
 * carries a flag. A `flag-only` badge is an element no open threat names
 * that a flagged threat does, and draws the flag mark with no count.
 */
export type ThreatBadge =
  | {
      readonly kind: 'counted';
      readonly count: number;
      readonly severity: Severity;
      readonly secondary: number;
      readonly flagged: boolean;
    }
  | { readonly kind: 'flag-only' };

type CountedBadge = Extract<ThreatBadge, { kind: 'counted' }>;

/**
 * The badge each element earns, keyed by element id, over the whole model.
 * Open is the model's own definition, taken from `openThreatsBySeverity`, so
 * a badge, the register and the CLI count one set of threats, and a flag is
 * the one `threatFlags` derives. An element no open and no flagged threat
 * names has no entry.
 */
export function badgesByElement(model: Model): Map<ElementId, ThreatBadge> {
  const counted = openCountsByElement(model);
  const flagged = flaggedElements(model);
  return new Map(
    [...new Set([...counted.keys(), ...flagged])].map((element) => {
      const bySeverity = counted.get(element);
      return [
        element,
        bySeverity === undefined
          ? { kind: 'flag-only' }
          : { ...badgeOf(bySeverity), flagged: flagged.has(element) },
      ];
    }),
  );
}

/**
 * Where an element's badge hangs on its box: the top-right corner, in the
 * element's own coordinates.
 */
export function badgeAnchor(size: Size): Point {
  return { x: size.width, y: 0 };
}

/** {@link badgeAnchor} in diagram coordinates, for a placed node. */
export function placedBadgeAnchor(box: NodeBox): Point {
  return shiftedBy(badgeAnchor(box.size), box.position);
}

/**
 * Whether a node's badge steps out past its corner while the node is
 * selected. A boundary curve's corner handles sit outside its corners, clear
 * of a badge on the corner, so its badge stays there.
 */
export function badgeStepsOut(node: CanvasNode): boolean {
  return node.badge !== undefined && node.kind !== 'boundary-curve';
}

/**
 * Where a selected node hangs its badge, in its own coordinates. A badge that
 * {@link badgeStepsOut} moves out along the top-right corner's diagonal by
 * its reach, ring included, the gap between its stacked marks and the
 * thickness of the frame of resize targets for the view's pointer, so all of
 * it lies clear of the element and of the corner's target, and it takes a
 * press at its centre. Like the frame, the step keeps its length on screen
 * when the view is zoomed out, so the badge stands as far from the target
 * there as at full zoom. A view left out is full zoom on a fine pointer. The
 * layout and every export keep the badge on {@link badgeAnchor}.
 */
export function selectedBadgeAnchor(
  node: CanvasNode,
  view: FrameView = fullZoomFine,
): Point {
  return selectedBadgeAnchorAt(node, zoomedOutScale(view.zoom), view.coarse);
}

/**
 * {@link selectedBadgeAnchor} in a view given by its {@link zoomedOutScale}
 * rather than its zoom, which a canvas reads once per change of scale.
 */
export function selectedBadgeAnchorAt(
  node: CanvasNode,
  scale: number,
  coarse: boolean,
): Point {
  const corner = badgeAnchor(node.size);
  const badge = badgeStepsOut(node) ? node.badge : undefined;
  if (badge === undefined) {
    return corner;
  }
  const step =
    (badgeExtent(badge).radius + strokeWidths.badgeRing / 2 + badgeGap) *
      scale +
    frameReachAt(scale, coarse);
  return shiftedBy(corner, { x: step, y: -step });
}

/** The way a badge's marks stack from the point it hangs on. */
export type BadgeStack = 'left' | 'down';

/**
 * The way a node's marks stack: `left` along its top edge, clear of a flow
 * that ends on its right side, or `down` for a trust boundary and a text
 * note, whose words run along the top and which no edit ends a flow on.
 */
export function badgeStackOf({ kind }: Pick<CanvasNode, 'kind'>): BadgeStack {
  return kind === 'actor' || kind === 'process' || kind === 'store'
    ? 'left'
    : 'down';
}

/** How far a badge reaches from the point it hangs on. */
export type BadgeExtent = {
  readonly radius: number;
  readonly depth: number;
};

/**
 * How far a badge reaches from the point it hangs on: `depth` the way a
 * secondary badge and a flag mark stack, and `radius` every other way.
 */
export function badgeExtent(badge: ThreatBadge): BadgeExtent {
  if (badge.kind === 'flag-only') {
    return { radius: badgeRadius.flag, depth: badgeRadius.flag };
  }
  return {
    radius: badgeRadius.primary,
    depth: badge.flagged
      ? flagCentre(badge) + badgeRadius.flag
      : countsDepth(badge),
  };
}

/** The box a badge fills when it hangs on `at`, in the coordinates of `at`. */
export function badgeBox(
  at: Point,
  badge: ThreatBadge,
  stack: BadgeStack,
): Box {
  const { radius, depth } = badgeExtent(badge);
  return {
    minX: at.x - (stack === 'left' ? depth : radius),
    minY: at.y - radius,
    maxX: at.x + radius,
    maxY: at.y + (stack === 'down' ? depth : radius),
  };
}

/**
 * The stacked threat badge, hanging on `at`. A counted badge's primary
 * carries the count over the mark of its severity, so the tone repeats what
 * the mark already says rather than carrying it alone. `countOffset` and
 * `markOffset` keep the two far enough apart that a mark carrying a diacritic,
 * such as the fr-CA high-severity `É`, clears the count above it at the
 * default export size, and both clear of the ring, which is the lettering's
 * own colour in the studio. The secondary comes after the
 * primary, the way of `stack`, and is left out where the model gives the two
 * nothing to say apart, and the flag mark comes after both. A flag-only badge
 * is the flag mark alone, centred on `at`.
 */
export function ThreatBadgeGlyph({
  badge,
  at,
  stack,
  marks,
}: {
  readonly badge: ThreatBadge;
  readonly at: Point;
  readonly stack: BadgeStack;
  readonly marks: BadgeMarks;
}): ReactElement {
  return (
    <g className={canvasClassNames.badge} transform={translate(at)}>
      {badge.kind === 'flag-only' ? (
        <FlagMarkGlyph at={{ x: 0, y: 0 }} mark={marks.flag} />
      ) : (
        <>
          <g className={canvasClassNames.badgePrimary}>
            <circle
              className={severityToneClass[badge.severity]}
              r={svgNumber(badgeRadius.primary)}
            />
            <text
              className={canvasClassNames.badgeCount}
              y={svgNumber(countOffset)}
            >
              {badge.count}
            </text>
            <text
              className={canvasClassNames.badgeMark}
              y={svgNumber(markOffset)}
            >
              {marks.severity[badge.severity]}
            </text>
          </g>
          {badge.secondary === 0 ? null : (
            <g
              className={canvasClassNames.badgeSecondary}
              transform={translate(stacked(stack, secondaryCentre))}
            >
              <circle
                className={severityToneClass.undecided}
                r={svgNumber(badgeRadius.secondary)}
              />
              <text className={canvasClassNames.badgeCount}>
                {badge.secondary}
              </text>
            </g>
          )}
          {badge.flagged ? (
            <FlagMarkGlyph
              at={stacked(stack, flagCentre(badge))}
              mark={marks.flag}
            />
          ) : null}
        </>
      )}
    </g>
  );
}

function stacked(stack: BadgeStack, by: number): Point {
  return stack === 'left' ? { x: -by, y: 0 } : { x: 0, y: by };
}

function FlagMarkGlyph({
  at,
  mark,
}: {
  readonly at: Point;
  readonly mark: string;
}): ReactElement {
  const reach = badgeRadius.flag;
  return (
    <g className={canvasClassNames.badgeFlag} transform={translate(at)}>
      <path
        className={canvasClassNames.toneFlag}
        d={`${polylinePath([
          { x: 0, y: -reach },
          { x: reach, y: reach },
          { x: -reach, y: reach },
        ])} Z`}
      />
      <text
        className={canvasClassNames.badgeMark}
        y={svgNumber(flagMarkOffset)}
      >
        {mark}
      </text>
    </g>
  );
}

function countsDepth(badge: CountedBadge): number {
  return badge.secondary === 0
    ? badgeRadius.primary
    : secondaryCentre + badgeRadius.secondary;
}

function flagCentre(badge: CountedBadge): number {
  return countsDepth(badge) + badgeGap + badgeRadius.flag;
}

function openCountsByElement(
  model: Model,
): Map<ElementId, Map<Severity, number>> {
  const counted = new Map<ElementId, Map<Severity, number>>();
  const open = openThreatsBySeverity(model);
  for (const severity of severitySchema.options) {
    for (const threat of open[severity]) {
      for (const element of new Set(threat.elements)) {
        const bySeverity = counted.get(element) ?? new Map<Severity, number>();
        bySeverity.set(severity, (bySeverity.get(severity) ?? 0) + 1);
        counted.set(element, bySeverity);
      }
    }
  }
  return counted;
}

function flaggedElements(model: Model): Set<ElementId> {
  return new Set(
    model.threats.flatMap((threat) =>
      threatFlags(model, threat).length === 0 ? [] : threat.elements,
    ),
  );
}

function badgeOf(
  bySeverity: ReadonlyMap<Severity, number>,
): Omit<CountedBadge, 'flagged'> {
  let count = 0;
  let worst: Severity = 'undecided';
  for (const [severity, held] of bySeverity) {
    count += held;
    if (severityRank[severity] > severityRank[worst]) {
      worst = severity;
    }
  }
  const undecided = bySeverity.get('undecided') ?? 0;
  return {
    kind: 'counted',
    count,
    severity: worst,
    secondary: undecided === count ? 0 : undecided,
  };
}
