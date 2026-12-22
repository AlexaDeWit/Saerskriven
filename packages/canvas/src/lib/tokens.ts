/**
 * One colour of a palette, as a six-digit hex triple. One form throughout, so
 * {@link contrastRatio} has one string to read and a stylesheet one to emit.
 */
export type Colour = `#${string}`;

/**
 * The roles a palette assigns a colour to. A palette names roles rather than
 * shades, so the dark table answers the same questions as the light one and a
 * consumer never learns which table it was handed.
 */
export type Palette = {
  /** The studio shell, and the cream a badge lifts itself off the canvas. */
  readonly surfaceApp: Colour;
  /** What a diagram is drawn on, and the backing under a flow's name and badge. */
  readonly surfaceCanvas: Colour;
  /** Panels, overlays, and the fill inside an element's outline. */
  readonly surfacePanel: Colour;
  /** The wash inside an actor. */
  readonly surfaceActor: Colour;
  /** The wash inside a process. */
  readonly surfaceProcess: Colour;
  /** Names, outlines and arrowheads: the pencil the diagram is drawn with. */
  readonly textPrimary: Colour;
  /**
   * Notes, flow names, boundary dashes, an out-of-scope outline, and muted
   * text in the chrome.
   */
  readonly textSecondary: Colour;
  /** Every hairline, the outline that identifies a control among them. */
  readonly border: Colour;
  /**
   * The ruled lines of the graph paper the studio draws a diagram on. It is
   * lighter than the hairline on purpose: nothing is read off the grid, so it
   * sits below the ratio a mark needs rather than at it.
   */
  readonly gridLine: Colour;
  /** The primary action, which is also the focus indicator. */
  readonly actionPrimary: Colour;
  /** The primary action under the pointer. */
  readonly actionHover: Colour;
  /** Text drawn on the primary action. */
  readonly actionText: Colour;
  /**
   * The row under a list's or a menu's cursor, ringed in the primary action:
   * the action's hue, at a lightness where the ring clears 3 and the muted
   * ink 4.5. The solid action is kept for a state that is switched on.
   */
  readonly actionTint: Colour;
  /** The cream a threat badge is outlined and lettered in. */
  readonly badgeGround: Colour;
  /** Severity critical, a rust. */
  readonly toneCritical: Colour;
  /** Severity high, an ochre. */
  readonly toneHigh: Colour;
  /** Severity medium, a slate blue. */
  readonly toneMedium: Colour;
  /** Severity low, the olive of the primary action. */
  readonly toneLow: Colour;
  /** No severity assessed, a warm grey. */
  readonly toneNeutral: Colour;
  /**
   * Accent slot 1, a pink: the outline of an element that holds it, and the
   * line of a flow or a trust boundary. A slot means nothing but itself.
   */
  readonly slot1: Colour;
  /** Accent slot 2, a purple. */
  readonly slot2: Colour;
  /** Accent slot 3, a sand. */
  readonly slot3: Colour;
  /** Accent slot 4, a cyan. */
  readonly slot4: Colour;
  /** The opaque fill inside a strong accent of slot 1, under the element's name. */
  readonly slot1Tint: Colour;
  /** The fill inside a strong accent of slot 2. */
  readonly slot2Tint: Colour;
  /** The fill inside a strong accent of slot 3. */
  readonly slot3Tint: Colour;
  /** The fill inside a strong accent of slot 4. */
  readonly slot4Tint: Colour;
};

/**
 * The light palette: the maintainer's draftsman colours with the lightness
 * moved where a contrast floor demanded it and the hue left alone. The ochre
 * and the warm grey are darker, because cream lettering on them measured 3.2
 * and 4.4 where a badge needs 4.5. The secondary text and the hairline are
 * darker, because they measured 3.2 and 1.4 on the canvas ground where text
 * needs 4.5 and a control's outline 3. The fifth severity, which the starting
 * palette lacks, is the olive of the primary action, and the grid line is a
 * warm taupe measured on a band, 1.3 to 1.6 on the canvas ground, since it is
 * worse for being darker. Accent slots 1, 2 and 4 are the dark table's colours
 * with their channels scaled down in steps of 4% until the outline clears 3 on
 * the canvas ground, on every fill of an element and on its own tint. Slot 3
 * is the maintainer's choice (#828): the dark table's sand with its hue and
 * its HSL saturation kept and its lightness lowered, which clears the same
 * floor. By {@link channelDistance} slot 3 measures 41 from the warm grey and
 * slot 4 measures 29 from the slate blue. A tint is {@link accentTint} of the
 * slot over the panel fill.
 */
