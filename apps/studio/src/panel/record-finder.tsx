import { PlusIcon } from '@radix-ui/react-icons';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { announce } from '../canvas/announcements.js';
import { useTranslator } from '../messages/locale.js';
import type { Choice } from '../ui/choice-field.js';
import {
  enterList,
  filteredList,
  moveInList,
  typeInFilter,
} from '../ui/filtered-list.js';
import { closestFirst } from '../ui/fuzzy-search.js';
import { LiveRegion } from '../ui/live-region.js';
import { OptionDetail, OptionLabel, optionName } from '../ui/option-text.js';
import { refusedText } from '../ui/text-field.js';
import { VisuallyHidden } from '../ui/visually-hidden.js';
import { ownKeys, type Unadded } from './adding.js';
import fieldLabel from '../ui/field-label.module.css';
import styles from './record-finder.module.css';

/**
 * A record the field can find. `whole` is its title, or all of its text where
 * it has none, on a kind that one record is enough of.
 */
export type FoundChoice<Id extends string> = Choice<Id> & {
  readonly whole?: string;
};

type RecordFinderProps<Id extends string> = {
  readonly noun: 'mitigation' | 'assumption' | 'threat';
  readonly choices: readonly FoundChoice<Id>[];
  readonly onPick: (id: Id) => void;
  readonly onWrite: (text: string) => void;
  readonly onClose: () => void;
  readonly unadded: Unadded | undefined;
  readonly onUnadded: (unadded: Unadded) => void;
};

const keyed = (event: KeyboardEvent<HTMLElement>): void => {
  moveInList(event);
  typeInFilter(event);
};

/**
 * One field that finds a record the model already holds, or writes a new one.
 * What matches is listed under it, the closest first, and the new record last,
 * all on one Tab stop. Enter in the field writes the text as a new record, or
 * picks the one choice whose `whole` it is. Escape closes it, and leaving it
 * closes nothing, so what was typed is there to come back to. `onUnadded`
 * hears it, and a field mounted with `unadded` opens on that text and leaves
 * focus where it is. Text the model refuses stays, with the reason under it.
 */
export function RecordFinder<Id extends string>({
  noun,
  choices,
  onPick,
  onWrite,
  onClose,
  unadded,
  onUnadded,
}: RecordFinderProps<Id>) {
  const { t } = useTranslator();
  const fieldId = useId();
  const refusalId = useId();
  const field = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(unadded?.text ?? '');
  const [resumed] = useState(unadded !== undefined);
  const [tried, setTried] = useState(false);
  const [reached, setReached] = useState<Id | 'new' | undefined>(undefined);
  const label = t(`fields.find-or-write-${noun}`);
  const refusal = tried ? refusedText(() => label, text) : undefined;
  const found = closestFirst(choices, text, (choice) => ({
    name: optionName(choice.text),
    detail: choice.text.detail,
  }));
  const written = text.trim();
  const tabStop = [...found.map(({ id }) => id), 'new'].some(
    (stop) => stop === reached,
  )
    ? reached
    : (found.at(0)?.id ?? 'new');

  useEffect(() => {
    if (resumed) {
      return;
    }
    field.current?.focus();
    field.current
      ?.closest('[data-record-finder]')
      ?.scrollIntoView({ block: 'nearest' });
  }, [resumed]);

  const write = (): void => {
    if (written === '') {
      return;
    }
    const refused = refusedText(() => label, written);
    if (refused === undefined) {
      onWrite(written);
      return;
    }
    setTried(true);
    announce(refused.said);
    field.current?.focus();
  };

  return (
    <div
      {...filteredList.root}
      {...ownKeys(onClose)}
      className={styles.finder}
      data-record-finder={noun}
    >
      <label className={fieldLabel.label} htmlFor={fieldId}>
        {label}
      </label>
      <input
        {...filteredList.filter}
        aria-describedby={refusal === undefined ? undefined : refusalId}
        aria-invalid={refusal !== undefined}
        autoComplete="off"
        className={styles.input}
        id={fieldId}
        onChange={(event) => {
          setText(event.target.value);
          onUnadded({ text: event.target.value });
          setReached(undefined);
        }}
        onKeyDown={(event) => {
          enterList(event);
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.preventDefault();
            const same = sameAs(choices, written);
            if (same === undefined) {
              write();
            } else {
              onPick(same);
            }
          }
        }}
        ref={field}
        type="text"
        value={text}
      />
      {refusal !== undefined && (
        <p className={styles.refusal} id={refusalId}>
          {refusal.shown(t)}
        </p>
      )}
      <LiveRegion testId="record-matches">
        {written !== '' && (
          <VisuallyHidden>
            {found.length === 0
              ? t('fields.no-match')
              : t('fields.matches-shown', { count: found.length })}
          </VisuallyHidden>
        )}
      </LiveRegion>
      {(found.length > 0 || written !== '') && (
        <div className={styles.found}>
          {found.length > 0 && (
            <ul
              aria-label={t('panel.already-in-model')}
              className={styles.list}
            >
              {found.map(({ id, text: option }) => (
                <li key={id}>
                  <button
                    {...filteredList.item}
                    className={styles.option}
                    onClick={() => {
                      onPick(id);
                    }}
                    onFocus={() => {
                      setReached(id);
                    }}
                    onKeyDown={keyed}
                    tabIndex={id === tabStop ? 0 : -1}
                    type="button"
                  >
                    <OptionLabel text={option} />
                    <OptionDetail text={option} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {written !== '' && (
            <button
              {...filteredList.item}
              className={`${styles.option} ${styles.fresh}`}
              data-write-record=""
              onClick={write}
              onFocus={() => {
                setReached('new');
              }}
              onKeyDown={keyed}
              tabIndex={tabStop === 'new' ? 0 : -1}
              type="button"
            >
              <PlusIcon aria-hidden="true" />
              <span>{t(`panel.new-${noun}`, { text: written })}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function sameAs<Id extends string>(
  choices: readonly FoundChoice<Id>[],
  written: string,
): Id | undefined {
  const words = written.toLocaleLowerCase();
  const same = choices.filter(
    ({ whole }) => words !== '' && whole?.trim().toLocaleLowerCase() === words,
  );
  return same.length === 1 ? same[0].id : undefined;
}
