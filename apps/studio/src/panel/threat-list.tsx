import {
  elementsById,
  type Element,
  type ElementId,
  type Threat,
  type ThreatId,
} from '@saerskriven/model';
import { Accordion } from 'radix-ui';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  announce,
  announceRefusal,
  resetAnnouncements,
} from '../canvas/announcements.js';
import { useTranslator } from '../messages/locale.js';
import { Action } from '../store/actions.js';
import { elementById } from '../store/selectors.js';
import type { State } from '../store/state.js';
import {
  changedModel,
  dispatch,
  modelStore,
  useModelStore,
} from '../store/store.js';
import { inReviewOrder } from '../ui/review-order.js';
import { refusedFieldSelector } from '../ui/text-field.js';
import {
  forgetTextIn,
  holdsTextIn,
  useUnaddedText,
  wordsKey,
  type Adding,
} from './adding.js';
import { marked, markedWithin } from './marked.js';
import {
  arrivingThreat,
  historyFocusHandler,
  modelListHandler,
  settleArrivingThreat,
  type ListFocus,
  type ThreatRequest,
} from './panel-focus.js';
import { RecordFinder } from './record-finder.js';
import type { RefusedField } from './refusals.js';
import { useShownOrder } from './shown-order.js';
import { ThreatEditor, type EditorFocus } from './threat-editor.js';
import styles from './threat-panel.module.css';
import { useThreatScroll, type ThreatScroll } from './threat-scroll.js';
import {
  offeredThreats,
  attachedThreats,
  attachSaid,
  detachSaid,
  freshThreat,
  modelThreats,
  nextNumber,
  registeredThreats,
  removedSaid,
  threatAfterDeleting,
  threatCommitter,
} from './threats.js';

type PanelFocus = { readonly kind: EditorFocus; readonly threatId: ThreatId };

/** A refused draft retained by the overlay for one threat list. */
export type HeldDraft = RefusedField & { readonly threatId: ThreatId };

/** Retained refusals use an element's id or `undefined` for the global editor. */
export type HeldDrafts = Map<ElementId | undefined, HeldDraft>;

/** The threat left open on each element, which is open again when the element is shown next. */
export type OpenThreats = Map<ElementId, ThreatId>;

type ListControls = {
  readonly held: HeldDraft | undefined;
  readonly attach: (threatId: ThreatId, on: Element) => boolean;
  readonly open: (threatId: ThreatId, focus: EditorFocus) => void;
  readonly focus: (on: ListFocus) => boolean;
};

/** The element or, for none, the model whose threats these are, and what adds to them, which receives focus after the last one leaves. */
export type ThreatListProps = {
  readonly element: Element | undefined;
  readonly drafts: HeldDrafts;
  readonly reading?: OpenThreats;
  readonly adding: Adding;
};

/**
 * Edits contextual threats or a Register choice while retaining refused
 * drafts. It mounts with the threat open that holds one, that `reading` names,
 * or that was left holding text to add. Folding a threat drops that text,
 * where opening another in its place does not.
 */
