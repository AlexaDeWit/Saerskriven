import {
  elementsById,
  flowEnds,
  isEmptyName,
  type Element,
  type ElementId,
} from '@saerskriven/model';
import { CheckIcon } from '@radix-ui/react-icons';
import { useReactFlow, useReactFlowStoreApi } from '@xyflow/react';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { closingOn } from '../commands/binding.js';
import { useKeeps } from '../files/capabilities.js';
import { NotKept } from '../files/not-kept.js';
import type { StudioTranslator } from '../messages/catalogues.js';
import { diagramTitle } from '../messages/diagram-title.js';
import { kindMessages } from '../messages/enum-labels.js';
import { useTranslator } from '../messages/locale.js';
import { distinctTexts } from '../panel/distinct-labels.js';
import { labelledElement } from '../panel/threats.js';
import { activeDiagram, activeDiagramId } from '../store/selectors.js';
import { useModelStore } from '../store/store.js';
import { FilterField } from '../ui/filter-field.js';
import { filteredList, moveInList, typeInFilter } from '../ui/filtered-list.js';
import { closestFirst } from '../ui/fuzzy-search.js';
import { optionName } from '../ui/option-text.js';
import { VisuallyHidden } from '../ui/visually-hidden.js';
import {
  addExisting,
  cancelAddExisting,
  closeAddExisting,
  connectingFlows,
  existingEntries,
  focusAddExisting,
  usePickerMode,
  type ExistingEntry,
} from './add-existing.js';
import { spokenElement } from './announcements.js';
import { focusElement } from './edits.js';
import { mergeEntries, mergeInto } from './merge-into.js';
import { flowEndsText } from './names.js';
import styles from './add-existing-picker.module.css';

/**
 * The picker under the chrome card, mounted only while it is open. Each entry
 * is one box naming an element and the diagrams it is on, and the box is the
 * control: a click anywhere on it, or Space or Enter, picks it, and a picked
 * box carries a check beside the element's name. For Add existing element each
 * box is a toggle button for an element the diagram on screen does not place,
 * or after them for a flow it leaves out between two it does, which the same
 * again puts back, and Add places the ones picked at the centre of the view, a
 * flow where its ends are. While flows connect the elements picked, one more
 * box under the list, picked from the start, says how many and whether they
 * come too. For Merge an element into this one each box is filled by a native
 * radio button, for every other element of the kind of the one kept, so the
 * arrow keys choose as they move, and Merge merges the one picked into it,
 * focus going to the element kept even where the merge is refused. While the
 * open file's format does not keep an element on several diagrams, Merge lists
 * only the elements whose merge keeps it on one, and one line names what is
 * left out beside Convert. Each list is a group the picker's heading names, and
 * one Tab stop, under a filter that lists the boxes matching what is typed, the
 * closest first. The boxes picked when the filter last changed stay listed
 * after those, so a pick is never out of the list, and one put back stays under
 * the focus. The picker goes away when another diagram is shown. Escape and
 * Cancel put either away and hand focus back.
 */
export function AddExistingPicker() {
  const mode = usePickerMode();
  if (mode === undefined) {
    return null;
  }
  return mode.kind === 'add' ? (
    <AddPicker />
  ) : (
    <MergePicker into={mode.into} key={mode.into} />
  );
}

const cancelOnEscape = closingOn('close-add-existing', cancelAddExisting);

