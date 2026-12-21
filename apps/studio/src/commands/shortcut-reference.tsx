import { Tabs } from 'radix-ui';
import { elementsById } from '@saerskriven/model';
import { resizeKeys } from '@saerskriven/canvas';
import { Cross1Icon } from '@radix-ui/react-icons';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { useTranslator } from '../messages/locale.js';
import type { StudioTranslator } from '../messages/catalogues.js';
import { elementLabel } from '../panel/threats.js';
import { elementById } from '../store/selectors.js';
import type { State } from '../store/state.js';
import { modelStore, useModelStore } from '../store/store.js';
import { FilterField } from '../ui/filter-field.js';
import { filteredList } from '../ui/filtered-list.js';
import { inGivenOrder } from '../ui/fuzzy-search.js';
import {
  contextualShortcuts,
  pressesContextualShortcut,
} from './contextual-shortcuts.js';
import { commands } from './registry.js';
import {
  neededFor,
  situationNames,
  situationOf,
  situations,
  type Situation,
} from './situations.js';
import type { ReferenceCommands } from './surface.js';
import {
  hostPlatform,
  shortcutLabelText,
  shortcutsOn,
  spellChord,
  type Chord,
  type Platform,
  type ShortcutEntry,
} from './shortcuts.js';
import styles from './shortcut-reference.module.css';

type Listed = Omit<ShortcutEntry, 'when'> & {
  readonly when?: ShortcutEntry['when'];
  readonly situation: Situation;
  readonly contextual: boolean;
};

const listed: readonly Listed[] = [
  ...commands.map((entry) => ({ ...entry, contextual: false })),
  ...contextualShortcuts.map((entry) => ({ ...entry, contextual: true })),
].filter((entry) => entry.shortcuts.length > 0);

const explained: ReadonlySet<Situation> = new Set([
  'drawing',
  'typing',
  'lists',
]);

type ShortcutReferenceControl = {
  readonly close: () => void;
  readonly commands: ReferenceCommands;
  readonly menuTrigger: RefObject<HTMLButtonElement | null>;
  readonly open: boolean;
};

/** Controls the panel and returns focus to the control that opened it. */
export function useShortcutReference(): ShortcutReferenceControl {
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const menuTrigger = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => {
    setOpen(false);
    queueMicrotask(() => {
      if (opener.current?.isConnected === true) {
        opener.current.focus();
      } else {
        menuTrigger.current?.focus();
      }
    });
  }, []);

  const toggle = useCallback(() => {
    if (open) {
      close();
      return;
    }
    const active = document.activeElement;
    opener.current =
      active instanceof HTMLElement && active !== document.body
        ? active.closest('[role="menu"]') === null
          ? active
          : menuTrigger.current
        : menuTrigger.current;
    setOpen(true);
  }, [close, open]);

  const referenceCommands = useMemo<ReferenceCommands>(
    () => ({ toggle }),
    [toggle],
  );
  return { close, commands: referenceCommands, menuTrigger, open };
}

/**
 * The non-modal reference for every command that has a shortcut and every
 * contextual one. It opens on the situation the selection puts a person in,
 * the others beside it, and its filter searches them all.
 */
