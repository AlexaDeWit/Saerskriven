import { Cross2Icon, PlusIcon } from '@radix-ui/react-icons';
import { tagLimits, tagRefusal, type TagRefusal } from '@saerskriven/model';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { announce } from '../canvas/announcements.js';
import { NotKept } from '../files/not-kept.js';
import { useTranslator } from '../messages/locale.js';
import type { Speaker } from '../messages/said.js';
import { useModelStore } from '../store/store.js';
import { forgetTyping } from '../ui/typed-text.js';
import { nextRemove } from './links-group.js';
import fieldLabel from '../ui/field-label.module.css';
import styles from './tags-field.module.css';
import recordStyles from './threat-panel.module.css';
import { ownKeys, type Adding } from './adding.js';
import { usedTags } from './threats.js';

/**
 * The tags an element or a threat carries, under its links: each tag with a
 * Remove button beside it, then a field that adds one, suggesting the tags
 * the model already uses that the record does not carry. A tag is trimmed
 * as it is added, one the record carries already is not added twice, and one
 * the model refuses stays in the field with the reason under it. Each add
 * and removal commits the whole list once, so each is one undo step. A
 * field that `adds` nothing, while the open file's format keeps no tags,
 * shows the tags held with Remove alone, and in place of the field that adds
 * one the line saying why with Convert beside it; a removal hands focus to
 * the next Remove, or the one before, or Convert. With `adding`, the field
 * that adds one shows only while it is asked for, Escape puts it away, and
 * the group is left off while it is empty. What is typed and not added is
 * the field's again when the group next mounts, with focus left where it is.
 */
export function TagsField({
  tags,
  adds = true,
  adding,
  onCommit,
}: {
  readonly tags: readonly string[];
  readonly adds?: boolean;
  readonly adding: Adding;
  readonly onCommit: (tags: readonly string[]) => void;
}) {
  const { t } = useTranslator();
  const inputId = useId();
  const listId = useId();
  const refusalId = useId();
  const input = useRef<HTMLInputElement>(null);
  const group = useRef<HTMLFieldSetElement>(null);
  const removed = useRef<number | undefined>(undefined);
  const { unadded, onUnadded } = adding;
  const [draft, setDraft] = useState(unadded?.text ?? '');
  const resumed = useRef(unadded !== undefined);
  const [refusal, setRefusal] = useState<TagRefusal | undefined>(undefined);
  const used = useModelStore(useShallow(usedTags));
  const offered = used.filter((tag) => !tags.includes(tag));

  useEffect(() => {
    const index = removed.current;
    removed.current = undefined;
    if (index !== undefined) {
      nextRemove(group.current, '[data-remove-tag]', index)?.focus();
    }
  });

  const asked = adding.open;
  const writing = adds && asked;
  useEffect(() => {
    if (!asked) {
      resumed.current = false;
    } else if (!resumed.current) {
      input.current?.focus();
    }
  }, [asked]);
  const [wasAsked, setWasAsked] = useState(asked);
  if (wasAsked !== asked) {
    setWasAsked(asked);
    setDraft('');
    setRefusal(undefined);
  }

  const close = (): void => {
    adding.onClose();
    adding.home();
  };

  const add = (): void => {
    const tag = draft.trim();
    const refused = tagRefusal(tag);
    setRefusal(refused);
    if (refused !== undefined) {
      announce((speak) => refusalText(speak, refused));
      input.current?.focus();
      return;
    }
    forgetTyping();
    setDraft('');
    onUnadded({ text: '' });
    if (tags.includes(tag)) {
      announce((speak) => speak('panel.tag-held', { tag }));
      return;
    }
    onCommit([...tags, tag]);
    announce((speak) => speak('panel.tag-added', { tag }));
  };
  const remove = (tag: string): void => {
    onCommit(tags.filter((held) => held !== tag));
    announce((speak) => speak('panel.tag-removed', { tag }));
    if (writing) {
      input.current?.focus();
    } else if (adds && tags.length === 1) {
      adding.home();
    } else {
      removed.current = tags.indexOf(tag);
    }
  };
  const keyed = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') {
      event.preventDefault();
      add();
    }
  };

  if (adds && !writing && tags.length === 0) {
    return null;
  }

  return (
    <fieldset className={recordStyles.records} data-tags-group="" ref={group}>
      <legend>
        {t('panel.tags')}{' '}
        {tags.length > 0 && (
          <span className={recordStyles.count}>{tags.length}</span>
        )}
      </legend>
      {tags.length > 0 && (
        <ul className={styles.list}>
          {tags.map((tag) => (
            <li className={styles.tag} data-tag={tag} key={tag}>
              <span className={styles.text}>{tag}</span>
              <button
                aria-label={t('panel.remove-tag', { tag })}
                className={styles.remove}
                data-remove-tag=""
                onClick={() => {
                  remove(tag);
                }}
                type="button"
              >
                <Cross2Icon aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {!adds && <NotKept features={['tags']} />}
      {writing && (
        <div {...ownKeys(close)} className={styles.add}>
          <label className={styles.field} htmlFor={inputId}>
            <span className={fieldLabel.label}>{t('panel.new-tag')}</span>
            <input
              aria-describedby={refusal === undefined ? undefined : refusalId}
              aria-invalid={refusal !== undefined}
              autoComplete="off"
              className={styles.input}
              data-tag-input=""
              id={inputId}
              list={offered.length === 0 ? undefined : listId}
              onChange={(event) => {
                setDraft(event.target.value);
                onUnadded({ text: event.target.value });
                setRefusal(undefined);
              }}
              onKeyDown={keyed}
              ref={input}
              type="text"
              value={draft}
            />
          </label>
          {offered.length > 0 && (
            <datalist id={listId}>
              {offered.map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </datalist>
          )}
          <button
            className={recordStyles.recordAction}
            data-add-tag=""
            onClick={add}
            type="button"
          >
            <PlusIcon aria-hidden="true" />
            {t('panel.add')}
          </button>
        </div>
      )}
      {writing && refusal !== undefined && (
        <p className={styles.refusal} id={refusalId}>
          {refusalText(t, refusal)}
        </p>
      )}
    </fieldset>
  );
}

function refusalText(t: Speaker, refusal: TagRefusal): string {
  switch (refusal) {
    case 'empty':
      return t('panel.tag-empty');
    case 'lines':
      return t('panel.tag-lines');
    case 'long':
      return t('panel.tag-long', { count: tagLimits.length });
    case 'character-refused':
      return t('panel.tag-character-refused');
    default:
      return unworded(refusal);
  }
}

function unworded(_refusal: never): string {
  return '';
}
