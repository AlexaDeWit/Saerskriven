import { excerpt, linksOf, withLinks } from '@saerskriven/model';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { announce, recordQuoteLength } from '../canvas/announcements.js';
import { useKeeps } from '../files/capabilities.js';
import { NotKept } from '../files/not-kept.js';
import { useTranslator } from '../messages/locale.js';
import { dispatch, modelStore, useModelStore } from '../store/store.js';
import type { RefusedDraft } from '../ui/text-field.js';
import { recordsWithText, useUnaddedText, type Adding } from './adding.js';
import { useFocusHome } from './focus-home.js';
import { marked, markedWithin } from './marked.js';
import { RecordFinder } from './record-finder.js';
import { RecordRow, type HeldText } from './record-row.js';
import {
  editedRecord,
  isRecordField,
  linkableRecords,
  recordFieldIn,
  recordFieldName,
  recordLabel,
  recordWhole,
  type RecordFieldName,
  type RecordKind,
  type RecordPart,
  type RecordTarget,
  type ThreatRecord,
} from './records.js';
import { useShownOrder } from './shown-order.js';
import styles from './threat-panel.module.css';

type RecordGroupProps<Held extends ThreatRecord> = {
  readonly kind: RecordKind<Held>;
  readonly target: RecordTarget<Held>;
  readonly row: string;
  readonly held: HeldText | undefined;
  readonly refusals: ReadonlyMap<string, RefusedDraft>;
  readonly adding: Adding;
  readonly onChange: () => void;
  readonly onRefused: (
    changes: readonly (readonly [RecordFieldName, RefusedDraft | undefined])[],
  ) => void;
};

type FocusRequest =
  | { readonly kind: 'row'; readonly recordId: string }
  | { readonly kind: 'written'; readonly recordId: string }
  | {
      readonly kind: 'unlinked';
      readonly index: number;
      readonly body: Element | null | undefined;
      readonly scrolled: number;
    };

/**
 * Edits records of one kind linked to a threat, an element or the model.
 * What adds is elsewhere, so the group has no controls of its own to add
 * with, only the one field that finds a record or writes one while `adding`
 * is open, and it is left off while that is closed and it holds nothing.
 * Open rows stay open while mounted, and one with a link left unsaved on it
 * under `row`, the key of the row of words that adds here, mounts open.
 * Returning rows regain their old slots.
 * While the open file's format does not keep the kind as designed, the group
 * finds no existing record and says so: a mitigation written there has no
 * title or status of its own, its status the one the format reads back from
 * the threat's. A mitigation that already holds another status shows its
 * status, offering that one and the one the format reads back, so it can be
 * kept or cleared.
 */
