import type {
  StudioMessageId,
  StudioTranslator,
} from '../messages/catalogues.js';

declare global {
  interface Navigator {
    readonly userAgentData?: { readonly platform?: string };
  }
}

const chordKeys = [
  'a',
  'b',
  'c',
  'd',
  'e',
  'f',
  'g',
  'h',
  'm',
  'n',
  'o',
  'p',
  'q',
  'r',
  's',
  't',
  'v',
  'w',
  'x',
  'y',
  'z',
  ' ',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '=',
  '+',
  '-',
  '0',
  'Backspace',
  'Delete',
  'Escape',
  'F1',
  'F2',
  'F10',
  'Tab',
  'Enter',
  'ArrowUp',
  'ArrowRight',
  'ArrowDown',
  'ArrowLeft',
  'PageUp',
  'PageDown',
  'Home',
  'End',
  '?',
] as const;

type ChordKey = (typeof chordKeys)[number];

const chordModifiers = ['Mod', 'Shift'] as const;

type ChordModifier = (typeof chordModifiers)[number];

/**
 * One key press a command answers to. `Mod` is Command on Apple platforms and
 * Control elsewhere. A `character` chord ignores Shift, which the keyboard
 * layout decides for that character.
 */
export type Chord = {
  readonly modifiers: readonly ChordModifier[];
  readonly key: ChordKey;
  readonly character?: true;
  readonly platform?: Platform;
};

/** A key with no command modifier. */
export const bare = (key: ChordKey): Chord => ({ modifiers: [], key });

/** A character, pressed with or without Shift. */
export const character = (
  key: ChordKey,
  modifiers: readonly ChordModifier[] = [],
): Chord => ({
  character: true,
  modifiers,
  key,
});

/** A key with the platform command modifier. */
export const mod = (key: ChordKey, platform?: Platform): Chord => ({
  modifiers: ['Mod'],
  key,
  ...(platform === undefined ? {} : { platform }),
});

/** A key with the platform command modifier and Shift. */
export const modShift = (key: ChordKey, platform?: Platform): Chord => ({
  modifiers: ['Mod', 'Shift'],
  key,
  ...(platform === undefined ? {} : { platform }),
});

/** A key with Shift. */
export const shift = (key: ChordKey): Chord => ({
  modifiers: ['Shift'],
  key,
});

/** The unmodified Enter chord shared by contextual actions. */
export const enterChord = bare('Enter');

/** The unmodified Escape chord shared by commands and contextual actions. */
export const escapeChord = bare('Escape');

/**
 * The chords macOS, Windows, Chrome, Firefox and Safari keep for their own
 * commands by default, which no command or contextual key may take.
 */
export const reservedChords = {
  macos: [
    modShift('3', 'apple'),
    modShift('4', 'apple'),
    modShift('5', 'apple'),
    modShift('6', 'apple'),
    mod(' ', 'apple'),
    mod('Tab', 'apple'),
    modShift('Tab', 'apple'),
    mod('h', 'apple'),
    mod('m', 'apple'),
    modShift('q', 'apple'),
    modShift('?', 'apple'),
  ],
  windows: [
    mod('Escape', 'other'),
    modShift('Escape', 'other'),
    modShift('0', 'other'),
  ],
  browsers: [
    mod('n'),
    modShift('n'),
    mod('t'),
    modShift('t'),
    mod('w'),
    modShift('w'),
    modShift('p'),
    mod('q'),
    modShift('q', 'other'),
    mod('Tab', 'other'),
    modShift('Tab', 'other'),
    mod('PageUp', 'other'),
    mod('PageDown', 'other'),
  ],
} as const satisfies Record<string, readonly Chord[]>;

/** A message the `commands` section declares. */
export type CommandMessageId = Extract<StudioMessageId, `commands.${string}`>;

type DistanceLabelId =
  | 'commands.key-move-bend'
  | 'commands.key-move-free-end'
  | 'commands.key-move-curve-point'
  | 'commands.key-move-selection'
  | 'commands.key-resize-selection';

type SlotLabelId =
  | 'commands.label-accent-strong'
  | 'commands.label-accent-light';

/**
 * What a shortcut is called: a message of the `commands` section, or one of
 * the few that name a distance or an accent slot, with the distance or the
 * slot.
 */
export type ShortcutLabel =
  | Exclude<CommandMessageId, DistanceLabelId | SlotLabelId>
  | { readonly id: DistanceLabelId; readonly units: number }
  | { readonly id: SlotLabelId; readonly slot: number };

