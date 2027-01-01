import type { Link, Model } from '@saerskriven/model';
import { PlusIcon } from '@radix-ui/react-icons';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import type { StudioTranslator } from '../messages/catalogues.js';
import { useTranslator } from '../messages/locale.js';
import { assumptionKind, mitigationKind, type RecordNoun } from './records.js';
import styles from './threat-panel.module.css';

/** What an open field to add with holds and has not added: its text, and the address beside it for a link. */
export type Unadded = { readonly text: string; readonly address?: string };

/**
 * A group whose adding is asked for elsewhere: whether its field to add with
 * is open, what closes it, where focus goes once the group has nothing left
 * to hold it, and whether focus is there. `unadded` is what the field opens
 * with where it was left holding text, and `onUnadded` hears what it holds.
 */
export type Adding = {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly home: () => void;
  readonly atHome: () => boolean;
  readonly unadded: Unadded | undefined;
  readonly onUnadded: (unadded: Unadded) => void;
};

/** What a row of words can add. */
export type Addable =
  | 'owner'
  | 'contributors'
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

/** A link being written in place: one its group holds, which `at` and `link` find again, or a new one. */
export type LinkEdit = { readonly at: number; readonly link: Link } | 'new';

/**
 * Where a group of links sits: the key of the row of words it is beside, the
 * record it is on, if any, whose id is its own among its kind, and the links `model` holds there, or nothing once
 * the group has gone.
 */
export type LinksPlace = {
  readonly row: string;
  readonly record?: { readonly kind: RecordNoun; readonly id: string };
  readonly linksIn: (model: Model) => readonly Link[] | undefined;
};

type KeptText = {
  readonly row: string;
  readonly what: Addable;
  readonly unadded: Unadded;
  readonly edit?: { readonly of: LinkEdit; readonly place: LinksPlace };
};

/** What each field the panel opens in place holds and has not added, by the key of its row of words, or of its group for a link written in place. */
export type UnaddedText = Map<string, KeptText>;

const unaddedText = createContext<UnaddedText | undefined>(undefined);

/**
 * Keeps what is typed in the panel's fields to add with while the panel shows
 * something else. Without it a row forgets on unmounting.
 */
export const UnaddedTextProvider = unaddedText.Provider;

/** The map {@link UnaddedTextProvider} keeps. */
export function useUnaddedText(): UnaddedText | undefined {
  return useContext(unaddedText);
}

/** The key of a row of words in {@link UnaddedText}: a page's, or an open threat's on it. */
export const wordsKey = {
  threats: (on: string | undefined): string => `threats ${on ?? ''}`,
  details: (on: string): string => `details ${on}`,
  threat: (on: string | undefined, threatId: string): string =>
    `threat ${threatId} ${on ?? ''}`,
} as const;

/**
 * Whether `unadded` holds text for a row that `model` still has. An entry
 * outlives its element, its threat or its link, so that an undo brings the
 * text back too.
 */
export function holdsTextFor(unadded: UnaddedText, model: Model): boolean {
  if (unadded.size === 0) {
    return false;
  }
  const rows = new Set([
    wordsKey.threats(undefined),
    ...model.elements.flatMap(({ id }) => [
      wordsKey.threats(id),
      wordsKey.details(id),
    ]),
    ...model.threats.flatMap(({ id, elements }) =>
      [undefined, ...elements].map((on) => wordsKey.threat(on, id)),
    ),
  ]);
  return [...unadded.values()].some(
    (kept) => rows.has(kept.row) && standsIn(kept, model),
  );
}

/** Whether `unadded` holds text beside or under the row of words `row`, a record's links included. */
export function holdsTextIn(
  unadded: UnaddedText | undefined,
  row: string,
  model: Model,
): boolean {
  return textIn(unadded, row, model).length > 0;
}

/** The records of one kind beside the row of words `row` with a link left unsaved on them. */
export function recordsWithText(
  unadded: UnaddedText | undefined,
  row: string,
  kind: RecordNoun,
  model: Model,
): readonly string[] {
  return textIn(unadded, row, model).flatMap(({ edit }) => {
    const record = edit?.place.record;
    return record?.kind === kind ? [record.id] : [];
  });
}