export function RecordGroup<Held extends ThreatRecord>({
  kind,
  target,
  row,
  held,
  refusals,
  adding,
  onChange,
  onRefused,
}: RecordGroupProps<Held>) {
  const all = useModelStore((state) => kind.held(state.present));
  const threats = useModelStore((state) => state.present.threats);
  const feature =
    kind.noun === 'mitigation' ? 'mitigation-records' : 'assumptions';
  const designed = useKeeps(feature);
  const translator = useTranslator();
  const { t } = translator;
  const records = all.filter(target.holds);
  const linkable = linkableRecords(kind, all, target, threats, translator);
  const group = useRef<HTMLFieldSetElement>(null);
  const unadded = useUnaddedText();
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => {
    const heldField = recordFieldIn(held?.field, kind.noun);
    return new Set([
      ...(heldField === undefined ? [] : [heldField.recordId]),
      ...recordsWithText(
        unadded,
        row,
        kind.noun,
        modelStore.getState().present,
      ),
    ]);
  });
  const [added, setAdded] = useState<ReadonlySet<string>>(() => new Set());
  const focus = useRef<FocusRequest | undefined>(undefined);
  const rows = useShownOrder(records);
  const shown = new Set<string>(rows.map(({ id }) => id));
  const refused = new Set(
    [...refusals.keys()].flatMap(
      (field) => recordFieldIn(field, kind.noun)?.recordId ?? [],
    ),
  );
  const stale = [...refusals.keys(), held?.field ?? '']
    .filter((field) => isRecordField(field, kind.noun))
    .find(
      (field) => !shown.has(recordFieldIn(field, kind.noun)?.recordId ?? field),
    );

  useEffect(() => {
    if (stale !== undefined) {
      onRefused([[stale, undefined]]);
    }
  }, [stale, onRefused]);

  useLayoutEffect(() => {
    const request = focus.current;
    if (request?.kind === 'unlinked' && request.body) {
      request.body.scrollTop = request.scrolled;
    }
  });

  useEffect(() => {
    const request = focus.current;
    focus.current = undefined;
    const control =
      request === undefined ? undefined : focusTarget(group.current, request);
    if (request?.kind === 'unlinked' && !control) {
      adding.home();
    } else if (request?.kind === 'unlinked') {
      control?.focus({ preventScroll: true });
      control?.scrollIntoView({ block: 'nearest' });
    } else {
      control?.focus();
    }
  });
  const tracked = useFocusHome(group, adding.home, 'recordRow');

  const commit =
    (record: Held, part: RecordPart) =>
    (text: string): void => {
      const next = editedRecord(kind, record, part, text);
      if (next !== undefined) {
        dispatch(kind.replace(next));
      }
    };

  const toggle = (record: Held): void => {
    if (opened.has(record.id) && refused.has(record.id)) {
      return;
    }
    setOpened((current) =>
      current.has(record.id)
        ? new Set([...current].filter((id) => id !== record.id))
        : withId(current, record.id),
    );
  };

  const unlink = (record: Held, index: number): void => {
    const body = group.current?.closest(`.${styles.body}`);
    focus.current = {
      kind: 'unlinked',
      index,
      body,
      scrolled: body?.scrollTop ?? 0,
    };
    dispatch(target.unlink(record));
    const kept = kind
      .held(modelStore.getState().present)
      .some(({ id }) => id === record.id);
    const { nounMessage } = kind;
    announce((speak) => {
      const named = speak('canvas.record-named', {
        kind: speak(nounMessage),
        label: excerpt(recordLabel(kind, record, speak), recordQuoteLength),
      });
      return kept
        ? speak('canvas.record-unlinked', { record: named })
        : speak('canvas.record-removed', { record: named });
    });
  };

  const link = (id: string): void => {
    const picked = linkable.find(({ record }) => record.id === id)?.record;
    if (picked === undefined) {
      return;
    }
    dispatch(target.link(picked));
    focus.current = { kind: 'row', recordId: picked.id };
  };

  const write = (text: string): void => {
    const attached = target.attach(kind.fresh());
    const record = kind.withText(
      designed ? attached : kind.inferred(attached, threats),
      designed ? kind.parts[0] : 'prose',
      text,
    );
    dispatch(kind.add(record));
    if (
      !kind
        .held(modelStore.getState().present)
        .some(({ id }) => id === record.id)
    ) {
      return;
    }
    setOpened((current) => withId(current, record.id));
    setAdded((current) => withId(current, record.id));
    focus.current = { kind: 'written', recordId: record.id };
    const number = records.length + 1;
    const { addedSaid } = kind;
    announce((speak) => speak(addedSaid, { number }));
    adding.onClose();
  };

  const statusesOf = (record: Held): readonly Held['status'][] => {
    if (designed) {
      return kind.statuses;
    }
    const inferred = kind.inferred(record, threats).status;
    return record.status === inferred
      ? []
      : kind.statuses.filter(
          (status) => status === inferred || status === record.status,
        );
  };

  if (!adding.open && records.length === 0) {
    return null;
  }

  return (
    <fieldset className={styles.records} ref={group}>
      <legend>
        {t(target.heading)}{' '}
        <span className={styles.count}>{records.length}</span>
      </legend>
      <div className={styles.recordBody} {...tracked}>
        {rows.map((record, index) => (
          <RecordRow
            added={added.has(record.id)}
            elsewhere={target.elsewhere(record, threats, translator)}
            designed={designed}
            statuses={statusesOf(record)}
            elsewhereCounted={target.elsewhereCounted(
              record,
              threats,
              translator,
            )}
            held={held}
            key={record.id}
            kind={kind}
            name={t('fields.record-name', {
              kind: t(kind.title),
              number: index + 1,
            })}
            open={opened.has(record.id)}
            position={index + 1}
            onChange={onChange}
            onCommit={(part) => commit(record, part)}
            onRefused={(field, refusal) => {
              onRefused([[recordFieldName(field), refusal]]);
            }}
            onStatus={(status) => {
              dispatch(kind.setStatus(record, status));
            }}
            linksPlace={{
              row,
              record: { kind: kind.noun, id: record.id },
              linksIn: (model) => {
                const stored = kind
                  .held(model)
                  .find((one) => one.id === record.id && target.holds(one));
                return stored === undefined ? undefined : linksOf(stored);
              },
            }}
            onLinks={(links) => {
              dispatch(kind.replace(withLinks(record, links)));
            }}
            onRemove={() => {
              unlink(record, index);
            }}
            onToggle={() => {
              toggle(record);
            }}
            record={record}
          />
        ))}
        {records.length > 0 && (
          <NotKept
            features={
              kind.noun === 'mitigation' ? [feature, 'links'] : [feature]
            }
          />
        )}
        {adding.open && (
          <RecordFinder
            choices={
              designed
                ? linkable.map(({ record, text }) => ({
                    id: record.id,
                    text,
                    whole: recordWhole(record),
                  }))
                : []
            }
            noun={kind.noun}
            onClose={() => {
              adding.onClose();
              adding.home();
            }}
            onPick={(id) => {
              link(id);
              adding.onClose();
            }}
            onUnadded={adding.onUnadded}
            onWrite={write}
            unadded={adding.unadded}
          />
        )}
      </div>
    </fieldset>
  );
}

function focusTarget(
  group: HTMLFieldSetElement | null,
  focus: FocusRequest,
): HTMLElement | null | undefined {
  if (focus.kind === 'written') {
    const row = markedWithin(group, 'recordRow', focus.recordId);
    return (
      [
        ...(row?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
          'input, textarea',
        ) ?? []),
      ].find(({ value }) => value === '') ??
      row?.querySelector<HTMLElement>('[data-record-toggle]')
    );
  }
  if (focus.kind === 'row') {
    return markedWithin(
      group,
      'recordRow',
      focus.recordId,
    )?.querySelector<HTMLElement>('[data-record-toggle]');
  }
  const rows = [
    ...(group?.querySelectorAll<HTMLElement>(marked.recordRow) ?? []),
  ];
  const row =
    rows.at(focus.index) ??
    (focus.index > 0 ? rows.at(focus.index - 1) : undefined);
  return (
    row?.querySelector<HTMLElement>('[data-unlink-record]') ??
    row?.querySelector<HTMLElement>('[data-record-toggle]')
  );
}

function withId(ids: ReadonlySet<string>, id: string): ReadonlySet<string> {
  return ids.has(id) ? ids : new Set([...ids, id]);
}