export const lightPalette = {
  surfaceApp: '#F0EDE5',
  surfaceCanvas: '#F9F6F0',
  surfacePanel: '#FAF8F2',
  surfaceActor: '#EAE5DA',
  surfaceProcess: '#E7E9E1',
  textPrimary: '#38342E',
  textSecondary: '#6B655C',
  border: '#847C70',
  gridLine: '#E0D8C4',
  actionPrimary: '#4A635D',
  actionHover: '#3C504B',
  actionText: '#F9F6F0',
  actionTint: '#DBE8E4',
  badgeGround: '#FAF8F2',
  toneCritical: '#C14339',
  toneHigh: '#A85E1D',
  toneMedium: '#46788A',
  toneLow: '#4B6B50',
  toneNeutral: '#756E63',
  slot1: '#AA6A89',
  slot2: '#9370CE',
  slot3: '#93814F',
  slot4: '#5C8A8F',
  slot1Tint: '#EDE1E1',
  slot2Tint: '#EAE2EC',
  slot3Tint: '#EAE5D8',
  slot4Tint: '#E1E6E2',
} as const satisfies Palette;

/**
 * The dark palette: the same hues over warm ink grounds, measured against the
 * same floors, its hairline lightened so it clears 3 on the wash a process is
 * filled with. The studio takes it under the system's dark preference, and
 * the headless render stays on the light table. The four accent slots are the
 * maintainer's own choice for this ground (#828), and a tint is the slot mixed
 * 24% into the actor wash. Slot 4 sits 10 degrees of hue from the slate blue
 * of severity medium and 61 from it by {@link channelDistance}.
 */
export const darkPalette = {
  surfaceApp: '#282522',
  surfaceCanvas: '#1F1C19',
  surfacePanel: '#2E2A26',
  surfaceActor: '#38332E',
  surfaceProcess: '#302F2B',
  textPrimary: '#EAE5DB',
  textSecondary: '#A39B8F',
  border: '#8A8175',
  gridLine: '#36312C',
  actionPrimary: '#6B8A82',
  actionHover: '#83A39A',
  actionText: '#1F1C19',
  actionTint: '#283330',
  badgeGround: '#1F1C19',
  toneCritical: '#DE6258',
  toneHigh: '#E89A4F',
  toneMedium: '#5F95A8',
  toneLow: '#6B8A82',
  toneNeutral: '#9A9185',
  slot1: '#D988AF',
  slot2: '#AD84F2',
  slot3: '#CABD99',
  slot4: '#80BFC6',
  slot1Tint: '#5F474D',
  slot2Tint: '#54465D',
  slot3Tint: '#5B5448',
  slot4Tint: '#495552',
} as const satisfies Palette;

/**
 * The role an out-of-scope element's dotted outline is drawn in, and a note's
 * dotted frame, a flow's dotted line and its arrowhead. Being a mark rather
 * than text, it is held to the ratio a mark needs.
 */
export const outOfScopeOutline = 'textSecondary' satisfies keyof Palette;

/**
 * The type the studio's chrome is set in. Every value is a CSS length or a
 * font stack, since the chrome is laid out by a browser.
 */
export const uiType = {
  family:
    "system-ui, -apple-system, 'Segoe UI', roboto, 'Helvetica Neue', arial, sans-serif",
  size: '0.875rem',
  lineHeight: '1.5',
} as const;

/**
 * The type a diagram is drawn in. Every size is in user units, the units the
 * wrap estimates columns in. The stack ends on Arial, which Liberation Sans,
 * the face the CLI typesets a PDF with, is metric-compatible with.
 */
export const canvasType = {
  family: "'Helvetica Neue', Helvetica, Arial, sans-serif",
  widgetLabel: 10,
  note: 12,
  badgeCount: 11,
  secondaryBadgeCount: 9,
  badgeMark: 9,
} as const;