/** Forgets what `unadded` holds beside and under the row of words `row`. */
export function forgetTextIn(
  unadded: UnaddedText | undefined,
  row: string,
): void {
  for (const [key, kept] of unadded ?? []) {
    if (kept.row === row) {
      unadded?.delete(key);
    }
  }
}

function textIn(
  unadded: UnaddedText | undefined,
  row: string,
  model: Model,
): readonly KeptText[] {
  return [...(unadded?.values() ?? [])].filter(
    (kept) => kept.row === row && standsIn(kept, model),
  );
}

function standsIn({ edit }: KeptText, model: Model): boolean {
  if (edit === undefined) {
    return true;
  }
  const links = edit.place.linksIn(model);
  return links !== undefined && linkAt(links, edit.of) !== undefined;
}

/**
 * Where the link `edit` writes now sits among `links`, past the end for a new
 * one, and nothing once the link has gone.
 */
export function linkAt(
  links: readonly Link[],
  edit: LinkEdit,
): number | undefined {
  if (edit === 'new') {
    return links.length;
  }
  if (sameLink(links[edit.at], edit.link)) {
    return edit.at;
  }
  const found = links.findIndex((link) => sameLink(link, edit.link));
  return found < 0 ? undefined : found;
}

/** Whether two links carry one label and one address. */
export function sameLink(link: Link | undefined, other: Link): boolean {
  return link?.label === other.label && link.url === other.url;
}

/**
 * The link being written in place in the group at `place`, and what moves it.
 * Text typed into it and left there, neither saved nor put away, is there
 * again when the group next mounts, where its link still is. An edit left as
 * it was opened is not.
 */
export function useLinkEdit(
  place: LinksPlace,
  links: readonly Link[],
): {
  readonly editing: LinkEdit | undefined;
  readonly edit: (next: LinkEdit | undefined) => void;
  readonly unadded: Unadded | undefined;
  readonly onUnadded: (unadded: Unadded) => void;
} {
  const kept = useUnaddedText();
  const { record, row } = place;
  const key = `links ${record?.kind ?? ''} ${record?.id ?? ''} ${row}`;
  const [editing, setEditing] = useState<LinkEdit | undefined>(
    () => kept?.get(key)?.edit?.of,
  );
  const standing =
    editing !== undefined && linkAt(links, editing) !== undefined;
  if (editing !== undefined && !standing) {
    setEditing(undefined);
  }
  useEffect(() => {
    if (!standing) {
      kept?.delete(key);
    }
  }, [kept, key, standing]);
  return {
    editing: standing ? editing : undefined,
    edit: (next) => {
      kept?.delete(key);
      setEditing(next);
    },
    unadded: kept?.get(key)?.unadded,
    onUnadded: (unadded) => {
      if (editing === undefined) {
        return;
      }
      const from = editing === 'new' ? undefined : editing.link;
      if (
        unadded.text.trim() === (from?.label ?? '').trim() &&
        (unadded.address ?? '').trim() === (from?.url ?? '').trim()
      ) {
        kept?.delete(key);
      } else {
        kept?.set(key, {
          row,
          what: 'link',
          unadded,
          edit: { of: editing, place },
        });
      }
    },
  };
}

/**
 * Holds a row of words, one field open at a time. A field left holding text,
 * neither added nor put away, is open again with it when the row `key` names
 * mounts next.
 */
export function useAddingWords(key: string): AddingWords {
  const kept = useUnaddedText();
  const [open, setOpen] = useState<Addable | undefined>(
    () => kept?.get(key)?.what,
  );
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
      kept?.delete(key);
      setOpen(open === what ? undefined : what);
    },
    addingOf: (what) => ({
      open: open === what,
      onClose: () => {
        if (open === what) {
          kept?.delete(key);
          setOpen(undefined);
        }
      },
      home: () => {
        homeOf(what)?.focus();
      },
      atHome: () => {
        const home = homeOf(what);
        return home !== undefined && home === document.activeElement;
      },
      unadded: open === what ? kept?.get(key)?.unadded : undefined,
      onUnadded: (unadded) => {
        if (`${unadded.text}${unadded.address ?? ''}`.trim() === '') {
          kept?.delete(key);
        } else {
          kept?.set(key, { row: key, what, unadded });
        }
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
    case 'owner':
      return { word: t('panel.owner-word'), name: t('panel.add-owner') };
    case 'contributors':
      return {
        word: t('panel.contributors-word'),
        name: t('panel.add-contributors'),
      };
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
