import {
  type Severity,
  type Threat,
  type ThreatStatus,
} from '@saerskriven/model';
import {
  assumptionOf,
  boxAt,
  elementId,
  mitigationOf,
  modelWith,
  threatOf,
} from '@saerskriven/model/fixtures';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  badgeAnchor,
  badgeBox,
  badgeStackOf,
  badgeExtent,
  badgesByElement,
  badgeStepsOut,
  selectedBadgeAnchor,
  selectedBadgeAnchorAt,
  severityRank,
  ThreatBadgeGlyph,
  type ThreatBadge,
} from './badges.js';
import {
  everyGlyphLayout,
  everyGlyphModel,
  nodeNamed,
  specMarks,
} from './canvas.fixtures.js';
import { boxesOverlap, boxOfPoints } from './geometry.js';
import { arrowheadPoints } from './paths.js';
import { frameReachAt, zoomedOutScale } from './resize-frame.js';
import { canvasClassNames, severityToneClass } from './stylesheet.js';
import {
  badgeRadius,
  canvasType,
  resizeFrame,
  strokeWidths,
} from './tokens.js';
import { textExtent } from './typography.js';

const badges = badgesByElement(everyGlyphModel);

const threat = (
  number: number,
  severity: Severity,
  status: ThreatStatus,
  elements: string[],
) => threatOf({ number, severity, status, elements });

const counted = (
  count: number,
  severity: Severity,
  secondary: number,
  flagged = false,
): ThreatBadge => ({ kind: 'counted', count, severity, secondary, flagged });

const flagOnly: ThreatBadge = { kind: 'flag-only' };

type Records = {
  readonly mitigations?: unknown[];
  readonly assumptions?: unknown[];
};

const badgeOfOne = (
  threats: readonly Threat[],
  records?: Records,
): ThreatBadge | undefined =>
  badgesByElement(
    modelWith({
      elements: [
        boxAt('el-one', 0, 0, 'actor', { width: 10, height: 10 }, 'One'),
      ],
      threats,
      ...records,
    }),
  ).get(elementId('el-one'));

const stacked = renderToStaticMarkup(
  <ThreatBadgeGlyph
    marks={specMarks}
    badge={counted(12, 'high', 12)}
    at={{ x: 0, y: 0 }}
    stack="left"
  />,
);

const countOffsets = [
  ...stacked.matchAll(
    new RegExp(
      `class="${canvasClassNames.badgeCount}"(?: y="(-?[\\d.]+)")?`,
      'gu',
    ),
  ),
].map((found) => Number(found[1] ?? '0'));

const markOffset = Number(
  new RegExp(`class="${canvasClassNames.badgeMark}" y="(-?[\\d.]+)"`, 'u').exec(
    stacked,
  )?.[1],
);

const clearanceInsideRing = (
  radius: number,
  fontSize: number,
  offset: number,
  count: string,
): number => {
  const box = textExtent([count], fontSize);
  const corner = Math.hypot(box.width / 2, Math.abs(offset) + box.height / 2);
  return radius - strokeWidths.badgeRing / 2 - corner;
};

describe('severityRank', () => {
  it('ranks the assessed severities worst last, undecided below them all', () => {
    expect(severityRank.undecided).toBe(0);
    expect(severityRank.low).toBeLessThan(severityRank.medium);
    expect(severityRank.medium).toBeLessThan(severityRank.high);
    expect(severityRank.high).toBeLessThan(severityRank.critical);
  });
});