function AddPicker() {
  const model = useModelStore((state) => state.present);
  const diagram = useModelStore(activeDiagram);
  const flow = useReactFlow();
  const { viewportStore } = useReactFlowStoreApi();
  const [picked, setPicked] = useState<ReadonlySet<ElementId>>(() => new Set());
  const [reached, setReached] = useState<ElementId | undefined>(undefined);
  const [withFlows, setWithFlows] = useState(true);
  const headingId = useId();
  const { t } = useTranslator();

  const entries = listedEntries(
    diagram === undefined ? [] : existingEntries(model, diagram.id),
    elementsById(model.elements),
    t,
  );
  const chosen = entries.map(({ id }) => id).filter((id) => picked.has(id));
  const flows =
    diagram === undefined
      ? 0
      : connectingFlows(model, diagram.id, chosen).length;
  const { shown, field } = useEntryFilter(entries, picked);
  const tabStop = shown.some(({ id }) => id === reached)
    ? reached
    : shown.at(0)?.id;

  const toggle = (id: ElementId): void => {
    setPicked((held) => {
      const next = new Set(held);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  };

  const add = (): void => {
    if (chosen.length === 0) {
      return;
    }
    const { x, y, zoom } = flow.getViewport();
    const { width, height } = viewportStore.getState();
    closeAddExisting();
    addExisting(
      chosen,
      {
        x: (width / 2 - x) / zoom,
        y: (height / 2 - y) / zoom,
      },
      withFlows,
    );
  };

  return (
    <PickerFrame
      action={
        chosen.length === 0
          ? t('panel.add')
          : t('tools.add-picked', { count: chosen.length })
      }
      heading={t('commands.label-add-existing')}
      headingId={headingId}
      onAction={add}
      ready={chosen.length > 0}
      unready={t('tools.pick-existing-first')}
    >
      {entries.length === 0 ? (
        <p className={styles.none}>
          {t('canvas.nothing-to-add', {
            diagram: diagramTitle(diagram?.title ?? '', t),
          })}
        </p>
      ) : (
        <EntryGroup filter={field} headingId={headingId}>
          {shown.map((entry) => (
            <ToggleEntry
              entry={entry}
              key={entry.id}
              onReach={setReached}
              onToggle={toggle}
              pressed={picked.has(entry.id)}
              reached={entry.id === tabStop}
            />
          ))}
        </EntryGroup>
      )}
      {flows > 0 && (
        <button
          aria-pressed={withFlows}
          className={styles.entry}
          onClick={() => {
            setWithFlows((held) => !held);
          }}
          type="button"
        >
          <span className={styles.title}>
            {t('tools.bring-flows', { count: flows })}
            {withFlows && (
              <CheckIcon aria-hidden="true" className={styles.check} />
            )}
          </span>
        </button>
      )}
    </PickerFrame>
  );
}

function MergePicker({ into }: { readonly into: ElementId }) {
  const model = useModelStore((state) => state.present);
  const [chosen, setChosen] = useState<ElementId | undefined>(undefined);
  const headingId = useId();
  const group = useId();
  const { t } = useTranslator();

  const sharing = useKeeps('shared-elements');
  const kept = model.elements.find(({ id }) => id === into);
  const entries = mergeEntries(model, into, sharing);
  const leftOut = mergeEntries(model, into).length > entries.length;
  const listed = listedEntries(entries, elementsById(model.elements), t);
  const picked = listed.find(({ id }) => id === chosen)?.id;
  const { shown: offered, field } = useEntryFilter(
    listed,
    new Set(picked === undefined ? [] : [picked]),
  );

  const merge = (): void => {
    if (picked === undefined) {
      return;
    }
    closeAddExisting();
    if (!mergeInto(picked, into)) {
      focusElement(into);
    }
  };

  return (
    <PickerFrame
      action={t('tools.merge')}
      heading={t('tools.merge-into', {
        name: kept === undefined ? '' : spokenElement(t, kept),
      })}
      headingId={headingId}
      onAction={merge}
      ready={picked !== undefined}
      unready={t('tools.pick-merge-first')}
    >
      {leftOut && <NotKept features={['shared-elements']} />}
      {entries.length === 0 ? (
        leftOut ? null : (
          <p className={styles.none}>{t('tools.nothing-to-merge')}</p>
        )
      ) : (
        <EntryGroup filter={field} headingId={headingId}>
          {offered.map((entry) => (
            <RadioEntry
              checked={entry.id === picked}
              entry={entry}
              group={group}
              key={entry.id}
              onChoose={setChosen}
            />
          ))}
        </EntryGroup>
      )}
    </PickerFrame>
  );
}

function PickerFrame({
  action,
  children,
  heading,
  headingId,
  onAction,
  ready,
  unready,
}: {
  readonly action: string;
  readonly children: ReactNode;
  readonly heading: string;
  readonly headingId: string;
  readonly onAction: () => void;
  readonly ready: boolean;
  readonly unready: string;
}) {
  const shown = useModelStore(activeDiagramId);
  const [openedOn] = useState(shown);
  const reasonId = useId();
  const { t } = useTranslator();

  useEffect(() => {
    focusAddExisting();
  }, []);
  useEffect(() => {
    if (shown !== openedOn) {
      closeAddExisting();
    }
  }, [shown, openedOn]);

  return (
    <section
      aria-labelledby={headingId}
      className={styles.picker}
      data-add-existing=""
      onKeyDownCapture={cancelOnEscape}
    >
      <h2 className={styles.heading} id={headingId}>
        {heading}
      </h2>
      {children}
      <div className={styles.actions}>
        <button
          aria-describedby={ready ? undefined : reasonId}
          aria-disabled={!ready}
          className={styles.action}
          onClick={onAction}
          type="button"
        >
          {action}
        </button>
        <button
          className={styles.action}
          onClick={cancelAddExisting}
          type="button"
        >
          {t('tools.cancel')}
        </button>
      </div>
      {!ready && <VisuallyHidden id={reasonId}>{unready}</VisuallyHidden>}
    </section>
  );
}

type ListedEntry = {
  readonly id: ElementId;
  readonly name: string;
  readonly detail: string;
};

function listedEntries(
  entries: readonly ExistingEntry[],
  elements: ReadonlyMap<ElementId, Element>,
  t: StudioTranslator['t'],
): readonly ListedEntry[] {
  return distinctTexts(
    entries.map(({ element, diagrams }) => ({
      ...labelledElement(element, elements, t),
      detail: t('tools.existing-detail', {
        what:
          element.kind === 'flow' && !isEmptyName(element.name)
            ? flowEndsText(flowEnds(element, elements), t)
            : t(kindMessages[element.kind]),
        diagrams: diagrams.map(({ title }) => diagramTitle(title, t)),
      }),
    })),
  ).map(([{ id, detail }, text]) => ({ id, name: optionName(text), detail }));
}

function useEntryFilter(
  entries: readonly ListedEntry[],
  picked: ReadonlySet<ElementId>,
): {
  readonly shown: readonly ListedEntry[];
  readonly field: ReactNode;
} {
  const [{ query, held }, setFilter] = useState<{
    readonly query: string;
    readonly held: ReadonlySet<ElementId>;
  }>(() => ({ query: '', held: new Set() }));
  const matches = closestFirst(entries, query, (entry) => entry);
  const matching = new Set(matches.map(({ id }) => id));
  return {
    shown: [
      ...matches,
      ...entries.filter(({ id }) => held.has(id) && !matching.has(id)),
    ],
    field: (
      <FilterField
        matches={matches.length}
        onChange={(next) => {
          setFilter({ query: next, held: picked });
        }}
        query={query}
      />
    ),
  };
}

function EntryGroup({
  children,
  filter,
  headingId,
}: {
  readonly children: ReactNode;
  readonly filter: ReactNode;
  readonly headingId: string;
}) {
  return (
    <div {...filteredList.root} className={styles.filtered}>
      {filter}
      <fieldset aria-labelledby={headingId} className={styles.group}>
        <div className={styles.choices}>{children}</div>
      </fieldset>
    </div>
  );
}

function ToggleEntry({
  entry,
  onReach,
  onToggle,
  pressed,
  reached,
}: {
  readonly entry: ListedEntry;
  readonly onReach: (id: ElementId) => void;
  readonly onToggle: (id: ElementId) => void;
  readonly pressed: boolean;
  readonly reached: boolean;
}) {
  const nameId = useId();
  const detailId = useId();
  return (
    <button
      {...filteredList.item}
      aria-describedby={detailId}
      aria-labelledby={nameId}
      aria-pressed={pressed}
      className={styles.entry}
      onClick={() => {
        onToggle(entry.id);
      }}
      onFocus={() => {
        onReach(entry.id);
      }}
      onKeyDown={(event) => {
        moveInList(event);
        typeInFilter(event);
      }}
      tabIndex={reached ? 0 : -1}
      type="button"
    >
      <EntryLines
        detailId={detailId}
        entry={entry}
        nameId={nameId}
        picked={pressed}
      />
    </button>
  );
}

function RadioEntry({
  checked,
  entry,
  group,
  onChoose,
}: {
  readonly checked: boolean;
  readonly entry: ListedEntry;
  readonly group: string;
  readonly onChoose: (id: ElementId) => void;
}) {
  const nameId = useId();
  const detailId = useId();
  const choose = (): void => {
    onChoose(entry.id);
  };
  return (
    <label className={styles.entry}>
      <input
        {...filteredList.item}
        aria-describedby={detailId}
        aria-labelledby={nameId}
        checked={checked}
        className={styles.fill}
        name={group}
        onChange={choose}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            choose();
          }
          typeInFilter(event);
        }}
        type="radio"
      />
      <EntryLines
        detailId={detailId}
        entry={entry}
        nameId={nameId}
        picked={checked}
      />
    </label>
  );
}

function EntryLines({
  detailId,
  entry,
  nameId,
  picked,
}: {
  readonly detailId: string;
  readonly entry: ListedEntry;
  readonly nameId: string;
  readonly picked: boolean;
}) {
  return (
    <>
      <span className={styles.title}>
        <span id={nameId}>{entry.name}</span>
        {picked && <CheckIcon aria-hidden="true" className={styles.check} />}
      </span>
      <span className={styles.detail} id={detailId}>
        {entry.detail}
      </span>
    </>
  );
}
