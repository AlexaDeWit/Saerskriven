import { firstRefusedCharacter, isEmptyName } from '@saerskriven/model';
import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';

import { useTranslator } from '../messages/locale.js';
import { sentences, type Said } from '../messages/said.js';
import { growUnlessResized, sizesFieldsToContent } from './grow-to-content.js';
import fieldLabel from './field-label.module.css';
import styles from './text-field.module.css';
import { forgetTyping, holdDraft, holdUnadded } from './typed-text.js';

const asTyped = (text: string): string => text;

type Draft = { readonly shown: string; readonly text: string };

/**
 * State and validation shared by the studio's controlled text editors. A draft
 * not yet committed is lent to `commitTypedText` while it is
 * mounted. Where the model keeps a text in another form, `stored` gives that
 * form, and a value that is only the form of what is typed leaves it as typed.
 */
export function useTextDraft(
  label: Said,
  value: string,
  held: string | undefined,
  onCommit: (text: string) => void,
  onRefused: (refused: RefusedDraft | undefined) => void,
  refuse: (label: Said, text: string) => TextRefusal | undefined = refusedText,
  stored: (text: string) => string = asTyped,
): {
  readonly text: string;
  readonly refusal: TextRefusal | undefined;
  readonly change: (text: string) => void;
  readonly commit: () => boolean;
} {
  const [draft, setDraft] = useState<Draft>({
    shown: value,
    text: held ?? value,
  });
  const [refusal, setRefusal] = useState<TextRefusal | undefined>(() =>
    held === undefined ? undefined : refuse(label, held),
  );
  const reported = useRef<TextRefusal | undefined>(undefined);

  if (draft.shown !== value) {
    setDraft({
      shown: value,
      text: stored(draft.text) === value ? draft.text : value,
    });
    setRefusal(undefined);
  }

  useEffect(() => {
    if (reported.current !== refusal) {
      reported.current = refusal;
      onRefused(
        refusal === undefined
          ? undefined
          : { said: refusal.said, text: draft.text },
      );
    }
  }, [draft.text, refusal, onRefused]);

  const commit = (): boolean => {
    const refused = refuse(label, draft.text);
    setRefusal(refused);
    if (refused === undefined) {
      forgetTyping();
      onCommit(draft.text);
      return true;
    }
    return false;
  };
  const commitUnsaved = useEffectEvent((): void => {
    if (draft.text !== value) {
      commit();
    }
  });
  useEffect(
    () =>
      holdDraft(() => {
        commitUnsaved();
      }),
    [],
  );
  const refusable =
    draft.text !== value &&
    !isEmptyName(draft.text) &&
    refuse(label, draft.text) !== undefined;
  useEffect(() => holdUnadded(() => refusable), [refusable]);

  return {
    text: draft.text,
    refusal,
    change: (text) => {
      setDraft({ shown: value, text });
      if (refuse(label, text) === undefined) {
        setRefusal(undefined);
      }
    },
    commit,
  };
}

/** Inline and announced forms of a validation refusal, worded when shown. */
export type TextRefusal = {
  readonly shown: Said;
  readonly said: Said;
};

/** The refused text and its announcement, retained when the editor unmounts. */
export type RefusedDraft = {
  readonly said: Said;
  readonly text: string;
};

/** Identifies the first character the model refuses. */
export function refusedText(
  label: Said,
  text: string,
): TextRefusal | undefined {
  const at = firstRefusedCharacter(text);
  if (at === undefined) {
    return undefined;
  }
  const position = Array.from(text.slice(0, at)).length + 1;
  return refusedWith(label, (t) => t('notice.refused-character', { position }));
}

/** Refuses an empty name ahead of the characters {@link refusedText} refuses. */
export function refusedName(
  label: Said,
  text: string,
): TextRefusal | undefined {
  return isEmptyName(text)
    ? refusedWith(label, (t) => t('notice.empty-name'))
    : refusedText(label, text);
}

function refusedWith(label: Said, shown: Said): TextRefusal {
  return {
    shown,
    said: (t) =>
      sentences(t('notice.field-not-saved', { field: label(t) }), shown(t)),
  };
}

type TextFieldProps = {
  readonly label: Said;
  readonly shownLabel?: string;
  readonly placeholder?: string;
  readonly value: string;
  readonly held?: string;
  readonly onChange?: () => void;
  readonly onCommit: (text: string) => void;
  readonly onRefused: (refused: RefusedDraft | undefined) => void;
  readonly quiet?: boolean;
  readonly ref?: Ref<HTMLInputElement>;
};

function Labelled({
  label,
  shownLabel,
  fieldId,
  refusalId,
  refusal,
  children,
}: {
  readonly label: string;
  readonly shownLabel: string | undefined;
  readonly fieldId: string;
  readonly refusalId: string;
  readonly refusal: TextRefusal | undefined;
  readonly children: ReactNode;
}) {
  const { t } = useTranslator();
  return (
    <div className={styles.field}>
      {shownLabel !== '' && (
        <label className={fieldLabel.label} htmlFor={fieldId}>
          {shownLabel ?? label}
        </label>
      )}
      {children}
      {refusal !== undefined && (
        <p className={styles.refusal} id={refusalId}>
          {refusal.shown(t)}
        </p>
      )}
    </div>
  );
}