describe('badgesByElement', () => {
  it('colours the badge by the worst severity assessed among the open threats', () => {
    expect(
      badgeOfOne([
        threat(1, 'low', 'open', ['el-one']),
        threat(2, 'critical', 'open', ['el-one']),
        threat(3, 'medium', 'open', ['el-one']),
      ]),
    ).toEqual(counted(3, 'critical', 0));
  });

  it('counts the undecided threats in a second badge beside the assessed', () => {
    expect(
      badgeOfOne([
        threat(1, 'high', 'open', ['el-one']),
        threat(2, 'undecided', 'open', ['el-one']),
        threat(3, 'undecided', 'open', ['el-one']),
      ]),
    ).toEqual(counted(3, 'high', 2));
  });

  it('shows the neutral badge alone where every open threat is undecided', () => {
    expect(
      badgeOfOne([
        threat(1, 'undecided', 'open', ['el-one']),
        threat(2, 'undecided', 'open', ['el-one']),
      ]),
    ).toEqual(counted(2, 'undecided', 0));
  });

  it('counts a threat in any status but open not at all', () => {
    expect(
      badgeOfOne([
        threat(1, 'critical', 'transferred', ['el-one']),
        threat(2, 'high', 'accepted-risk', ['el-one']),
        threat(3, 'medium', 'open', ['el-one']),
      ]),
    ).toEqual(counted(1, 'medium', 0));
  });

  it('gives an element with no open threat no badge at all', () => {
    expect(
      badgeOfOne([threat(1, 'critical', 'accepted-risk', ['el-one'])]),
    ).toBeUndefined();
  });

  it('counts a threat that names one element twice once', () => {
    expect(
      badgeOfOne([threat(1, 'low', 'open', ['el-one', 'el-one'])]),
    ).toEqual(counted(1, 'low', 0));
  });

  it('badges a flow as it badges any other element', () => {
    expect(badges.get(elementId('el-request'))).toEqual(counted(1, 'low', 0));
  });
});

describe('the flag on a badge', () => {
  it('flags the counted badge of an element an open flagged threat names', () => {
    expect(
      badgeOfOne([threat(1, 'high', 'open', ['el-one'])], {
        assumptions: [
          assumptionOf({
            id: 'as-invalidated',
            status: 'invalidated',
            threats: ['threat-1'],
          }),
        ],
      }),
    ).toEqual(counted(1, 'high', 0, true));
  });

  it('flags the count of open threats for a flagged threat in another status', () => {
    expect(
      badgeOfOne([
        threat(1, 'high', 'open', ['el-one']),
        threat(2, 'low', 'mitigated', ['el-one']),
      ]),
    ).toEqual(counted(1, 'high', 0, true));
  });

  it('gives a mitigated threat with no implemented work a flag-only badge', () => {
    const mitigated = [threat(1, 'high', 'mitigated', ['el-one'])];
    expect(
      badgeOfOne(mitigated, {
        mitigations: [
          mitigationOf({
            id: 'mi-proposed',
            status: 'proposed',
            threats: ['threat-1'],
          }),
        ],
      }),
    ).toEqual(flagOnly);
    expect(
      badgeOfOne(mitigated, {
        mitigations: [
          mitigationOf({
            id: 'mi-proposed',
            status: 'proposed',
            threats: ['threat-1'],
          }),
          mitigationOf({
            id: 'mi-implemented',
            status: 'implemented',
            threats: ['threat-1'],
          }),
        ],
      }),
    ).toBeUndefined();
  });

  it.each(['valid', 'unconfirmed'] as const)(
    'raises no flag for a threat resting only on a %s assumption',
    (status) => {
      expect(
        badgeOfOne(
          [
            threat(1, 'high', 'open', ['el-one']),
            threat(2, 'low', 'accepted-risk', ['el-one']),
          ],
          {
            assumptions: [
              assumptionOf({
                id: `as-${status}`,
                status,
                threats: ['threat-1', 'threat-2'],
              }),
            ],
          },
        ),
      ).toEqual(counted(1, 'high', 0));
    },
  );

  it('raises no flag from an invalidated assumption that links no threat on the element', () => {
    expect(
      badgeOfOne([threat(1, 'high', 'open', ['el-one'])], {
        assumptions: [
          assumptionOf({
            id: 'as-invalidated',
            status: 'invalidated',
            threats: [],
            appliesToModel: true,
          }),
        ],
      }),
    ).toEqual(counted(1, 'high', 0));
  });

  it('flags a flow as it flags any other element', () => {
    expect(badges.get(elementId('el-probe'))).toEqual(
      counted(1, 'medium', 0, true),
    );
    expect(badges.get(elementId('el-edge-zone'))).toEqual(flagOnly);
  });
});

