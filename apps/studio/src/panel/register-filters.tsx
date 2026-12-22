import {
  isEmptyName,
  taggedThreats,
  type Model,
  type Severity,
  type Threat,
  type ThreatStatus,
} from '@saerskriven/model';
import { MagnifyingGlassIcon } from '@radix-ui/react-icons';
import { useId, type RefObject } from 'react';
import type { StudioTranslator } from '../messages/catalogues.js';
import { severityMessages, statusMessages } from '../messages/enum-labels.js';
import { useTranslator } from '../messages/locale.js';
import { severitiesByRank, statusesByLiveRisk } from '../ui/review-order.js';
import { inGivenOrder } from '../ui/fuzzy-search.js';
import { VisuallyHidden } from '../ui/visually-hidden.js';
import styles from './register-filters.module.css';
import { threatAttachments } from './threats.js';

/** What the register keeps: the threats that match every part set. */
export type RegisterFilter = {
  readonly words: string;
  readonly status?: ThreatStatus;
  readonly severity?: Severity;
  readonly tag?: string;
};

/** The filter that keeps every threat. */
export const keepsAll: RegisterFilter = { words: '' };

/** Whether `filter` can leave a threat out. */
export function narrows({
  words,
  status,
  severity,
  tag,
}: RegisterFilter): boolean {
  return (
    words.trim() !== '' ||
    status !== undefined ||
    severity !== undefined ||
    tag !== undefined
  );
}

/** What a threat's title cell shows. */
export function threatTitle(
  { title, number }: Pick<Threat, 'title' | 'number'>,
  t: StudioTranslator['t'],
): string {
  return isEmptyName(title) ? t('panel.untitled-threat', { number }) : title;
}

/** What a threat's elements cell lists: the whole model where it applies there, then each element. */
export function threatPlaces(
  model: Pick<Model, 'elements' | 'diagrams'>,
  threat: Threat,
  t: StudioTranslator['t'],
): readonly {
  readonly label: string;
  readonly id?: Threat['elements'][number];
}[] {
  return [
    ...(threat.appliesToModel ? [{ label: t('panel.whole-model') }] : []),
    ...threatAttachments(model, threat, t),
  ];
}

/** The threats `filter` keeps, its words read against the number, the title and the elements a row shows. */
export function filteredThreats(
  model: Pick<Model, 'elements' | 'diagrams' | 'threats'>,
  { words, status, severity, tag }: RegisterFilter,
  t: StudioTranslator['t'],
): readonly Threat[] {
  const tagged =
    tag === undefined
      ? model.threats
      : taggedThreats(model.threats, model.elements, tag);
  const marked = tagged.filter(
    (threat) =>
      (status === undefined || threat.status === status) &&
      (severity === undefined || threat.severity === severity),
  );
  if (words.trim() === '') {
    return marked;
  }
  return inGivenOrder(marked, words, (threat) => ({
    name: [
      threat.number,
      threatTitle(threat, t),
      ...threatPlaces(model, threat, t).map(({ label }) => label),
    ].join(' '),
  }));
}

/**
 * The register's Find field, with its Severity, Status and Tag filters as
 * words beside it, the last only where the model uses a tag. A filter that is
 * set reads as what it keeps.
 */
export function RegisterFilters({
  filter,
  find,
  tags,
  onChange,
}: {
  readonly filter: RegisterFilter;
  readonly find: RefObject<HTMLInputElement | null>;
  readonly tags: readonly string[];
  readonly onChange: (filter: RegisterFilter) => void;
}) {
  const { t } = useTranslator();
  const findId = useId();
  return (
    <div className={styles.filters}>
      <label className={`${styles.filter} ${styles.find}`} htmlFor={findId}>
        <MagnifyingGlassIcon aria-hidden="true" />
        <VisuallyHidden>{t('panel.register-find')}</VisuallyHidden>
        <input
          autoComplete="off"
          className={styles.control}
          id={findId}
          placeholder={t('panel.register-find')}
          onChange={(event) => {
            onChange({ ...filter, words: event.target.value });
          }}
          ref={find}
          spellCheck={false}
          type="text"
          value={filter.words}
        />
      </label>
      <FilterChoice
        labelOf={(severity) => t(severityMessages[severity])}
        name={t('fields.severity')}
        onChoose={(severity) => {
          onChange({ ...filter, severity });
        }}
        options={severitiesByRank}
        value={filter.severity}
      />
      <FilterChoice
        labelOf={(status) => t(statusMessages[status])}
        name={t('fields.status')}
        onChoose={(status) => {
          onChange({ ...filter, status });
        }}
        options={statusesByLiveRisk}
        value={filter.status}
      />
      {tags.length > 0 && (
        <FilterChoice
          labelOf={(tag) => tag}
          name={t('panel.register-tag-filter')}
          onChoose={(tag) => {
            onChange({ ...filter, tag });
          }}
          options={tags}
          value={filter.tag}
        />
      )}
    </div>
  );
}

function FilterChoice<Value extends string>({
  name,
  options,
  labelOf,
  value,
  onChoose,
}: {
  readonly name: string;
  readonly options: readonly Value[];
  readonly labelOf: (option: Value) => string;
  readonly value: Value | undefined;
  readonly onChoose: (chosen: Value | undefined) => void;
}) {
  const { t } = useTranslator();
  const id = useId();
  return (
    <label className={styles.filter} htmlFor={id}>
      <VisuallyHidden>{name}</VisuallyHidden>
      <select
        className={styles.word}
        data-set={value === undefined ? undefined : ''}
        id={id}
        onChange={(event) => {
          onChoose(options.find((option) => option === event.target.value));
        }}
        value={value ?? ''}
      >
        <option value="">
          {value === undefined ? name : t('panel.register-all-threats')}
        </option>
        {options.map((option) => (
          <option key={option} value={option}>
            {labelOf(option)}
          </option>
        ))}
      </select>
    </label>
  );
}