export function ThreatList({
  element,
  drafts,
  reading,
  adding,
}: ThreatListProps) {
  const on = element?.id;
  const { home } = adding;
  const listed = element === undefined ? registeredThreats : attachedThreats;
  const contextual = element === undefined ? modelThreats : attachedThreats;
  const threats = useModelStore(useShallow(listed));
  const context = useModelStore(useShallow(contextual));
  const { t } = useTranslator();
  const shown = useShownOrder(inReviewOrder(context));
  const opened = drafts.get(on);
  const [arrival] = useState(() => {
    const asked = element === undefined ? arrivingThreat() : undefined;
    return heldOnAnother(opened, asked?.threatId) ? undefined : asked;
  });
  const unadded = useUnaddedText();
  const [resumed] = useState(() => {
    if (opened !== undefined || arrival !== undefined) {
      return opened?.threatId;
    }
    const left = on === undefined ? undefined : reading?.get(on);
    return (
      threats.find(({ id }) => id === left) ??
      threats.find(({ id }) =>
        holdsTextIn(
          unadded,
          wordsKey.threat(on, id),
          modelStore.getState().present,
        ),
      )
    )?.id;
  });
  const [expanded, setExpanded] = useState<string>(
    resumed ?? arrival?.threatId ?? '',
  );
  const [chosen, setChosen] = useState<ThreatId | undefined>(
    arrival?.threatId ??
      (context.some(({ id }) => id === resumed) ? undefined : resumed),
  );
  const show = useCallback((threatId: ThreatId | '') => {
    setExpanded(threatId);
    if (threatId !== '') {
      setChosen((previous) => (previous === undefined ? undefined : threatId));
    }
  }, []);
  const choose = useCallback((threatId: ThreatId) => {
    setChosen(threatId);
    setExpanded(threatId);
  }, []);
  const editing = threats.find(({ id }) => id === expanded);
  const drawn =
    element !== undefined
      ? shown
      : chosen !== undefined
        ? threats.filter((threat) => threat.id === chosen)
        : editing !== undefined && !context.some(({ id }) => id === editing.id)
          ? [...shown, editing]
          : shown;
  const [focus, setFocus] = useState<PanelFocus | undefined>(undefined);
  const [draft, setDraft] = useState<HeldDraft | undefined>(opened);
  const list = useRef<HTMLDivElement>(null);
  const scroll = useThreatScroll(list);
  const held = threats.some((threat) => threat.id === draft?.threatId)
    ? draft
    : undefined;
  const focused = useCallback(() => {
    setFocus(undefined);
  }, []);

  if (draft !== undefined && held === undefined) {
    setDraft(undefined);
  }

  useEffect(() => {
    if (draft === undefined) {
      drafts.delete(on);
    } else {
      drafts.set(on, draft);
    }
  }, [draft, drafts, on]);

  useEffect(() => {
    if (on === undefined) {
      return;
    }
    const open = threats.find(({ id }) => id === expanded);
    if (open === undefined) {
      reading?.delete(on);
    } else {
      reading?.set(on, open.id);
    }
  }, [expanded, on, reading, threats]);

  useEffect(() => {
    if (on !== undefined && resumed !== undefined) {
      scroll.land(resumed);
    }
  }, [on, resumed, scroll]);

  const restore = useCallback(
    (threatId: ThreatId) => {
      if (heldOnAnother(held, threatId)) {
        return;
      }
      show(threatId);
      scroll.land(threatId);
      setFocus({ kind: 'title', threatId });
    },
    [held, scroll, show],
  );

  const focusOn = useCallback(
    (where: ListFocus): boolean => {
      const target =
        (where === 'refusal'
          ? list.current?.querySelector<HTMLElement>(refusedFieldSelector)
          : undefined) ??
        markedWithin(
          list.current,
          'threatItem',
          expanded,
        )?.querySelector<HTMLElement>(`.${styles.disclosure}`);
      if (
        target !== undefined &&
        target !== null &&
        target.closest('[hidden]') === null
      ) {
        target.focus();
        return true;
      }
      return false;
    },
    [expanded],
  );

  useHistoryFocus(adding, listed, restore);

  useRequestedThreats({
    listsModel: element === undefined,
    arrival,
    held,
    expanded,
    list,
    scroll,
    show: choose,
    focus: focusOn,
  });

  const open = (threatId: ThreatId, kind: EditorFocus): void => {
    show(threatId);
    scroll.land(threatId);
    setFocus({ kind, threatId });
  };

  const leave = (threatId: ThreatId): void => {
    const next =
      threatAfterDeleting(shown, threatId) ??
      shown.find(({ id }) => id !== threatId)?.id;
    setDraft(undefined);
    if (element === undefined) {
      setExpanded('');
      setChosen(undefined);
    }
    if (next === undefined) {
      home();
    } else {
      setFocus({ kind: 'disclosure', threatId: next });
    }
  };

  const remove = (threat: Threat): void => {
    dispatch(Action.RemoveThreat({ threatId: threat.id }));
    leave(threat.id);
    const deleted = threat.number;
    announce((speak) => speak('canvas.threat-deleted', { number: deleted }));
  };

  const detach =
    (threat: Threat) =>
    (elementId: ElementId): void => {
      const detached = elementById(modelStore.getState(), elementId);
      dispatch(Action.DetachThreat({ threatId: threat.id, elementId }));
      const kept = threatIn(threat.id);
      const said = detachSaid(threat, detached, kept, presentElements());
      if (said !== undefined) {
        announce(said);
      }
      if (
        kept === undefined ||
        (on !== undefined && !kept.elements.includes(on))
      ) {
        leave(threat.id);
      }
    };

  const linkToModel =
    (threat: Threat) =>
    (applies: boolean): void => {
      const threatId = threat.id;
      const changed = changedModel(
        applies
          ? Action.LinkThreatToModel({ threatId })
          : Action.UnlinkThreatFromModel({ threatId }),
      );
      if (changed && threatIn(threatId) === undefined) {
        announce(removedSaid(threat));
        leave(threatId);
      }
    };

  const refused =
    (threat: Threat) =>
    (refusal: RefusedField | undefined): void => {
      const heldText =
        draft?.threatId === threat.id && draft.field === refusal?.field
          ? draft.text
          : undefined;
      const next =
        refusal === undefined ? undefined : { threatId: threat.id, ...refusal };
      setDraft(next);
      if (next === undefined) {
        drafts.delete(on);
      } else {
        drafts.set(on, next);
      }
      announceRefusal(refusal, heldText);
    };

  const expand = (value: string): void => {
    if (heldOnAnother(held, value)) {
      return;
    }
    if (value !== expanded) {
      resetAnnouncements();
      if (value === '') {
        scroll.keep(expanded);
        forgetTextIn(unadded, wordsKey.threat(on, expanded));
      } else {
        scroll.land(value);
      }
    }
    show(threats.find((threat) => threat.id === value)?.id ?? '');
  };

  const chosenAlone = chosen !== undefined;

  return (
    <>
      {drawn.length === 0 ? (
        element !== undefined &&
        !adding.open && (
          <p className={styles.instruction}>{t('panel.no-threats')}</p>
        )
      ) : (
        <>
          {element === undefined && !chosenAlone && (
            <h3 className={styles.groupHeading}>{t('panel.model-threats')}</h3>
          )}
          <Accordion.Root
            className={styles.list}
            collapsible
            onBlur={scroll.leave}
            onFocus={scroll.follow}
            onKeyDown={scroll.tab}
            onPointerDown={scroll.press}
            onValueChange={expand}
            ref={list}
            type="single"
            value={expanded}
          >
            {drawn.map((threat) => (
              <ThreatEditor
                focus={focusIn(focus, threat)}
                held={held?.threatId === threat.id ? held : undefined}
                key={threat.id}
                onAttach={(elementId) => {
                  const target = elementById(modelStore.getState(), elementId);
                  if (target !== undefined) {
                    attach(threat.id, target);
                  }
                }}
                onChange={resetAnnouncements}
                onCommit={threatCommitter(dispatch, threat)}
                onDelete={() => {
                  remove(threat);
                }}
                onDetach={detach(threat)}
                onFocused={focused}
                onModelLink={linkToModel(threat)}
                onRefusal={refused(threat)}
                on={on}
                threat={threat}
              />
            ))}
          </Accordion.Root>
        </>
      )}
      {adding.open && (
        <AddThreat
          adding={adding}
          element={element}
          list={{ held, attach, open, focus: focusOn }}
        />
      )}
    </>
  );
}