describe('badgeExtent', () => {
  it('reaches its own radius along the stack where there is no second badge', () => {
    const extent = badgeExtent(counted(1, 'low', 0));
    expect(extent.depth).toBe(extent.radius);
  });

  it('reaches past the second badge where one is drawn', () => {
    expect(badgeExtent(counted(3, 'low', 1)).depth).toBeGreaterThan(
      badgeExtent(counted(1, 'low', 0)).depth,
    );
  });

  it('reaches past the flag mark stacked after the counts', () => {
    expect(badgeExtent(counted(3, 'low', 1, true)).depth).toBeGreaterThan(
      badgeExtent(counted(3, 'low', 1)).depth,
    );
    expect(badgeExtent(counted(1, 'low', 0, true)).depth).toBeGreaterThan(
      badgeExtent(counted(1, 'low', 0)).depth,
    );
  });

  it('reaches no further than the flag mark for a flag-only badge', () => {
    expect(badgeExtent(flagOnly)).toEqual({
      radius: badgeRadius.flag,
      depth: badgeRadius.flag,
    });
  });

  it('reaches the same every other way, whatever is stacked', () => {
    expect(badgeExtent(counted(3, 'low', 1)).radius).toBe(
      badgeExtent(counted(1, 'low', 0)).radius,
    );
    expect(badgeExtent(counted(3, 'low', 1, true)).radius).toBe(
      badgeExtent(counted(1, 'low', 0)).radius,
    );
  });
});

describe("an element's badge", () => {
  it('runs along the top edge of what a flow can end on, and down beside words along the top', () => {
    expect(badgeStackOf(nodeNamed('el-api'))).toBe('left');
    expect(badgeStackOf(nodeNamed('el-zone'))).toBe('down');
    expect(badgeStackOf({ kind: 'text' })).toBe('down');
  });

  it('leaves the arrowhead of a flow that ends in the middle of any side clear', () => {
    const size = { width: 160, height: 80 };
    const badge = badgeBox(
      badgeAnchor(size),
      counted(3, 'low', 1, true),
      'left',
    );
    const ends = [
      [
        { x: 80, y: 0 },
        { x: 80, y: -50 },
      ],
      [
        { x: 160, y: 40 },
        { x: 210, y: 40 },
      ],
      [
        { x: 80, y: 80 },
        { x: 80, y: 130 },
      ],
      [
        { x: 0, y: 40 },
        { x: -50, y: 40 },
      ],
    ] as const;

    for (const [tip, from] of ends) {
      const arrow = boxOfPoints(arrowheadPoints(tip, from));
      assert.isDefined(arrow);
      expect(boxesOverlap(badge, arrow)).toBe(false);
    }
  });
});

const carrying = (id: string, badge: ThreatBadge) => ({
  ...nodeNamed(id),
  badge,
});