/**
 * Every stroke the drawing lays down, in user units. One weight carries an
 * element's outline, a trust boundary's dashes and a flow's line. A store's
 * two lines are heavier, being its whole glyph. The badge ring is drawn in a
 * ground colour, cutting the mark out of what lies beneath. A strong accent
 * draws an outline, a trust boundary's dashes and a flow's line heavier, the
 * lines with no fill to tint the most.
 */
export const strokeWidths = {
  outline: 2,
  store: 2.5,
  badgeRing: 3,
  strongOutline: 3,
  strongBoundary: 3.5,
  strongFlow: 4,
} as const;

/**
 * The pitch of an out-of-scope outline's dots over its stroke width, so the
 * dots stay apart at every weight a cue or a strong accent draws them at.
 */
export const dotPitchRatio = 2.5;

const cueWidths = {
  selection: 3,
  flowHover: 3,
  flowSelection: 4,
  strongFlowHover: 5,
  strongFlowSelection: 6,
} as const;

/**
 * How far outside a note's box its out-of-scope frame is drawn, in user
 * units. The studio draws its selection frame and focus ring inside the box,
 * so the frame shows beside both.
 */
export const noteFrameOffset = 3;

/**
 * How wide the bar an accent draws down the inside of a note's left edge is,
 * in user units, for a strong key and a light one alike: a strong flow's
 * weight. It is narrower than the padding a note's text starts inside, so the
 * text keeps its place.
 */
export const noteAccentBar = strokeWidths.strongFlow;

/**
 * A square resize handle in the interactive canvas, in pixels at full zoom:
 * `size` is its side inside React Flow's 1px border. `curveGap` is how far a
 * boundary curve's frame of resize controls, its corner handles and side
 * strips, sits outside the box around its points on each axis, on screen at
 * every zoom out, so a control about 30 pixels across centred on a point at
 * a corner leaves the corner's handle uncovered, and so does the badge.
 */
export const resizeHandle = {
  size: 9,
  curveGap: 12,
} as const;

/**
 * How thick the frame of resize targets around a selected element is, in
 * pixels on screen at full zoom and below: `fine` for a fine pointer and
 * `coarse` under `(pointer: coarse)`, WCAG 2.5.8's 24 pixels. A corner's
 * target is a square this size just outside its corner, and a side's is a
 * strip this thick along the side, outside it. The token sheet publishes it
 * as `--saer-resize-frame`, so the controls' CSS and the badge's step out
 * read one number. `overLine` is how far, in the diagram's own units, a
 * side's strip reaches past the outer edge of the drawn line, so a press on
 * the line itself resizes. The token sheet publishes it as
 * `--saer-resize-over-line`.
 */
export const resizeFrame = {
  fine: 12,
  coarse: 24,
  overLine: 2,
} as const;

/** The invisible stroke widths that make thin diagram lines easier to grab. */
export const interactionWidths = {
  boundary: 20,
  flow: 20,
} as const;

/**
 * The triangle that marks where a flow ends, in user units: how far its base
 * sits back from the tip, and how far each wing reaches from the line.
 */
export const arrowhead = {
  length: 18,
  halfWidth: 7,
} as const;

/**
 * How far a threat badge reaches from its own centre, in user units. Half the
 * ring in {@link strokeWidths} falls inside each circle, and each radius
 * leaves room for the count inside that. `flag` is the half-width and
 * half-height of the flag mark's triangle.
 */
export const badgeRadius = {
  primary: 13,
  secondary: 9,
  flag: 11,
} as const;

/**
 * The gap between the ruled lines of the studio's graph paper, in user units,
 * so the grid scales with the viewport. The headless render draws no grid.
 */
export const gridSpacing = 25;

/** Every gap and every pad in the chrome, as four steps of a quarter rem. */
export const spacingScale = {
  1: '0.25rem',
  2: '0.5rem',
  3: '0.75rem',
  4: '1rem',
} as const;

/** Every corner in the chrome. */
export const radius = '4px';

/**
 * The one focus indicator. The width is separate from the ring so a control
 * drawing the ring in another colour, over the primary action say, still
 * draws it at the one width.
 */
export const focusRing = {
  width: '2px',
  offset: '2px',
} as const;

/** Default threat pane coverage with its outer inset, in screen pixels. */
export const panelCover = 472;