function AddThreat({
  element,
  list,
  adding,
}: {
  readonly element: Element | undefined;
  readonly list: ListControls;
  readonly adding: Adding;
}) {
  const number = useModelStore(nextNumber);
  const registered = useModelStore((state) => state.present.threats);
  const translator = useTranslator();
  const { t } = translator;

  const pick = (threatId: ThreatId): void => {
    if (heldOnAnother(list.held, threatId)) {
      list.focus('refusal');
      return;
    }
    const put =
      element === undefined
        ? applyToModel(threatId)
        : list.attach(threatId, element);
    if (put) {
      adding.onClose();
      list.open(threatId, 'disclosure');
    }
  };

  const write = (title: string): void => {
    const threat = { ...freshThreat(number, element?.id, t), title };
    if (heldOnAnother(list.held, threat.id)) {
      list.focus('refusal');
      return;
    }
    dispatch(Action.AddThreat({ threat }));
    if (threatIn(threat.id) !== undefined) {
      adding.onClose();
      list.open(threat.id, 'description');
    }
  };

  return (
    <RecordFinder
      choices={offeredThreats(registered, element?.id, translator)}
      noun="threat"
      onClose={() => {
        adding.onClose();
        adding.home();
      }}
      onPick={pick}
      onUnadded={adding.onUnadded}
      onWrite={write}
      unadded={adding.unadded}
    />
  );
}