describe('selectedBadgeAnchor', () => {
  const kinds = [
    counted(1, 'low', 0),
    counted(3, 'high', 1, true),
    flagOnly,
  ] as const;

  it.each([false, true])(
    "steps a selected element's or boundary box's badge out along its top-right corner's diagonal, ring and all just past the corner's resize target, coarse %s",
    (coarse) => {
      for (const node of ['el-api', 'el-zone'].flatMap((id) =>
        kinds.map((badge) => carrying(id, badge)),
      )) {
        const view = { zoom: 1, coarse };
        const at = selectedBadgeAnchor(node, view);
        const ring = strokeWidths.badgeRing / 2;
        const drawn = badgeBox(at, node.badge, badgeStackOf(node));
        const clearance =
          Math.max(-drawn.maxY, drawn.minX - node.size.width) -
          ring -
          frameReachAt(1, coarse);

        expect(badgeStepsOut(node)).toBe(true);
        expect(at.x - node.size.width).toBe(-at.y);
        expect(clearance).toBeGreaterThan(0);
        expect(clearance).toBeLessThanOrEqual(strokeWidths.badgeRing);
      }
    },
  );

  it.each([false, true])(
    "keeps the selected badge's centre as far from the corner's resize target on screen when zoomed out as at full zoom, and steps it no further zoomed in, coarse %s",
    (coarse) => {
      const node = carrying('el-api', counted(3, 'high', 1, true));
      const onScreen = (zoom: number): number =>
        (selectedBadgeAnchor(node, { zoom, coarse }).x -
          node.size.width -
          frameReachAt(zoomedOutScale(zoom), coarse)) *
        Math.min(zoom, 1);

      expect(onScreen(0.5)).toBeCloseTo(onScreen(1));
      expect(onScreen(0.1)).toBeCloseTo(onScreen(1));
      expect(selectedBadgeAnchor(node, { zoom: 2, coarse })).toEqual(
        selectedBadgeAnchor(node, { zoom: 1, coarse }),
      );
    },
  );

  it.each([
    [0.25, false],
    [0.5, true],
    [1, false],
    [3, true],
  ])(
    'puts the badge in the same place from the zoomed-out scale as from the zoom %d, coarse %s',
    (zoom, coarse) => {
      const node = carrying('el-api', counted(3, 'high', 1, true));

      expect(selectedBadgeAnchorAt(node, zoomedOutScale(zoom), coarse)).toEqual(
        selectedBadgeAnchor(node, { zoom, coarse }),
      );
    },
  );

  it('steps out for full zoom on a fine pointer when given no view', () => {
    const node = carrying('el-api', flagOnly);

    expect(selectedBadgeAnchor(node)).toEqual(
      selectedBadgeAnchor(node, { zoom: 1, coarse: false }),
    );
    expect(selectedBadgeAnchor(node, { zoom: 1, coarse: true }).x).toBe(
      selectedBadgeAnchor(node).x + resizeFrame.coarse - resizeFrame.fine,
    );
  });

  it("keeps a boundary curve's badge on its corner, which its corner handles leave clear", () => {
    const curve = everyGlyphLayout.nodes.find(
      (node) => node.kind === 'boundary-curve',
    );
    assert.isDefined(curve);
    expect(curve.badge).toBeDefined();

    expect(badgeStepsOut(curve)).toBe(false);
    expect(selectedBadgeAnchor(curve)).toEqual(badgeAnchor(curve.size));
  });

  it('leaves the corner alone on an element without a badge', () => {
    const note = nodeNamed('el-note');

    expect(badgeStepsOut(note)).toBe(false);
    expect(selectedBadgeAnchor(note)).toEqual(badgeAnchor(note.size));
  });
});

describe('the ring a badge cuts itself out with', () => {
  it('leaves a two-digit count inside the disc it cuts, at both badge sizes, the ring and the count being the one cream and a count touching it reading as none', () => {
    const [primary, secondary] = countOffsets;
    expect(countOffsets).toHaveLength(2);
    expect(
      clearanceInsideRing(
        badgeRadius.primary,
        canvasType.badgeCount,
        primary,
        '12',
      ),
    ).toBeGreaterThan(0);
    expect(
      clearanceInsideRing(
        badgeRadius.secondary,
        canvasType.secondaryBadgeCount,
        secondary,
        '12',
      ),
    ).toBeGreaterThan(0);
  });

  it('leaves the widest and tallest severity letter a unit clear of the ring, as the studio letters it', () => {
    const capHeight = 0.73 * canvasType.badgeMark;
    const widest = 0.9 * canvasType.badgeMark;
    const corner = Math.hypot(widest / 2, markOffset + capHeight / 2);
    expect(
      badgeRadius.primary - strokeWidths.badgeRing / 2 - corner,
    ).toBeGreaterThanOrEqual(1);
  });
});

describe('the space between a badge count and its mark', () => {
  it('keeps the mark clear of the em-box the count sits in, so a diacritic on the mark does not reach it', () => {
    const markup = renderToStaticMarkup(
      <ThreatBadgeGlyph
        marks={specMarks}
        badge={counted(1, 'high', 0)}
        at={{ x: 0, y: 0 }}
        stack="left"
      />,
    );
    const countY = Number(
      new RegExp(
        `class="${canvasClassNames.badgeCount}" y="(-?[\\d.]+)"`,
        'u',
      ).exec(markup)?.[1],
    );
    const markY = Number(
      new RegExp(
        `class="${canvasClassNames.badgeMark}" y="(-?[\\d.]+)"`,
        'u',
      ).exec(markup)?.[1],
    );
    const halfHeights = canvasType.badgeCount / 2 + canvasType.badgeMark / 2;
    expect(markY - countY).toBeGreaterThanOrEqual(halfHeights);
  });
});