const chromeCard = '7.875rem';

const scrollCue = '1.5rem';

const colourProperties = {
  surfaceApp: '--saer-colour-surface',
  surfaceCanvas: '--saer-colour-canvas',
  surfacePanel: '--saer-colour-surface-raised',
  surfaceActor: '--saer-colour-actor',
  surfaceProcess: '--saer-colour-process',
  textPrimary: '--saer-colour-text',
  textSecondary: '--saer-colour-text-muted',
  border: '--saer-colour-border',
  gridLine: '--saer-colour-grid',
  actionPrimary: '--saer-colour-accent',
  actionHover: '--saer-colour-accent-hover',
  actionText: '--saer-colour-accent-text',
  actionTint: '--saer-colour-accent-tint',
  badgeGround: '--saer-colour-badge-ground',
  toneCritical: '--saer-colour-tone-critical',
  toneHigh: '--saer-colour-tone-high',
  toneMedium: '--saer-colour-tone-medium',
  toneLow: '--saer-colour-tone-low',
  toneNeutral: '--saer-colour-tone-neutral',
  slot1: '--saer-colour-slot-1',
  slot2: '--saer-colour-slot-2',
  slot3: '--saer-colour-slot-3',
  slot4: '--saer-colour-slot-4',
  slot1Tint: '--saer-colour-slot-1-tint',
  slot2Tint: '--saer-colour-slot-2-tint',
  slot3Tint: '--saer-colour-slot-3-tint',
  slot4Tint: '--saer-colour-slot-4-tint',
} as const satisfies Record<keyof Palette, string>;

/**
 * How a stylesheet inside a document names one colour role: the custom
 * property carrying it, so the rule draws with whichever table the document
 * root resolved. A role added to {@link Palette} does not compile until it is
 * named a property.
 */
export function paletteProperty(role: keyof Palette): string {
  return `var(${colourProperties[role]})`;
}

const colourBlock = (palette: Palette, indent: string): string => {
  const byRole: Record<string, Colour> = palette;
  return Object.entries(colourProperties)
    .map(([role, property]) => `${indent}${property}: ${byRole[role]};`)
    .join('\n');
};

/**
 * The tokens as the `--saer-*` custom properties the studio's CSS modules read,
 * injected once at the app root: the light table on the root, the dark one
 * under the system's dark preference, and each forced by
 * `data-saer-colour-mode`. `color-scheme` rides along, so scrollbars and native
 * controls follow the same preference. The headless render reads none of it.
 *
 * Each `--saer-cue-*` width sits above the weight its line rests at, so a
 * selection reads without colour. A plain flow rests at the outline weight and
 * is one step heavier under the pointer and two once selected. A flow under a
 * strong accent rests at that selection weight, so its own two cues are one
 * and two steps above it. The heaviest of them is under half the width of an
 * arrowhead, so no flow swells past its own. Each width is a pixel length that
 * a CSS border and an SVG stroke read alike. `--saer-stroke-outline` and
 * `--saer-stroke-strong-outline` are the canvas's two outline weights, and
 * `--saer-dot-pitch-ratio` is {@link dotPitchRatio}, for chrome that draws an
 * element and for a cue that keeps an out-of-scope line's dots apart.
 * `--saer-chrome-block-size` is a placeholder the studio's chrome card
 * overwrites with its measured height, since its tool row can wrap.
 * `--saer-scroll-cue-size` is the strip a listbox lays over an edge its
 * options run on past, and the scroll padding that keeps the keyboard's
 * option clear of it. `--saer-resize-frame` is {@link resizeFrame}'s fine
 * thickness, and its coarse one under `(pointer: coarse)`;
 * `--saer-resize-over-line` is its `overLine`.
 */