/** A registered or contextual shortcut as the reference lists it. */
export type ShortcutEntry = {
  readonly id: string;
  readonly label: ShortcutLabel;
  readonly shortcuts: readonly Chord[];
  readonly when: CommandMessageId;
};

/** A shortcut's name in the active locale. */
export function shortcutLabelText(
  label: ShortcutLabel,
  t: StudioTranslator['t'],
): string {
  if (typeof label === 'string') {
    return t(label);
  }
  return 'units' in label
    ? t(label.id, { units: label.units })
    : t(label.id, { slot: label.slot });
}

/** A shortcut spelled for a person, whole and one alternative at a time, and for assistive technology. */
export type ShortcutText = {
  readonly alternatives: readonly string[];
  readonly chord: string;
  readonly keyShortcuts: string;
};

/** The platform conventions used for modifier matching and display. */
export const platforms = ['apple', 'other'] as const;

/** Which convention a chord is written and pressed under. */
export type Platform = (typeof platforms)[number];

type PlatformHints = {
  readonly platform?: string;
  readonly userAgent?: string;
};

/** Detects Apple platforms from browser platform or user-agent hints. */
export function platformOf(hints: PlatformHints): Platform {
  const written = `${hints.platform ?? ''} ${hints.userAgent ?? ''}`;
  return /mac|iphone|ipad|ipod/iu.test(written) ? 'apple' : 'other';
}

/** The platform detected once when the page loads. */
export const hostPlatform: Platform = platformOf({
  platform: navigator.userAgentData?.platform ?? navigator.platform,
  userAgent: navigator.userAgent,
});

/** The keyboard event fields used to match a chord. */
export type ChordEvent = {
  readonly key: string;
  readonly code?: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
  getModifierState?: (modifier: 'AltGraph') => boolean;
};

/** Whether `event` is `chord` on `platform`. */
export function firedBy(
  event: ChordEvent,
  chord: Chord,
  platform: Platform,
): boolean {
  const keyMatches =
    event.key.toLowerCase() === chord.key.toLowerCase() ||
    (chord.modifiers.includes('Mod') &&
      chord.modifiers.includes('Shift') &&
      /^[0-9]$/u.test(chord.key) &&
      event.code === `Digit${chord.key}`);
  const command = platform === 'apple' ? event.metaKey : event.ctrlKey;
  const foreign = platform === 'apple' ? event.ctrlKey : event.metaKey;
  const shiftMatches =
    chord.character === true ||
    event.shiftKey === chord.modifiers.includes('Shift');
  return (
    appliesTo(chord, platform) &&
    keyMatches &&
    command === chord.modifiers.includes('Mod') &&
    shiftMatches &&
    !foreign &&
    !event.altKey &&
    event.getModifierState?.('AltGraph') !== true
  );
}

/**
 * Spells a chord in `t`'s language: Apple's modifier symbols before the
 * key name, or modifier and key names joined by `commands.key-combination`.
 * A character key is written as the character it types.
 */
export function spellChord(
  chord: Chord,
  platform: Platform,
  t: StudioTranslator['t'],
): string {
  const key = keyName(chord.key, t);
  const held = heldIn(chord, platform);
  if (platform === 'apple') {
    return `${held.map((modifier) => appleSymbols[modifier]).join('')}${key}`;
  }
  return [...held.map((modifier) => t(modifierNames[modifier])), key].reduce(
    (written, next) =>
      t('commands.key-combination', { held: written, key: next }),
  );
}

const spellAlternatives = (
  shortcuts: readonly Chord[],
  platform: Platform,
  t: StudioTranslator['t'],
): readonly string[] =>
  shortcutsOn(shortcuts, platform).map((chord) =>
    spellChord(chord, platform, t),
  );

/** Spells only the shortcuts available on the given platform. */
export function spellShortcuts(
  shortcuts: readonly Chord[],
  platform: Platform,
  t: StudioTranslator['t'],
): string {
  return spellAlternatives(shortcuts, platform, t).reduce(
    (spelled, chord) =>
      spelled === ''
        ? chord
        : t('commands.either-chord', { first: spelled, second: chord }),
    '',
  );
}

/** The chord a person reads and the `aria-keyshortcuts` value for the same shortcuts. */
export function shortcutText(
  shortcuts: readonly Chord[],
  platform: Platform,
  t: StudioTranslator['t'],
): ShortcutText {
  return {
    alternatives: spellAlternatives(shortcuts, platform, t),
    chord: spellShortcuts(shortcuts, platform, t),
    keyShortcuts: keyShortcutsAttribute(shortcuts, platform),
  };
}