describe('ThreatBadgeGlyph', () => {
  it('draws the count in the tone of the badge severity', () => {
    const markup = renderToStaticMarkup(
      <ThreatBadgeGlyph
        marks={specMarks}
        badge={counted(4, 'high', 0)}
        at={{ x: 160, y: 0 }}
        stack="left"
      />,
    );
    expect(markup).toContain('transform="translate(160, 0)"');
    expect(markup).toContain(`class="${severityToneClass.high}"`);
    expect(markup).toContain('>4</text>');
    expect(markup).not.toContain(canvasClassNames.badgeSecondary);
  });

  it('marks the severity in text, so the tone is not the only thing saying it', () => {
    const markup = renderToStaticMarkup(
      <ThreatBadgeGlyph
        marks={specMarks}
        badge={counted(4, 'high', 0)}
        at={{ x: 0, y: 0 }}
        stack="left"
      />,
    );
    expect(markup).toContain(canvasClassNames.badgeMark);
    expect(markup).toContain(`>${specMarks.severity.high}</text>`);
  });

  it('carries the undecided count in a second badge', () => {
    const markup = renderToStaticMarkup(
      <ThreatBadgeGlyph
        marks={specMarks}
        badge={counted(5, 'critical', 2)}
        at={{ x: 0, y: 0 }}
        stack="left"
      />,
    );
    expect(markup).toContain(canvasClassNames.badgeSecondary);
    expect(markup).toContain(`class="${severityToneClass.undecided}"`);
    expect(markup).toContain('>2</text>');
  });

  it('marks a flag with a triangle lettered with the flag mark', () => {
    const markup = renderToStaticMarkup(
      <ThreatBadgeGlyph
        marks={specMarks}
        badge={counted(4, 'high', 2, true)}
        at={{ x: 0, y: 0 }}
        stack="left"
      />,
    );
    expect(markup).toContain(`class="${canvasClassNames.badgeFlag}"`);
    expect(markup).toContain(`class="${canvasClassNames.toneFlag}"`);
    expect(markup).toContain(`>${specMarks.flag}</text>`);
    expect(markup).toContain('>4</text>');
  });

  it.each([
    ['left', 'minX', -1],
    ['down', 'maxY', 1],
  ] as const)(
    'draws the flag mark after the counts, stacked %s, inside the box the badge reports',
    (stack, edge, sign) => {
      const badge = counted(4, 'high', 2, true);
      const markup = renderToStaticMarkup(
        <ThreatBadgeGlyph
          marks={specMarks}
          badge={badge}
          at={{ x: 0, y: 0 }}
          stack={stack}
        />,
      );
      const [x, y] = (
        new RegExp(
          `class="${canvasClassNames.badgeFlag}" transform="translate\\((-?[\\d.]+), (-?[\\d.]+)\\)"`,
          'u',
        )
          .exec(markup)
          ?.slice(1) ?? []
      ).map(Number);
      const centre = Math.abs(x + y);

      expect(stack === 'left' ? y : x).toBe(0);
      expect(centre - badgeRadius.flag).toBeGreaterThan(
        badgeExtent(counted(4, 'high', 2)).depth,
      );
      expect((centre + badgeRadius.flag) * sign).toBe(
        badgeBox({ x: 0, y: 0 }, badge, stack)[edge],
      );
    },
  );

  it('draws a flag-only badge as the flag mark with no count or severity', () => {
    const markup = renderToStaticMarkup(
      <ThreatBadgeGlyph
        marks={specMarks}
        badge={flagOnly}
        at={{ x: 0, y: 0 }}
        stack="left"
      />,
    );
    expect(markup).toContain(canvasClassNames.badgeFlag);
    expect(markup).not.toContain(canvasClassNames.badgePrimary);
    expect(markup).not.toContain(canvasClassNames.badgeCount);
  });

  it('leaves the flag mark off an unflagged badge', () => {
    expect(
      renderToStaticMarkup(
        <ThreatBadgeGlyph
          marks={specMarks}
          badge={counted(4, 'high', 2)}
          at={{ x: 0, y: 0 }}
          stack="left"
        />,
      ),
    ).not.toContain(canvasClassNames.badgeFlag);
  });
});