export const tokenStylesheet = `:root {
  color-scheme: light dark;

  --saer-font-family: ${uiType.family};
  --saer-font-size: ${uiType.size};
  --saer-line-height: ${uiType.lineHeight};

${colourBlock(lightPalette, '  ')}

  --saer-space-1: ${spacingScale[1]};
  --saer-space-2: ${spacingScale[2]};
  --saer-space-3: ${spacingScale[3]};
  --saer-space-4: ${spacingScale[4]};

  --saer-radius: ${radius};

  --saer-panel-cover: ${String(panelCover)}px;
  --saer-chrome-block-size: ${chromeCard};
  --saer-chrome-reports-block-size: 0px;
  --saer-pane-bar: 0px;
  --saer-pane-block-start: calc(
    var(--saer-space-3) * 2 + var(--saer-chrome-block-size) +
      var(--saer-chrome-reports-block-size)
  );

  --saer-focus-ring-width: ${focusRing.width};
  --saer-focus-ring: var(--saer-focus-ring-width) solid var(--saer-colour-accent);
  --saer-focus-ring-offset: ${focusRing.offset};

  --saer-cue-selection: ${cueWidths.selection}px;
  --saer-cue-flow-hover: ${cueWidths.flowHover}px;
  --saer-cue-flow-selection: ${cueWidths.flowSelection}px;
  --saer-cue-strong-flow-hover: ${cueWidths.strongFlowHover}px;
  --saer-cue-strong-flow-selection: ${cueWidths.strongFlowSelection}px;

  --saer-stroke-outline: ${strokeWidths.outline}px;
  --saer-stroke-strong-outline: ${strokeWidths.strongOutline}px;
  --saer-dot-pitch-ratio: ${dotPitchRatio};

  --saer-resize-handle-size: ${String(resizeHandle.size)}px;
  --saer-resize-frame: ${String(resizeFrame.fine)}px;
  --saer-resize-over-line: ${String(resizeFrame.overLine)}px;
  --saer-scroll-cue-size: ${scrollCue};
}

@media (pointer: coarse) {
  :root {
    --saer-resize-frame: ${String(resizeFrame.coarse)}px;
  }
}

@media (prefers-color-scheme: dark) {
  :root {
${colourBlock(darkPalette, '    ')}
  }
}

:root[data-saer-colour-mode='light'] {
  color-scheme: light;
${colourBlock(lightPalette, '  ')}
}

:root[data-saer-colour-mode='dark'] {
  color-scheme: dark;
${colourBlock(darkPalette, '  ')}
}
`;

const channels = (colour: Colour): readonly number[] =>
  [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));

const linear = (channel: number): number => {
  const scaled = channel / 255;
  return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
};

const relativeLuminance = (colour: Colour): number => {
  const [red, green, blue] = channels(colour).map(linear);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};

/**
 * The contrast ratio of two colours, per WCAG 2.2: the lighter relative
 * luminance plus 0.05 over the darker plus 0.05, so between 1 and 21. WCAG
 * 2.2 AA asks 4.5 of text, and 3 of a mark or of the outline that identifies
 * a control.
 */
export function contrastRatio(one: Colour, other: Colour): number {
  const [first, second] = [relativeLuminance(one), relativeLuminance(other)];
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

const lightTintShare = 0.16;

/**
 * The tint a strong accent fills an element with on a light palette: `slot`
 * mixed 16% into `fill`, channel by channel. The light table's tints are this
 * over its panel fill. A themed drawing's are this over the theme's own
 * element colour, so a name the theme can be read in on that colour can be
 * read on the tint.
 */
export function accentTint(fill: Colour, slot: Colour): Colour {
  const [from, to] = [channels(fill), channels(slot)];
  const mixed = from.map((channel, at) =>
    Math.round(channel * (1 - lightTintShare) + to[at] * lightTintShare)
      .toString(16)
      .toUpperCase()
      .padStart(2, '0'),
  );
  return `#${mixed.join('')}`;
}

/**
 * One colour as a browser writes it back out of a computed style, which is
 * `rgb(r, g, b)` over the same channels. A spec that reads a rendered colour
 * compares against this rather than against the hex a sheet was written in.
 */
export function rgbColour(colour: Colour): string {
  const [red, green, blue] = channels(colour);
  return `rgb(${red}, ${green}, ${blue})`;
}

/**
 * How far apart two colours are over the sRGB channels. A coarse measure,
 * enough to catch two tones that have collapsed onto one shade. What tells
 * one severity from another is the badge's mark rather than this number, so
 * adjacent hues need only stay apart, not stay far apart.
 */
export function channelDistance(one: Colour, other: Colour): number {
  const [from, to] = [channels(one), channels(other)];
  return Math.hypot(from[0] - to[0], from[1] - to[1], from[2] - to[2]);
}
