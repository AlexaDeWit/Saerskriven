import { PlusIcon } from '@radix-ui/react-icons';
import {
  useCallback,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import type { StudioTranslator } from '../messages/catalogues.js';
import { useTranslator } from '../messages/locale.js';
import { assumptionKind, mitigationKind } from './records.js';
import styles from './threat-panel.module.css';

/**
 * A group whose adding is asked for elsewhere: whether its field to add with
 * is open, what closes it, where focus goes once the group has nothing left
 * to hold it, and whether focus is there.
 */
export type Adding = {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly home: () => void;
  readonly atHome: () => boolean;
};

/** What a row of words can add. */
export type Addable =
  | 'threat'
  | 'property'
  | 'mitigation'
  | 'assumption'
  | 'link'
  | 'tag';

/** Which word of a row has its field open, and what takes the row itself. */
export type AddingWords = {
  readonly open: Addable | undefined;
  readonly toggle: (what: Addable) => void;
  readonly takeRow: (row: HTMLElement | null) => void;
  readonly addingOf: (what: Addable) => Adding;
};

/** Holds a row of words, one field open at a time. */
export function useAddingWords(): AddingWords {
  const [open, setOpen] = useState<Addable | undefined>(undefined);
  const row = useRef<HTMLElement | null>(null);
  const takeRow = useCallback((node: HTMLElement | null): void => {
    row.current = node;
  }, []);
  const homeOf = (what: Addable): HTMLElement | null | undefined =>
    row.current?.querySelector<HTMLElement>(`[data-add="${what}"]`) ??
    row.current?.querySelector<HTMLElement>('[data-add]') ??
    row.current;
  return {
    open,
    takeRow,
    toggle: (what) => {
      setOpen(open === what ? undefined : what);
    },
    addingOf: (what) => ({
      open: open === what,
      onClose: () => {
        setOpen(undefined);
      },
      home: () => {
        homeOf(what)?.focus();
      },
      atHome: () => {
        const home = homeOf(what);
        return home !== undefined && home === document.activeElement;
      },
    }),
  };
}

/**
 * The one row of words that adds what its subject can take, each opening the
 * field of its group. `label` says what the row adds to. `children` follow the
 * words, for what the open file's format leaves off them. With no words left,
 * the row itself takes the focus meant for one.
 */
export function AddWords({
  label,
  words,
  adds,
  children,
}: {
  readonly label: string;
  readonly words: AddingWords;
  readonly adds: readonly Addable[];
  readonly children?: ReactNode;
}) {
  const { t } = useTranslator();
  const { open, takeRow, toggle } = words;
  return (
    <fieldset
      aria-label={label}
      className={styles.adds}
      ref={takeRow}
      tabIndex={adds.length === 0 ? -1 : undefined}
    >
      {adds.map((what) => {
        const said = addWords(what, t);
        return (
          <button
            aria-expanded={open === what}
            aria-label={said.name}
            className={styles.addWord}
            data-add={what}
            key={what}
            onClick={() => {
              toggle(what);
            }}
            type="button"
          >
            <PlusIcon aria-hidden="true" />
            {said.word}
          </button>
        );
      })}
      {children}
    </fieldset>
  );
}

function addWords(
  what: Addable,
  t: StudioTranslator['t'],
): { readonly word: string; readonly name: string } {
  switch (what) {
    case 'threat':
      return { word: t('panel.threat-word'), name: t('panel.add-threat') };
    case 'property':
      return { word: t('panel.property-word'), name: t('panel.add-property') };
    case 'link':
      return { word: t('panel.link-word'), name: t('panel.add-link') };
    case 'tag':
      return { word: t('panel.tag-word'), name: t('panel.add-tag') };
    case 'mitigation':
    case 'assumption': {
      const { title, nounMessage } =
        what === 'mitigation' ? mitigationKind : assumptionKind;
      return {
        word: t(title),
        name: t('fields.add-record', { kind: t(nounMessage) }),
      };
    }
    default:
      return what satisfies never;
  }
}

/**
 * What the box of a field opened in place carries: its presses are its own
 * rather than the page's or the pane's, and Escape puts it away.
 */
export const ownKeys = (onClose: () => void) => ({
  'data-own-keys': '',
  onKeyDown: (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
  },
  role: 'presentation',
});
