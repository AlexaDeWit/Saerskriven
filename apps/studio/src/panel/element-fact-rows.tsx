import { Cross2Icon } from '@radix-ui/react-icons';
import { elementsById, type Element, type ElementId } from '@saerskriven/model';
import type { ReactNode } from 'react';
import { useTranslator } from '../messages/locale.js';
import type { Said } from '../messages/said.js';
import { ChoicesField } from '../ui/choice-field.js';
import { EnumField } from '../ui/enum-field.js';
import { optionName, type OptionText } from '../ui/option-text.js';
import { TextField, type RefusedDraft } from '../ui/text-field.js';
import { distinctLabels } from './distinct-labels.js';
import { useEverHeld } from './ever-held.js';
import styles from './threat-panel.module.css';
import { labelledElement } from './threats.js';

const answers = ['yes', 'no'] as const;

const clearableAnswers = [...answers, 'not-recorded'] as const;

const answerMessages = {
  yes: 'enums.yes',
  no: 'enums.no',
  'not-recorded': 'enums.not-recorded',
} as const;

function FactRow({
  fact,
  label,
  onClear,
  children,
}: {
  readonly fact: string;
  readonly label: string;
  readonly onClear?: () => void;
  readonly children: ReactNode;
}) {
  const { t } = useTranslator();
  return (
    <div className={styles.factRow} data-fact={fact}>
      <span aria-hidden="true">{label}</span>
      <div className={styles.factValue}>
        {children}
        {onClear !== undefined && (
          <button
            aria-label={t('panel.remove-property', { name: label })}
            className={styles.factClear}
            onClick={onClear}
            type="button"
          >
            <Cross2Icon aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

/** A recorded yes or no. Where it `clears`, Not recorded is offered too, which is distinct from No. */
export function FlagRow({
  fact,
  label,
  value,
  clears = false,
  onCommit,
}: {
  readonly fact: string;
  readonly label: string;
  readonly value: boolean | undefined;
  readonly clears?: boolean;
  readonly onCommit: (value: boolean | undefined) => void;
}) {
  const { t } = useTranslator();
  return (
    <FactRow fact={fact} label={label}>
      <EnumField
        label={label}
        labelOf={(option) => t(answerMessages[option])}
        onCommit={(answer) => {
          onCommit(answer === 'not-recorded' ? undefined : answer === 'yes');
        }}
        options={clears ? clearableAnswers : answers}
        quiet
        shownLabel=""
        value={value === true ? 'yes' : 'no'}
      />
    </FactRow>
  );
}

/** A recorded text, which may be empty, with Remove beside it. */
export function TextRow({
  fact,
  label,
  value,
  held,
  onCommit,
  onRefused,
  onClear,
}: {
  readonly fact: string;
  readonly label: Said;
  readonly value: string;
  readonly held: string | undefined;
  readonly onCommit: (value: string) => void;
  readonly onRefused: (draft: RefusedDraft | undefined) => void;
  readonly onClear: () => void;
}) {
  const { t } = useTranslator();
  return (
    <FactRow fact={fact} label={label(t)} onClear={onClear}>
      <TextField
        held={held}
        label={label}
        onCommit={onCommit}
        onRefused={onRefused}
        placeholder={t('panel.empty-text')}
        quiet
        shownLabel=""
        value={value}
      />
    </FactRow>
  );
}

/**
 * The elements one relationship names, as one line with the list of what it
 * can name behind it, each put in or taken out by a press, and Remove beside
 * it. `elements` is the model's, which name a flow left unlabelled by its
 * ends, and `elsewhere` gives the title of a diagram drawing each target the
 * diagram on screen does not. A target the relationship holds that `choices`
 * leaves out, as an element of another diagram is while the open file's
 * format keeps no such relationship, is listed too once it was held, so it can
 * be taken out and put back and no other such target put in. A target held more than once is
 * taken out whole.
 */
export function RelationshipRow({
  fact,
  label,
  value,
  choices,
  elements,
  elsewhere,
  onCommit,
  onClear,
}: {
  readonly fact: string;
  readonly label: string;
  readonly value: readonly ElementId[];
  readonly choices: readonly Element[];
  readonly elements: readonly Element[];
  readonly elsewhere: ReadonlyMap<ElementId, string>;
  readonly onCommit: (value: ElementId[]) => void;
  readonly onClear: () => void;
}) {
  const { t, locale } = useTranslator();
  const known = elementsById(elements);
  const chosen = new Set(value);
  const strays = useEverHeld(fact, value).filter(
    (id) => !choices.some((choice) => choice.id === id),
  );
  const labelled = distinctLabels(
    [...choices, ...strays.flatMap((id) => known.get(id) ?? [])].map(
      (element) => labelledElement(element, known, t),
    ),
  );
  const textOf = (id: ElementId): OptionText => {
    const text = labelled.get(id) ?? { label: id };
    const diagram = elsewhere.get(id);
    return diagram === undefined ? text : { ...text, detail: diagram };
  };
  const named = [...chosen].map((id) => optionName(textOf(id)));

  return (
    <FactRow fact={fact} label={label} onClear={onClear}>
      <ChoicesField
        choices={[...strays, ...choices.map(({ id }) => id)].map((id) => ({
          id,
          text: textOf(id),
        }))}
        chosen={chosen}
        label={label}
        none={t('panel.no-valid-targets')}
        onToggle={(id) => {
          onCommit(
            chosen.has(id)
              ? value.filter((held) => held !== id)
              : [...value, id],
          );
        }}
        shown={
          named.length === 0
            ? t('panel.none')
            : new Intl.ListFormat(locale, { type: 'unit' }).format(named)
        }
      />
    </FactRow>
  );
}
