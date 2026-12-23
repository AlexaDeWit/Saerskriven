import {
  accentParts,
  severitySchema,
  type Accent,
  type AccentSlot,
  type Severity,
} from '@saerskriven/model';
import {
  badgeTextColour,
  defaultRenderTheme,
  flagTextColour,
  type RenderTheme,
} from './render-theme.js';
import {
  accentTint,
  canvasType,
  dotPitchRatio,
  lightPalette,
  outOfScopeOutline,
  paletteProperty,
  strokeWidths,
  type Colour,
  type Palette,
} from './tokens.js';

type DiagramClassName = `saer-diagram-${string}`;

/** The diagram prefix separates canvas classes from rendered register classes. */
export const canvasClassNames = {
  element: 'saer-diagram-element',
  outOfScope: 'saer-diagram-out-of-scope',
  shape: 'saer-diagram-shape',
  actor: 'saer-diagram-actor',
  process: 'saer-diagram-process',
  store: 'saer-diagram-store',
  note: 'saer-diagram-note',
  noteFrame: 'saer-diagram-note-frame',
  boundaryBox: 'saer-diagram-boundary-box',
  boundaryCurve: 'saer-diagram-boundary-curve',
  label: 'saer-diagram-label',
  flow: 'saer-diagram-flow',
  flowArrow: 'saer-diagram-flow-arrow',
  flowLabel: 'saer-diagram-flow-label',
  flowBacking: 'saer-diagram-flow-backing',
  badge: 'saer-diagram-badge',
  badgePrimary: 'saer-diagram-badge-primary',
  badgeSecondary: 'saer-diagram-badge-secondary',
  badgeCount: 'saer-diagram-badge-count',
  badgeMark: 'saer-diagram-badge-mark',
  badgeFlag: 'saer-diagram-badge-flag',
  toneCritical: 'saer-diagram-tone-critical',
  toneHigh: 'saer-diagram-tone-high',
  toneMedium: 'saer-diagram-tone-medium',
  toneLow: 'saer-diagram-tone-low',
  toneNeutral: 'saer-diagram-tone-neutral',
  toneFlag: 'saer-diagram-tone-flag',
} as const satisfies Record<string, DiagramClassName>;

/**
 * The class of the frame a flow end drawn away from its element hangs, which
 * the headless sheet styles only where a drawing holds one.
 */
export const awayClassNames = {
  frame: 'saer-diagram-away-frame',
} as const satisfies Record<string, DiagramClassName>;

/** Names for interactive layers that the mounting canvas styles. */
export const canvasInteractionClassNames = {
  badgeLayer: 'saer-diagram-badge-layer',
  boundaryHitTarget: 'saer-diagram-boundary-hit-target',
  flowBlockLayer: 'saer-diagram-flow-block-layer',
  flowBlockSurface: 'saer-diagram-flow-block-surface',
  flowFocusRing: 'saer-diagram-flow-focus-ring',
  flowFocusInk: 'saer-diagram-flow-focus-ink',
} as const satisfies Record<string, DiagramClassName>;

export type WrappedTextStyle = 'label' | 'note' | 'flowLabel';

/**
 * A run of text's class, its font size, and the end of each line its `x`
 * stands at: the line's `middle`, or its `start`, which is its left end.
 */
export type TextStyleRule = {
  readonly className: string;
  readonly fontSize: number;
  readonly textAnchor: 'start' | 'middle';
};

/**
 * The stylesheet and text layout read one rule per run, so the size a wrap
 * estimates with and the end a box is measured from are the ones drawn.
 */
export const wrappedTextStyles = {
  label: {
    className: canvasClassNames.label,
    fontSize: canvasType.widgetLabel,
    textAnchor: 'middle',
  },
  note: {
    className: canvasClassNames.note,
    fontSize: canvasType.note,
    textAnchor: 'start',
  },
  flowLabel: {
    className: canvasClassNames.flowLabel,
    fontSize: canvasType.widgetLabel,
    textAnchor: 'middle',
  },
} as const satisfies Record<WrappedTextStyle, TextStyleRule>;

export const severityToneClass = {
  low: canvasClassNames.toneLow,
  medium: canvasClassNames.toneMedium,
  high: canvasClassNames.toneHigh,
  critical: canvasClassNames.toneCritical,
  undecided: canvasClassNames.toneNeutral,
} as const satisfies Record<Severity, string>;

/** Shared stroke width for drawing and bounding a trust boundary. */
export const boundaryStrokeWidth = strokeWidths.outline;

/**
 * The classes an accent adds to a drawing, which the sheet styles only where
 * a drawing holds one: a slot and `strong` on an element's group, `tinted` on
 * the fill a strong accent tints, the band a strong accent draws a store and
 * the ground it draws a note, and the bar any accent draws a note.
 */