/** Selects a text field while it holds a refused draft. */
export const refusedFieldSelector = '[aria-invalid="true"]';

function controlProps(
  label: string,
  shownLabel: string | undefined,
  fieldId: string,
  refusalId: string,
  refusal: TextRefusal | undefined,
) {
  return {
    'aria-describedby': refusal === undefined ? undefined : refusalId,
    'aria-invalid': refusal !== undefined,
    'aria-label': shownLabel === undefined ? undefined : label,
    id: fieldId,
  };
}

/**
 * Commits a single line on blur or Enter, as one undo step. `label` words the
 * accessible name and names the field in a refusal, and `shownLabel` replaces
 * the drawn label, an empty one drawing none. `placeholder` shows while the
 * field is empty. `held` opens the field on a refused draft instead of
 * `value`. A `quiet` one reads as text until it has focus.
 */
export function TextField({
  label,
  shownLabel,
  placeholder,
  value,
  held,
  onChange,
  onCommit,
  onRefused,
  quiet = false,
  ref,
}: TextFieldProps) {
  const { t } = useTranslator();
  const named = label(t);
  const fieldId = useId();
  const refusalId = useId();
  const { text, refusal, change, commit } = useTextDraft(
    label,
    value,
    held,
    onCommit,
    onRefused,
  );

  return (
    <Labelled
      fieldId={fieldId}
      label={named}
      refusal={refusal}
      refusalId={refusalId}
      shownLabel={shownLabel}
    >
      <input
        {...controlProps(named, shownLabel, fieldId, refusalId, refusal)}
        className={quiet ? `${styles.input} ${styles.quiet}` : styles.input}
        onBlur={commit}
        onChange={(event) => {
          onChange?.();
          change(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            commit();
          }
        }}
        placeholder={placeholder}
        ref={ref}
        type="text"
        value={text}
      />
    </Labelled>
  );
}

type ProseFieldProps = Omit<TextFieldProps, 'ref' | 'quiet'> & {
  readonly compact?: boolean;
  readonly look?: 'field' | 'text' | 'title';
  readonly stored?: (text: string) => string;
  readonly ref?: RefObject<HTMLTextAreaElement | null>;
};

/**
 * Edits Markdown source and commits on blur, taking {@link TextField}'s
 * labels and placeholder. The textarea starts at eight lines, grows with its
 * content to a bound and scrolls past it. A `compact` one starts at two lines
 * and grows with its content without a bound, so it never scrolls on its own.
 * A `look` of `text` draws it as the text it holds until it has focus. One of
 * `title` does so in bold and holds a single line that wraps: Enter commits
 * it, and a line break pasted in becomes a space. `stored` gives the form the
 * model keeps a text in, which the field takes on once it is left.
 */
export function ProseField({
  label,
  shownLabel,
  placeholder,
  value,
  held,
  compact = false,
  look = 'field',
  stored = asTyped,
  onChange,
  onCommit,
  onRefused,
  ref,
}: ProseFieldProps) {
  const { t } = useTranslator();
  const named = label(t);
  const fieldId = useId();
  const refusalId = useId();
  const own = useRef<HTMLTextAreaElement>(null);
  const field = ref ?? own;
  const singleLine = look === 'title';
  const written = useRef<string | undefined>(undefined);
  const { text, refusal, change, commit } = useTextDraft(
    label,
    value,
    held,
    onCommit,
    onRefused,
    refusedText,
    stored,
  );

  useLayoutEffect(() => {
    if (!sizesFieldsToContent()) {
      written.current = growUnlessResized(field.current, written.current);
    }
  });

  return (
    <Labelled
      fieldId={fieldId}
      label={named}
      refusal={refusal}
      refusalId={refusalId}
      shownLabel={shownLabel}
    >
      <textarea
        {...controlProps(named, shownLabel, fieldId, refusalId, refusal)}
        className={[
          styles.prose,
          compact && styles.compact,
          look !== 'field' && styles.quiet,
          singleLine && styles.title,
        ]
          .filter((name) => name !== false)
          .join(' ')}
        onBlur={() => {
          const kept = stored(text);
          if (commit() && text !== value && kept !== text) {
            change(kept);
          }
        }}
        onChange={(event) => {
          onChange?.();
          change(
            singleLine
              ? event.target.value.replaceAll(/\r?\n/gu, ' ')
              : event.target.value,
          );
        }}
        onKeyDown={(event) => {
          if (
            singleLine &&
            event.key === 'Enter' &&
            !event.nativeEvent.isComposing
          ) {
            event.preventDefault();
            commit();
          }
        }}
        placeholder={placeholder}
        ref={field}
        rows={singleLine ? 1 : compact ? 2 : 8}
        value={text}
      />
    </Labelled>
  );
}