export function ShortcutReference({
  onClose,
  platform = hostPlatform,
}: {
  readonly onClose: () => void;
  readonly platform?: Platform;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const headingId = useId();
  const [situation, setSituation] = useState<Situation>(() =>
    situationOf(modelStore.getState()),
  );
  const [query, setQuery] = useState('');
  const { t } = useTranslator();
  const selected = useModelStore((state) => selectedName(state, t));
  const searching = query.trim() !== '';
  const found = inGivenOrder(listed, query, (entry) => ({
    name: shortcutLabelText(entry.label, t),
    detail: referenceKeys(entry.shortcuts, platform, t).join(' '),
  }));

  useEffect(() => {
    heading.current?.focus();
  }, []);

  const closeOnEscape = (event: KeyboardEvent<HTMLElement>): void => {
    if (
      !pressesContextualShortcut('close-shortcut-reference', event, platform)
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    onClose();
  };
  const nameOf = (value: Situation): string =>
    value === 'element' && selected !== undefined
      ? selected
      : t(situationNames[value]);

  return (
    <section
      {...filteredList.root}
      aria-labelledby={headingId}
      className={styles.panel}
      data-testid="shortcut-reference"
      onKeyDownCapture={closeOnEscape}
    >
      <header className={styles.header}>
        <h2
          className={styles.heading}
          id={headingId}
          ref={heading}
          tabIndex={-1}
        >
          {t('commands.label-shortcut-reference')}
        </h2>
        <div className={styles.find}>
          <FilterField
            matches={found.length}
            onChange={setQuery}
            query={query}
          />
        </div>
        <button
          aria-label={t('commands.reference-close')}
          className={styles.close}
          onClick={onClose}
          type="button"
        >
          <Cross1Icon aria-hidden="true" />
        </button>
      </header>
      {searching ? (
        <Found entries={found} nameOf={nameOf} platform={platform} />
      ) : (
        <Tabs.Root
          className={styles.situations}
          onValueChange={(value) => {
            const chosen = situations.find((entry) => entry === value);
            if (chosen !== undefined) {
              setSituation(chosen);
            }
          }}
          orientation="vertical"
          value={situation}
        >
          <Tabs.List
            aria-label={t('commands.reference-situations')}
            className={styles.rail}
          >
            {situations.map((value) => (
              <Tabs.Trigger
                className={styles.situation}
                key={value}
                value={value}
              >
                {nameOf(value)}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
          <Tabs.Content
            className={styles.shown}
            key={situation}
            value={situation}
          >
            <Entries
              entries={listed.filter((entry) => entry.situation === situation)}
              platform={platform}
            />
          </Tabs.Content>
        </Tabs.Root>
      )}
    </section>
  );
}

function Found({
  entries,
  nameOf,
  platform,
}: {
  readonly entries: readonly Listed[];
  readonly nameOf: (situation: Situation) => string;
  readonly platform: Platform;
}) {
  const { t } = useTranslator();
  const state = useModelStore((value) => value);

  return (
    <div className={styles.shown}>
      {situations.map((situation) => {
        const here = entries.filter((entry) => entry.situation === situation);
        const needed = neededFor(situation, state);
        return here.length === 0 ? null : (
          <section
            aria-label={nameOf(situation)}
            className={styles.found}
            key={situation}
          >
            <h3 className={styles.foundHeading}>
              {needed === undefined ? nameOf(situation) : t(needed)}
            </h3>
            <Entries entries={here} platform={platform} />
          </section>
        );
      })}
    </div>
  );
}

function Entries({
  entries,
  platform,
}: {
  readonly entries: readonly Listed[];
  readonly platform: Platform;
}) {
  const { t } = useTranslator();

  return (
    <ul className={styles.entries}>
      {entries.map((entry) => (
        <li
          className={styles.entry}
          data-command-id={entry.contextual ? undefined : entry.id}
          data-contextual-id={entry.contextual ? entry.id : undefined}
          key={`${entry.contextual ? 'contextual' : 'command'}-${entry.id}`}
        >
          <span className={styles.label}>
            {shortcutLabelText(entry.label, t)}
          </span>
          <div className={styles.keys}>
            {referenceKeys(entry.shortcuts, platform, t).map((keys) => (
              <kbd className={styles.key} key={keys}>
                {keys}
              </kbd>
            ))}
          </div>
          {entry.when !== undefined && explained.has(entry.situation) && (
            <span className={styles.when}>{t(entry.when)}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

function selectedName(
  state: State,
  t: StudioTranslator['t'],
): string | undefined {
  const [only] = state.selection;
  const element =
    only !== undefined && situationOf(state) === 'element'
      ? elementById(state, only)
      : undefined;
  return element === undefined
    ? undefined
    : elementLabel(element, elementsById(state.present.elements), t);
}

function referenceKeys(
  shortcuts: readonly Chord[],
  platform: Platform,
  t: StudioTranslator['t'],
): readonly string[] {
  const chords = shortcutsOn(shortcuts, platform);
  const allArrows =
    chords.length === resizeKeys.length &&
    resizeKeys.every((key) => chords.some((chord) => chord.key === key));
  if (allArrows && chords.every((chord) => chord.modifiers.length === 0)) {
    return [t('commands.arrow-keys')];
  }
  if (
    allArrows &&
    chords.every(
      (chord) => chord.modifiers.length === 1 && chord.modifiers[0] === 'Shift',
    )
  ) {
    return [t('commands.shift-arrow')];
  }
  return chords.map((chord) => spellChord(chord, platform, t));
}