export const accentClassNames = {
  slot1: 'saer-diagram-accent-1',
  slot2: 'saer-diagram-accent-2',
  slot3: 'saer-diagram-accent-3',
  slot4: 'saer-diagram-accent-4',
  strong: 'saer-diagram-accent-strong',
  tinted: 'saer-diagram-tinted',
  storeBand: 'saer-diagram-store-band',
  noteGround: 'saer-diagram-note-ground',
  noteBar: 'saer-diagram-note-bar',
} as const satisfies Record<string, DiagramClassName>;

const accentSlots = {
  1: { className: accentClassNames.slot1, line: 'slot1', tint: 'slot1Tint' },
  2: { className: accentClassNames.slot2, line: 'slot2', tint: 'slot2Tint' },
  3: { className: accentClassNames.slot3, line: 'slot3', tint: 'slot3Tint' },
  4: { className: accentClassNames.slot4, line: 'slot4', tint: 'slot4Tint' },
} as const satisfies Record<
  AccentSlot,
  {
    readonly className: DiagramClassName;
    readonly line: keyof Palette;
    readonly tint: keyof Palette;
  }
>;

/**
 * The classes an element's group carries for its accent: its slot, and
 * `strong` where the key is a strong one. No accent gives none.
 */
export function accentGroupClasses(accent: Accent | undefined): string[] {
  if (accent === undefined) {
    return [];
  }
  const { slot, strong } = accentParts[accent];
  return strong
    ? [accentSlots[slot].className, accentClassNames.strong]
    : [accentSlots[slot].className];
}

const sheetFrom = (
  colour: (role: keyof Palette) => string,
  family: string = canvasType.family,
): string => `.${canvasClassNames.element} {
  font-family: ${family};
}
.${canvasClassNames.shape} {
  fill: ${colour('surfacePanel')};
  stroke: ${colour('textPrimary')};
  stroke-width: ${strokeWidths.outline};
}
.${canvasClassNames.actor} {
  fill: ${colour('surfaceActor')};
}
.${canvasClassNames.process} {
  fill: ${colour('surfaceProcess')};
}
.${canvasClassNames.store} {
  fill: none;
  stroke-width: ${strokeWidths.store};
}
.${canvasClassNames.boundaryBox},
.${canvasClassNames.boundaryCurve} {
  fill: none;
  stroke: ${colour('textSecondary')};
  stroke-width: ${boundaryStrokeWidth};
  stroke-dasharray: 8 6;
}
.${canvasClassNames.noteFrame} {
  fill: none;
}
.${wrappedTextStyles.label.className} {
  fill: ${colour('textPrimary')};
  font-size: ${wrappedTextStyles.label.fontSize}px;
  font-weight: 500;
  text-anchor: ${wrappedTextStyles.label.textAnchor};
  dominant-baseline: central;
}
.${wrappedTextStyles.note.className} {
  fill: ${colour('textSecondary')};
  font-size: ${wrappedTextStyles.note.fontSize}px;
  text-anchor: ${wrappedTextStyles.note.textAnchor};
  dominant-baseline: central;
}
.${canvasClassNames.flow} {
  fill: none;
}
.${canvasClassNames.flowArrow} {
  fill: ${colour('textPrimary')};
  stroke: none;
}
.${wrappedTextStyles.flowLabel.className} {
  fill: ${colour('textSecondary')};
  font-size: ${wrappedTextStyles.flowLabel.fontSize}px;
  text-anchor: ${wrappedTextStyles.flowLabel.textAnchor};
  dominant-baseline: central;
}
.${canvasClassNames.flowBacking} {
  fill: ${colour('surfaceCanvas')};
  stroke: none;
}
.${canvasClassNames.outOfScope} .${canvasClassNames.shape} {
  stroke: ${colour(outOfScopeOutline)};
  stroke-dasharray: ${dotted(strokeWidths.outline)};
  stroke-linecap: round;
}
.${canvasClassNames.outOfScope} .${canvasClassNames.flowArrow} {
  fill: ${colour(outOfScopeOutline)};
}
.${canvasClassNames.badge} {
  stroke: ${colour('badgeGround')};
  stroke-width: ${strokeWidths.badgeRing};
}
.${canvasClassNames.badgeCount} {
  fill: ${colour('badgeGround')};
  stroke: none;
  font-weight: 600;
  text-anchor: middle;
  dominant-baseline: central;
}
.${canvasClassNames.badgePrimary} .${canvasClassNames.badgeCount} {
  font-size: ${canvasType.badgeCount}px;
}
.${canvasClassNames.badgeSecondary} .${canvasClassNames.badgeCount} {
  font-size: ${canvasType.secondaryBadgeCount}px;
}
.${canvasClassNames.badgeMark} {
  fill: ${colour('badgeGround')};
  stroke: none;
  font-size: ${canvasType.badgeMark}px;
  font-weight: 700;
  text-anchor: middle;
  dominant-baseline: central;
}
.${canvasClassNames.badgeFlag} {
  stroke-linejoin: round;
}
.${canvasClassNames.toneCritical} {
  fill: ${colour('toneCritical')};
}
.${canvasClassNames.toneHigh} {
  fill: ${colour('toneHigh')};
}
.${canvasClassNames.toneMedium} {
  fill: ${colour('toneMedium')};
}
.${canvasClassNames.toneLow} {
  fill: ${colour('toneLow')};
}
.${canvasClassNames.toneNeutral} {
  fill: ${colour('toneNeutral')};
}
.${canvasClassNames.toneFlag} {
  fill: ${colour('textPrimary')};
}
`;