function applyToModel(threatId: ThreatId): boolean {
  return changedModel(Action.LinkThreatToModel({ threatId }));
}

function attach(threatId: ThreatId, target: Element): boolean {
  dispatch(Action.AttachThreat({ threatId, elementId: target.id }));
  const attached = threatIn(threatId);
  if (attached?.elements.includes(target.id) !== true) {
    return false;
  }
  announce(attachSaid(attached, target, presentElements()));
  return true;
}

function threatIn(threatId: ThreatId): Threat | undefined {
  return modelStore
    .getState()
    .present.threats.find((threat) => threat.id === threatId);
}

function presentElements(): ReadonlyMap<ElementId, Element> {
  return elementsById(modelStore.getState().present.elements);
}

function focusIn(
  focus: PanelFocus | undefined,
  threat: Threat,
): EditorFocus | undefined {
  return focus?.threatId === threat.id ? focus.kind : undefined;
}

function heldOnAnother(
  held: HeldDraft | undefined,
  threatId: string | undefined,
): boolean {
  return held !== undefined && held.threatId !== threatId;
}

type RequestedThreats = {
  readonly listsModel: boolean;
  readonly arrival: ThreatRequest | undefined;
  readonly held: HeldDraft | undefined;
  readonly expanded: string;
  readonly list: RefObject<HTMLElement | null>;
  readonly scroll: ThreatScroll;
  readonly show: (threatId: ThreatId) => void;
  readonly focus: (on: ListFocus) => boolean;
};

function useRequestedThreats({
  listsModel,
  arrival,
  held,
  expanded,
  list,
  scroll,
  show,
  focus,
}: RequestedThreats): void {
  const answered = useRef(false);

  useEffect(() => {
    if (!listsModel) {
      return;
    }
    settleArrivingThreat();
    if (arrival === undefined) {
      return;
    }
    scroll.land(arrival.threatId);
    if (!answered.current) {
      answered.current = true;
      arrival.opened();
    }
  }, [arrival, listsModel, scroll]);

  useEffect(() => {
    if (!listsModel) {
      return undefined;
    }
    return modelListHandler({
      open: ({ threatId, opened }) => {
        if (heldOnAnother(held, threatId)) {
          return;
        }
        show(threatId);
        scroll.land(threatId);
        opened();
      },
      focus,
      hidden: (threatId) => {
        const drawn = list.current;
        if (drawn === null || getComputedStyle(drawn).visibility !== 'hidden') {
          return undefined;
        }
        if (heldOnAnother(held, threatId)) {
          return 'refused';
        }
        return threatId === expanded ? 'opened' : undefined;
      },
    });
  }, [expanded, focus, held, list, listsModel, scroll, show]);
}

function useHistoryFocus(
  { home, atHome }: Adding,
  listed: (state: State) => readonly Threat[],
  restore: (threatId: ThreatId) => void,
): void {
  const undone = useRef<ThreatId | undefined>(undefined);
  const toHome = useRef(false);

  useEffect(() => {
    if (toHome.current) {
      toHome.current = false;
      home();
    }
  });

  useEffect(
    () =>
      historyFocusHandler(() => {
        const active = document.activeElement;
        const item = active?.closest<HTMLElement>(marked.threatItem)?.dataset[
          'threatItem'
        ];
        const holder = listed(modelStore.getState()).find(
          ({ id }) => id === item,
        );
        const onHome = atHome();
        return () => {
          const present = listed(modelStore.getState());
          const restored = present.find(({ id }) => id === undone.current);
          if (
            holder !== undefined &&
            !present.some(({ id }) => id === holder.id)
          ) {
            undone.current = holder.id;
            toHome.current = true;
          } else if (restored !== undefined) {
            undone.current = undefined;
            if (onHome) {
              restore(restored.id);
            }
          }
        };
      }),
    [atHome, listed, restore],
  );
}
