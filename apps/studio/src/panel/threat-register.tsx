import { Cross1Icon } from '@radix-ui/react-icons';
import { isEmptyName, type ElementId, type Threat } from '@saerskriven/model';
import { Fragment, memo, useEffect, useId, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { announce } from '../canvas/announcements.js';
import { revealElement } from '../canvas/diagrams.js';
import { closingOn } from '../commands/binding.js';
import { describeContextualShortcuts } from '../commands/contextual-shortcuts.js';
import { hostPlatform } from '../commands/shortcuts.js';
import { useTranslator } from '../messages/locale.js';
import { Message } from '../messages/message.js';
import { elementsAndDiagrams } from '../store/selectors.js';
import { useModelStore } from '../store/store.js';
import { filteredList, moveInList } from '../ui/filtered-list.js';
import { listed } from '../ui/listed.js';
import { inReviewOrder } from '../ui/review-order.js';
import { VisuallyHidden } from '../ui/visually-hidden.js';
import { marked, markedWithin } from './marked.js';
import {
  filteredThreats,
  keepsAll,
  narrows,
  RegisterFilters,
  threatPlaces,
  type FoundRecord,
  type RegisterFilter,
} from './register-filters.js';
import { useShownOrder } from './shown-order.js';
import { SeverityChip, StatusMark } from './threat-marks.js';
import {
  carriedChoice,
  chooseInThreatRegister,
  closeThreatRegister,
  leaveThreatRegister,
  registerFocusHandler,
  useThreatRegisterOpen,
} from './threat-register-state.js';
import styles from './threat-register.module.css';
import { threatTitle, usedTags } from './threats.js';

/**
 * The global threat index, with rows opening individual editors and links
 * selecting diagram elements, each under the title of the threat on it. The
 * filters in its header keep the threats that match every one of them, and go
 * when it closes. A row Find reached through a mitigation or an assumption
 * names it. Up, Down, Home and End move between the titles, and Down goes
 * there from Find. At phone width a row folds, and its severity, status and
 * elements follow its title.
 */
export const ThreatRegister = memo(function ThreatRegister({
  cover,
}: {
  readonly cover: number;
}) {
  const open = useThreatRegisterOpen();
  return open ? <Register cover={cover} /> : null;
});

function Register({ cover }: { readonly cover: number }) {
  const model = useModelStore((state) => state.present);
  const { threats } = model;
  const tags = useModelStore(useShallow(usedTags));
  const { t } = useTranslator();
  const [asked, setAsked] = useState(keepsAll);
  const filter =
    asked.tag === undefined || tags.includes(asked.tag)
      ? asked
      : { ...asked, tag: undefined };
  const filtering = threats.length > 0 && narrows(filter);
  const { threats: kept, found } = filteredThreats(model, filter, t);
  const shown = useShownOrder(inReviewOrder(kept));
  const [chosen, setChosen] = useState(carriedChoice);
  const body = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const find = useRef<HTMLInputElement>(null);
  const headingId = useId();
  const keyboardDescriptionId = useId();

  useEffect(
    () =>
      registerFocusHandler(() => {
        const rows = body.current;
        const row =
          (chosen === undefined
            ? undefined
            : markedWithin(rows, 'registerRow', chosen)) ??
          rows?.querySelector<HTMLElement>(marked.registerRow) ??
          undefined;
        const target =
          row?.querySelector<HTMLElement>(`.${styles.choose}`) ?? close.current;
        target?.focus();
      }),
    [chosen],
  );

  const choose = (threat: Threat): void => {
    const { number } = threat;
    chooseInThreatRegister(threat.id, () => {
      setChosen(threat.id);
      announce((speak) =>
        speak('canvas.threat-opened-in-model-panel', { number }),
      );
    });
  };

  const applyFilter = (next: RegisterFilter): void => {
    setAsked(next);
    const count = filteredThreats(model, next, t).threats.length;
    announce((speak) => speak('panel.register-filter-shown', { count }));
  };

  return (
    <section
      aria-describedby={keyboardDescriptionId}
      aria-label={t('commands.label-threat-register')}
      className={styles.register}
      data-pane=""
      {...filteredList.root}
      onKeyDownCapture={closeOnEscape}
      style={{
        insetInlineEnd: `calc(max(var(--saer-panel-cover), ${String(cover)}px) + var(--saer-space-3))`,
      }}
    >
      <VisuallyHidden id={keyboardDescriptionId}>
        {describeContextualShortcuts(
          ['close-threat-register'],
          hostPlatform,
          t,
        )}
      </VisuallyHidden>
      <header className={styles.header}>
        <h2 className={styles.heading} id={headingId}>
          {t('commands.label-threat-register')}{' '}
          <span className={styles.count}>
            {filtering
              ? t('panel.register-count-filtered', {
                  shown: kept.length,
                  total: threats.length,
                })
              : threats.length}
          </span>
        </h2>
        {threats.length > 0 && (
          <RegisterFilters
            filter={filter}
            find={find}
            onChange={applyFilter}
            tags={tags}
          />
        )}
        <button
          aria-label={t('panel.close-register')}
          className={styles.close}
          onClick={() => {
            closeThreatRegister();
          }}
          ref={close}
          type="button"
        >
          <Cross1Icon aria-hidden="true" />
        </button>
      </header>
      <div className={styles.body} ref={body}>
        {shown.length === 0 ? (
          <div className={styles.empty}>
            <p>
              {filtering
                ? t('panel.register-no-match')
                : t('panel.no-model-threats')}
            </p>
            {filtering && (
              <button
                className={styles.clear}
                onClick={() => {
                  applyFilter(keepsAll);
                  find.current?.focus();
                }}
                type="button"
              >
                {t('panel.register-clear-filters')}
              </button>
            )}
          </div>
        ) : (
          <table aria-labelledby={headingId} className={styles.table}>
            <thead className={styles.columns}>
              <tr>
                <th scope="col">{t('panel.register-number')}</th>
                <th scope="col">{t('fields.title')}</th>
                <th scope="col">{t('fields.severity')}</th>
                <th scope="col">{t('fields.status')}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((threat) => (
                <RegisterRow
                  chosen={threat.id === chosen}
                  found={found.get(threat.id) ?? []}
                  key={threat.id}
                  onChoose={() => {
                    choose(threat);
                  }}
                  onFollow={followElement}
                  threat={threat}
                />
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

function followElement(elementId: ElementId): void {
  leaveThreatRegister();
  revealElement(elementId);
}

const closeOnEscape = closingOn('close-threat-register', closeThreatRegister);

function RegisterRow({
  threat,
  found,
  chosen,
  onChoose,
  onFollow,
}: {
  readonly threat: Threat;
  readonly found: readonly FoundRecord[];
  readonly chosen: boolean;
  readonly onChoose: () => void;
  readonly onFollow: (elementId: ElementId) => void;
}) {
  const model = useModelStore(useShallow(elementsAndDiagrams));
  const { t, locale } = useTranslator();
  const placed = threatPlaces(model, threat, t);

  return (
    <tr
      className={styles.row}
      data-chosen={chosen ? '' : undefined}
      data-live={threat.status === 'open' ? '' : undefined}
      data-register-row={threat.id}
    >
      <th className={styles.number} scope="row">
        {threat.number}
      </th>
      <td className={styles.named}>
        <button
          aria-current={chosen ? 'true' : undefined}
          {...filteredList.item}
          className={styles.choose}
          onClick={(event) => {
            event.currentTarget.focus();
            onChoose();
          }}
          onKeyDown={moveInList}
          type="button"
        >
          {isEmptyName(threat.title) ? (
            <span className={styles.untitled}>{threatTitle(threat, t)}</span>
          ) : (
            threat.title
          )}
        </button>
        <div className={styles.elements}>
          {placed.length === 0 ? (
            <span className={styles.none}>{t('panel.no-element')}</span>
          ) : (
            listed(placed, locale).map((part, index) => {
              const text = typeof part === 'string' ? part : part.label;
              const id = typeof part === 'string' ? undefined : part.id;
              return id === undefined ? (
                <Fragment key={index}>{text}</Fragment>
              ) : (
                <button
                  className={styles.link}
                  key={id}
                  onClick={() => {
                    onFollow(id);
                  }}
                  type="button"
                >
                  {text}
                </button>
              );
            })
          )}
        </div>
        <FoundLine found={found} />
      </td>
      <td className={styles.mark}>
        <SeverityChip headed severity={threat.severity} />
      </td>
      <td className={styles.mark}>
        <StatusMark headed status={threat.status} />
      </td>
    </tr>
  );
}

function FoundLine({ found }: { readonly found: readonly FoundRecord[] }) {
  const { t } = useTranslator();
  const first = found.at(0);
  return first === undefined ? null : (
    <div className={styles.found} data-found-record={first.id}>
      <span className={styles.foundRecord}>
        {first.headline === undefined ? (
          first.kind
        ) : (
          <Message
            id="panel.register-found"
            params={{
              kind: first.kind,
              record: (
                <span className={styles.foundHeadline} key="record">
                  {first.headline}
                </span>
              ),
            }}
          />
        )}
      </span>
      {found.length > 1 && (
        <>
          {' '}
          <span className={styles.foundMore}>
            {t('panel.register-found-more', { count: found.length - 1 })}
          </span>
        </>
      )}
    </div>
  );
}