const awaySheetFrom = (
  colour: (role: keyof Palette) => string,
): string => `.${awayClassNames.frame} {
  fill: ${colour('surfaceCanvas')};
  stroke: ${colour('textSecondary')};
  stroke-width: ${strokeWidths.outline};
  stroke-dasharray: 4 3;
}
`;

const strong = `.${accentClassNames.strong}`;

const strongOutOfScope = `.${canvasClassNames.outOfScope}${strong}`;

const outOfScopeNoteFrame = `.${canvasClassNames.outOfScope} .${canvasClassNames.shape}.${canvasClassNames.noteFrame}`;

const slotRules = (
  colour: (role: keyof Palette) => string,
  rule: (className: string, line: string, tint: string) => string,
): string =>
  Object.values(accentSlots)
    .map(({ className, line, tint }) =>
      rule(className, colour(line), colour(tint)),
    )
    .join('\n');

const accentSheetFrom = (
  colour: (role: keyof Palette) => string,
): string => `${slotRules(
  colour,
  (className, line, tint) => `.${className} .${canvasClassNames.shape} {
  stroke: ${line};
}
.${className} .${canvasClassNames.flowArrow},
.${className} .${accentClassNames.noteBar} {
  fill: ${line};
}
.${className} .${accentClassNames.tinted} {
  fill: ${tint};
}`,
)}
.${accentClassNames.storeBand},
.${accentClassNames.noteGround} {
  stroke: none;
}
${strong} .${canvasClassNames.note} {
  fill: ${colour('textPrimary')};
}
${strong} .${canvasClassNames.shape} {
  stroke-width: ${strokeWidths.strongOutline};
}
${strong} .${canvasClassNames.boundaryBox},
${strong} .${canvasClassNames.boundaryCurve} {
  stroke-width: ${strokeWidths.strongBoundary};
}
${strong} .${canvasClassNames.flow} {
  stroke-width: ${strokeWidths.strongFlow};
}
${strongOutOfScope} .${canvasClassNames.shape} {
  stroke-dasharray: ${dotted(strokeWidths.strongOutline)};
}
${strongOutOfScope} .${canvasClassNames.boundaryBox},
${strongOutOfScope} .${canvasClassNames.boundaryCurve} {
  stroke-dasharray: ${dotted(strokeWidths.strongBoundary)};
}
${strongOutOfScope} .${canvasClassNames.flow} {
  stroke-dasharray: ${dotted(strokeWidths.strongFlow)};
}
${outOfScopeNoteFrame} {
  stroke: ${colour(outOfScopeOutline)};
  stroke-width: ${strokeWidths.outline};
  stroke-dasharray: ${dotted(strokeWidths.outline)};
}
`;

/**
 * The canvas stylesheet with colours read from the studio root properties.
 * Under forced colours an accent draws no slot colour and no tint, and a
 * strong one keeps its weight. A note's bar is drawn in the text colour.
 */