/** The spoken description of shortcut entries and their contexts. */
export function describeShortcutEntries(
  entries: readonly ShortcutEntry[],
  platform: Platform,
  t: StudioTranslator['t'],
): string {
  return entries
    .map((entry) =>
      t('commands.shortcut-summary', {
        label: shortcutLabelText(entry.label, t),
        keys: spellShortcuts(entry.shortcuts, platform, t),
        when: t(entry.when),
      }),
    )
    .join(' ');
}

/**
 * Each entry as its label and keys alone, for a description a screen reader
 * gives again on every item, where the condition a key acts under would drown
 * the item's own name.
 */
export function nameShortcutEntries(
  entries: readonly Pick<ShortcutEntry, 'label' | 'shortcuts'>[],
  platform: Platform,
  t: StudioTranslator['t'],
): string {
  return entries
    .map((entry) =>
      t('commands.shortcut-named', {
        label: shortcutLabelText(entry.label, t),
        keys: spellShortcuts(entry.shortcuts, platform, t),
      }),
    )
    .join(' ');
}

/** Declares available chords using ARIA modifier and key names. */
export function keyShortcutsAttribute(
  shortcuts: readonly Chord[],
  platform: Platform,
): string {
  return shortcutsOn(shortcuts, platform)
    .map((chord) =>
      [
        ...heldIn(chord, platform).map(
          (modifier) => ariaNames[platform][modifier],
        ),
        chord.key === '+' ? 'Plus' : ariaKey(chord.key),
      ].join('+'),
    )
    .join(' ');
}

/** The chords available on one platform, in display order. */
export function shortcutsOn(
  shortcuts: readonly Chord[],
  platform: Platform,
): readonly Chord[] {
  return shortcuts.filter((chord) => appliesTo(chord, platform));
}

function appliesTo(chord: Chord, platform: Platform): boolean {
  return chord.platform === undefined || chord.platform === platform;
}

const appleSymbols: Record<ChordModifier, string> = {
  Shift: '⇧',
  Mod: '⌘',
};

type KeyNameId = Extract<CommandMessageId, `commands.key-name-${string}`>;

const modifierNames: Record<ChordModifier, KeyNameId> = {
  Mod: 'commands.key-name-control',
  Shift: 'commands.key-name-shift',
};

type Named<Key extends ChordKey> = Key extends ' '
  ? Key
  : Key extends `F${number}`
    ? never
    : Key extends `${string}${infer Rest}`
      ? Rest extends ''
        ? never
        : Key
      : never;

type NamedKey = Named<ChordKey>;

const keyNames: Record<NamedKey, KeyNameId> = {
  ' ': 'commands.key-name-space',
  Backspace: 'commands.key-name-backspace',
  Delete: 'commands.key-name-delete',
  Escape: 'commands.key-name-escape',
  Tab: 'commands.key-name-tab',
  Enter: 'commands.key-name-enter',
  ArrowUp: 'commands.key-name-arrow-up',
  ArrowRight: 'commands.key-name-arrow-right',
  ArrowDown: 'commands.key-name-arrow-down',
  ArrowLeft: 'commands.key-name-arrow-left',
  PageUp: 'commands.key-name-page-up',
  PageDown: 'commands.key-name-page-down',
  Home: 'commands.key-name-home',
  End: 'commands.key-name-end',
};

const ariaNames: Record<Platform, Record<ChordModifier, string>> = {
  apple: { Shift: 'Shift', Mod: 'Meta' },
  other: { Mod: 'Control', Shift: 'Shift' },
};

const modifierOrder: Record<Platform, readonly ChordModifier[]> = {
  apple: ['Shift', 'Mod'],
  other: ['Mod', 'Shift'],
};

function heldIn(chord: Chord, platform: Platform): readonly ChordModifier[] {
  return modifierOrder[platform].filter((modifier) =>
    chord.modifiers.includes(modifier),
  );
}

function isNamed(key: ChordKey): key is NamedKey {
  return Object.hasOwn(keyNames, key);
}

function keyName(key: ChordKey, t: StudioTranslator['t']): string {
  return isNamed(key) ? t(keyNames[key]) : key.toUpperCase();
}

function ariaKey(key: ChordKey): string {
  if (key === ' ') {
    return 'Space';
  }
  return key.length === 1 ? key.toUpperCase() : key;
}
