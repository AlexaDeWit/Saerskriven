import {
  isEmptyName,
  taggedThreats,
  type Model,
  type Severity,
  type Threat,
  type ThreatId,
  type ThreatStatus,
} from '@saerskriven/model';
import { MagnifyingGlassIcon } from '@radix-ui/react-icons';
import { useId, type RefObject } from 'react';
import type { StudioTranslator } from '../messages/catalogues.js';
import {
  recordKindMessages,
  severityMessages,
  statusMessages,
} from '../messages/enum-labels.js';
import { useTranslator } from '../messages/locale.js';
import { severitiesByRank, statusesByLiveRisk } from '../ui/review-order.js';
import { holding, inGivenOrder, wordsTyped } from '../ui/fuzzy-search.js';
import { VisuallyHidden } from '../ui/visually-hidden.js';
import { recordHeadline } from './records.js';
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

/** A mitigation or an assumption Find matched: its kind with its status, and its title or first line where it has either. */
export type FoundRecord = {
  readonly id: string;
  readonly kind: string;
  readonly headline: string | undefined;
};

/** The threats a filter keeps, and the records Find reached each one through, none where its row matched. */
export type KeptThreats = {
  readonly threats: readonly Threat[];
  readonly found: ReadonlyMap<ThreatId, readonly FoundRecord[]>;
};

/**
 * The threats `filter` keeps. Its words are read against the number, the
 * title and the elements a row shows, and the ones a row does not hold against
 * the threat's mitigations and assumptions, where one record has to hold them
 * all. A number alone reads the row, since records quote numbers of their own.
 * Loose matches of a row show only where nothing else does.
 */
export function filteredThreats(
  model: Pick<
    Model,
    'elements' | 'diagrams' | 'threats' | 'mitigations' | 'assumptions'
  >,
  { words, status, severity, tag }: RegisterFilter,
  t: StudioTranslator['t'],
): KeptThreats {
  const tagged =
    tag === undefined
      ? model.threats
      : taggedThreats(model.threats, model.elements, tag);
  const marked = tagged.filter(
    (threat) =>
      (status === undefined || threat.status === status) &&
      (severity === undefined || threat.severity === severity),
  );
  const typed = wordsTyped(words);
  if (typed.length === 0) {
    return { threats: marked, found: new Map() };
  }
  const rowText = (threat: Threat): string =>
    [
      threat.number,
      threatTitle(threat, t),
      ...threatPlaces(model, threat, t).map(({ label }) => label),
    ].join(' ');
  const records = /^\p{N}+$/u.test(typed.join(''))
    ? new Map<ThreatId, readonly SearchedRecord[]>()
    : searchedRecords(model, typed, t);
  const found = new Map<ThreatId, readonly FoundRecord[]>();
  for (const threat of marked) {
    const inRow = holding(rowText(threat));
    const left = typed.filter((word) => !inRow(word));
    const holders =
      left.length === 0
        ? []
        : (records.get(threat.id) ?? []).filter(({ holds }) =>
            left.every(holds),
          );
    if (left.length === 0 || holders.length > 0) {
      found.set(
        threat.id,
        holders.map(({ record }) => record),
      );
    }
  }
  return found.size > 0
    ? { threats: marked.filter(({ id }) => found.has(id)), found }
    : {
        threats: inGivenOrder(marked, words, (threat) => ({
          name: rowText(threat),
        })),
        found,
      };
}

type SearchedRecord = {
  readonly record: FoundRecord;
  readonly holds: (word: string) => boolean;
};

function searchedRecords(
  { mitigations, assumptions }: Pick<Model, 'mitigations' | 'assumptions'>,
  typed: readonly string[],
  t: StudioTranslator['t'],
): ReadonlyMap<ThreatId, readonly SearchedRecord[]> {
  const byThreat = new Map<ThreatId, SearchedRecord[]>();
  for (const { record, message, plural } of [
    ...mitigations.map((mitigation) => ({
      record: mitigation,
      message: recordKindMessages.mitigation[mitigation.status],
      plural: t('terms.mitigations'),
    })),
    ...assumptions.map((assumption) => ({
      record: assumption,
      message: recordKindMessages.assumption[assumption.status],
      plural: t('terms.assumptions'),
    })),
  ]) {
    const kind = t(message);
    const headline = recordHeadline(record);
    const holds = holding(headline ?? '', `${kind} ${plural}`);
    if (typed.some(holds)) {
      for (const threat of record.threats) {
        const listed = byThreat.get(threat) ?? [];
        listed.push({ record: { id: record.id, kind, headline }, holds });
        byThreat.set(threat, listed);
      }
    }
  }
  return byThreat;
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
