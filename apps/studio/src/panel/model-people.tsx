import type { ModelMetadata, ModelMetadataChange } from '@saerskriven/model';
import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslator } from '../messages/locale.js';
import { ProseField, TextField, type RefusedDraft } from '../ui/text-field.js';
import { ownKeys, type Adding } from './adding.js';

/** What the contributors' field holds. A file can name one contributor and leave the name empty, which reads as none. */
export function contributorLines({
  contributors,
}: Pick<ModelMetadata, 'contributors'>): string {
  return contributors.join('\n');
}

type PersonField = {
  readonly adding: Adding;
  readonly held: string | undefined;
  readonly onRefused: (draft: RefusedDraft | undefined) => void;
};

/**
 * Who a model names as its owner and its contributors, one name to a line.
 * Each is there while the model holds it, while its word is pressed, or while
 * it holds refused text. Emptied, it goes, and hands focus it held to its
 * word. A field its word opened stays open once filled, since the word leaving
 * its row on a blur would move the others from under the press that caused it.
 */
export function ModelPeople({
  metadata,
  owner,
  contributors,
  onChange,
  onCommit,
}: {
  readonly metadata: ModelMetadata;
  readonly owner: PersonField;
  readonly contributors: PersonField;
  readonly onChange: () => void;
  readonly onCommit: (change: ModelMetadataChange) => void;
}) {
  const { t } = useTranslator();
  const names = contributorLines(metadata);

  return (
    <>
      <Person field={owner} filled={metadata.owner !== ''}>
        <TextField
          held={owner.held}
          label={(speak) => speak('fields.model-owner')}
          onChange={onChange}
          onCommit={(text) => {
            if (text !== metadata.owner) {
              if (text === '') {
                owner.adding.onClose();
              }
              onCommit({ owner: text });
            }
          }}
          onRefused={owner.onRefused}
          quiet
          shownLabel={t('panel.owner-word')}
          value={metadata.owner}
        />
      </Person>
      <Person field={contributors} filled={names !== ''}>
        <ProseField
          compact
          held={contributors.held}
          label={(speak) => speak('fields.model-contributors')}
          look="text"
          onChange={onChange}
          onCommit={(text) => {
            if (text !== names && oneNameALine(text) !== names) {
              const given = namesIn(text);
              if (given.length === 0) {
                contributors.adding.onClose();
              }
              onCommit({ contributors: given });
            }
          }}
          onRefused={contributors.onRefused}
          placeholder={t('fields.one-name-a-line')}
          shownLabel={t('panel.contributors-word')}
          stored={oneNameALine}
          value={names}
        />
      </Person>
    </>
  );
}

function Person({
  field: { adding, held, onRefused },
  filled,
  children,
}: {
  readonly field: PersonField;
  readonly filled: boolean;
  readonly children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const focused = useRef(false);
  const { open, onClose, home } = adding;
  const shown = filled || open || held !== undefined;

  useEffect(() => {
    if (open) {
      box.current?.querySelector<HTMLElement>('input, textarea')?.focus();
    }
  }, [open]);
  const wasOpen = useRef(open);
  useEffect(() => {
    if (wasOpen.current && !open && document.activeElement === document.body) {
      box.current?.querySelector<HTMLElement>('input, textarea')?.focus();
    }
    wasOpen.current = open;
  });
  useEffect(() => {
    if (!shown && focused.current) {
      focused.current = false;
      home();
    }
  });

  return shown ? (
    <div
      {...(filled
        ? {}
        : ownKeys(() => {
            onRefused(undefined);
            onClose();
          }))}
      onBlur={({ target }) => {
        focused.current = !target.isConnected;
      }}
      onFocus={() => {
        focused.current = true;
      }}
      ref={box}
    >
      {children}
    </div>
  ) : null;
}

function oneNameALine(text: string): string {
  return namesIn(text).join('\n');
}

function namesIn(text: string): string[] {
  return text
    .split('\n')
    .map((name) => name.trim())
    .filter((name) => name !== '');
}