export const themedCanvasStylesheet = `${sheetFrom(paletteProperty)}${accentSheetFrom(paletteProperty)}${awaySheetFrom(paletteProperty)}
@media (forced-colors: active) {
  .${canvasClassNames.shape} {
    fill: Canvas;
    stroke: CanvasText;
  }
  .${canvasClassNames.store},
  .${canvasClassNames.boundaryBox},
  .${canvasClassNames.boundaryCurve},
  .${canvasClassNames.noteFrame},
  .${canvasClassNames.flow} {
    fill: none;
  }
  .${canvasClassNames.label},
  .${canvasClassNames.note},
  ${strong} .${canvasClassNames.note},
  .${canvasClassNames.flowLabel},
  .${canvasClassNames.flowArrow},
  .${canvasClassNames.outOfScope} .${canvasClassNames.flowArrow} {
    fill: CanvasText;
  }
  .${canvasClassNames.flowBacking} {
    fill: Canvas;
  }
  .${awayClassNames.frame} {
    fill: Canvas;
    stroke: CanvasText;
  }
  .${canvasClassNames.outOfScope} .${canvasClassNames.shape},
  ${outOfScopeNoteFrame} {
    stroke: CanvasText;
  }
${slotRules(
  paletteProperty,
  (className) => `  .${className} .${canvasClassNames.shape} {
    stroke: CanvasText;
  }
  .${className} .${canvasClassNames.flowArrow},
  .${className} .${accentClassNames.noteBar} {
    fill: CanvasText;
  }
  .${className} .${accentClassNames.tinted} {
    fill: Canvas;
  }
  .${className} .${accentClassNames.storeBand},
  .${className} .${accentClassNames.noteGround} {
    fill: none;
  }`,
)}
  .${canvasClassNames.badge} {
    stroke: CanvasText;
    stroke-width: 1.5;
  }
  .${canvasClassNames.badge} .${canvasClassNames.toneCritical},
  .${canvasClassNames.badge} .${canvasClassNames.toneHigh},
  .${canvasClassNames.badge} .${canvasClassNames.toneMedium},
  .${canvasClassNames.badge} .${canvasClassNames.toneLow},
  .${canvasClassNames.badge} .${canvasClassNames.toneNeutral},
  .${canvasClassNames.badge} .${canvasClassNames.toneFlag} {
    fill: Canvas;
  }
  .${canvasClassNames.badgeCount},
  .${canvasClassNames.badgeMark} {
    fill: CanvasText;
  }
}
`;

/** What a drawing holds that the headless sheet styles only where it is drawn. */
export type DrawingHolds = {
  readonly accent?: boolean;
  readonly awayEnd?: boolean;
};

/**
 * Resolves headless drawing colours, font family, and badge appearance. The
 * accent rules are written only where `holds` says the drawing holds an accent,
 * and the frame of a flow end drawn away from its element only where it holds
 * one, so a drawing holding neither gets the sheet it got before either
 * existed. They draw the light palette's slot colours, which the theme has no
 * key for, and each tint is its slot mixed into the theme's element colour, so
 * a theme of light text on dark elements keeps a name readable on a tint. A
 * badge's lettering is reached through adjacent siblings, since resvg, which
 * draws the PNG and the drawings in the PDF, skips a rule written with `~`.
 */
export function renderCanvasStylesheet(
  theme: RenderTheme = defaultRenderTheme,
  holds: DrawingHolds = {},
): string {
  const palette: Palette = {
    ...lightPalette,
    ...Object.fromEntries(
      Object.values(accentSlots).map(({ line, tint }) => [
        tint,
        accentTint(theme.colours.element, lightPalette[line]),
      ]),
    ),
    surfaceCanvas: theme.colours.background,
    surfacePanel: theme.colours.element,
    surfaceActor: theme.colours.actor,
    surfaceProcess: theme.colours.process,
    textPrimary: theme.colours.text,
    textSecondary: theme.colours.muted,
    badgeGround: badgeTextColour(theme, theme.colours.text),
    toneCritical: theme.severity.critical,
    toneHigh: theme.severity.high,
    toneMedium: theme.severity.medium,
    toneLow: theme.severity.low,
    toneNeutral: theme.severity.undecided,
  };
  const tones: readonly (readonly [string, Colour])[] = [
    ...severitySchema.options.map(
      (severity) =>
        [severityToneClass[severity], theme.severity[severity]] as const,
    ),
    [canvasClassNames.toneFlag, theme.colours.text],
  ];
  const outlined = theme.badges.style === 'outline';
  const lettering = (className: string, tone: Colour): Colour =>
    className === canvasClassNames.toneFlag
      ? flagTextColour(theme)
      : badgeTextColour(theme, tone);
  const badges = tones.map(
    ([className, tone]) =>
      `.${className} { fill: ${outlined ? theme.colours.background : tone}; stroke: ${tone}; stroke-width: ${String(theme.badges.borderWidth)}; }
${letteredBy(className)} { fill: ${lettering(className, tone)}; }`,
  );
  return [
    sheetFrom((role) => palette[role], JSON.stringify(theme.fonts.body)),
    ...(holds.accent === true
      ? [accentSheetFrom((role) => palette[role])]
      : []),
    ...(holds.awayEnd === true ? [awaySheetFrom((role) => palette[role])] : []),
    ...badges,
  ].join('\n');
}

function letteredBy(className: string): string {
  const { badgeCount, badgeMark } = canvasClassNames;
  return [
    `.${className} + .${badgeCount}`,
    `.${className} + .${badgeCount} + .${badgeMark}`,
    `.${className} + .${badgeMark}`,
  ].join(', ');
}

function dotted(strokeWidth: number): string {
  return `0 ${String(strokeWidth * dotPitchRatio)}`;
}
