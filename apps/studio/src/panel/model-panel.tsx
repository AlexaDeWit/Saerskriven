import { ChevronRightIcon } from '@radix-ui/react-icons';
import { isEmptyName, type ModelMetadataChange } from '@saerskriven/model';
import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  announceRefusal,
  resetAnnouncements,
} from '../canvas/announcements.js';
import type { PaneCover } from '../canvas/viewport.js';
import { useKeeps } from '../files/capabilities.js';
import { NotKept } from '../files/not-kept.js';
import { statusMessages } from '../messages/enum-labels.js';
import { useTranslator } from '../messages/locale.js';
import { Action } from '../store/actions.js';
import { dispatch, useModelStore } from '../store/store.js';
import { statusesByLiveRisk } from '../ui/review-order.js';
import { ProseField } from '../ui/text-field.js';
import { AddWords, useAddingWords, wordsKey, type Addable } from './adding.js';
import { contributorLines, ModelPeople } from './model-people.js';
import { takeModelPanelFocus } from './panel-focus.js';
import { PanelFrame, PanelPage } from './panel-frame.js';
import { assumptionKind, modelTarget } from './records.js';
import { draftIn, useRefusals, type RefusedField } from './refusals.js';
import { ThreatList, type HeldDrafts } from './threat-list.js';
import styles from './threat-panel.module.css';
import { RecordGroup } from './threat-records.js';
import { openThreatRegister } from './threat-register-state.js';

type ModelPanelProps = {
  readonly held: RefusedField | undefined;
  readonly onHeld: (draft: RefusedField | undefined) => void;
  readonly drafts: HeldDrafts;
  readonly wide: boolean;
  readonly onToggleWidth: () => void;
  readonly onClose: () => void;
  readonly onCover?: (cover: PaneCover) => void;
};

/**
 * The model on one page, headed by its title, which is edited there: its
 * description, its owner and contributors where it names any, the way to the
 * register with what it holds, the threats on the whole model or a register
 * choice, and the model's assumptions.
 */
export function ModelPanel({
  held,
  onHeld,
  drafts,
  wide,
  onToggleWidth,
  onClose,
  onCover,
}: ModelPanelProps) {
  const metadata = useModelStore((state) => state.present.metadata);
  const register = useRef<HTMLButtonElement>(null);
  const words = useAddingWords(wordsKey.threats(undefined));
  const keepsThreats = useKeeps('model-wide-threats');
  const keepsAssumptions = useKeeps('assumptions');
  const assumed = useModelStore(({ present }) =>
    present.assumptions.some(({ appliesToModel }) => appliesToModel),
  );
  const [draft, setDraft] = useState<RefusedField | undefined>(held);
  const { refusals, note, refused } = useRefusals((refusal) => {
    const heldText = draft?.field === refusal?.field ? draft?.text : undefined;
    onHeld(refusal);
    setDraft(refusal);
    announceRefusal(refusal, heldText);
  });
  const heldIn = (field: 'Owner' | 'Contributors'): string | undefined =>
    refusals.get(field)?.text ?? draftIn(draft, field);
  const namesNobody = contributorLines(metadata) === '';
  const toggle = (what: Addable): void => {
    if (words.open === what) {
      if (what === 'owner' && metadata.owner === '') {
        refused('Owner')(undefined);
      }
      if (what === 'contributors' && namesNobody) {
        refused('Contributors')(undefined);
      }
    }
    words.toggle(what);
  };
  const { t } = useTranslator();
  const heading = isEmptyName(metadata.title)
    ? t('defaults.untitled-model')
    : metadata.title;

  useEffect(() => {
    takeModelPanelFocus(() => {
      register.current?.focus();
    });
  }, []);

  const commit =
    (field: 'title' | 'description') =>
    (text: string): void => {
      if (metadata[field] !== text) {
        changeMetadata(
          field === 'title' ? { title: text } : { description: text },
        );
      }
    };

  return (
    <PanelFrame
      closeLabel={t('panel.close-model')}
      closeShortcut="close-model-panel"
      heading={heading}
      headingField={
        <ProseField
          compact
          held={draftIn(draft, 'Title')}
          label={(speak) => speak('fields.model-title')}
          look="title"
          onChange={resetAnnouncements}
          onCommit={commit('title')}
          onRefused={refused('Title')}
          placeholder={t('defaults.untitled-model')}
          shownLabel=""
          value={metadata.title}
        />
      }
      label={t('commands.label-model-panel')}
      onClose={onClose}
      onCover={onCover}
      onToggleWidth={onToggleWidth}
      wide={wide}
    >
      <PanelPage
        foot={
          <AddWords
            adds={[
              ...(keepsThreats ? (['threat'] as const) : []),
              ...(keepsAssumptions ? (['assumption'] as const) : []),
              ...(metadata.owner === '' || words.open === 'owner'
                ? (['owner'] as const)
                : []),
              ...(namesNobody || words.open === 'contributors'
                ? (['contributors'] as const)
                : []),
            ]}
            label={t('panel.add-to', { name: heading })}
            words={{ ...words, toggle }}
          >
            <NotKept
              features={[
                'model-wide-threats',
                ...(assumed ? [] : (['assumptions'] as const)),
              ]}
            />
          </AddWords>
        }
      >
        <ProseField
          compact
          held={draftIn(draft, 'Description')}
          label={(speak) => speak('fields.model-description')}
          look="text"
          onChange={resetAnnouncements}
          onCommit={commit('description')}
          onRefused={refused('Description')}
          placeholder={t('fields.description')}
          shownLabel=""
          value={metadata.description}
        />
        <ModelPeople
          contributors={{
            adding: words.addingOf('contributors'),
            held: heldIn('Contributors'),
            onRefused: refused('Contributors'),
          }}
          metadata={metadata}
          onChange={resetAnnouncements}
          onCommit={changeMetadata}
          owner={{
            adding: words.addingOf('owner'),
            held: heldIn('Owner'),
            onRefused: refused('Owner'),
          }}
        />
        <RegisterLine line={register} />
        <ThreatList
          adding={words.addingOf('threat')}
          drafts={drafts}
          element={undefined}
        />
        <RecordGroup
          adding={words.addingOf('assumption')}
          held={draft}
          kind={assumptionKind}
          onChange={resetAnnouncements}
          onRefused={note}
          refusals={refusals}
          row={wordsKey.threats(undefined)}
          target={modelTarget}
        />
      </PanelPage>
    </PanelFrame>
  );
}

function RegisterLine({
  line,
}: {
  readonly line: RefObject<HTMLButtonElement | null>;
}) {
  const threats = useModelStore((state) => state.present.threats);
  const { t, locale } = useTranslator();
  const counts = statusesByLiveRisk
    .map((status) => ({
      status,
      count: threats.filter((threat) => threat.status === status).length,
    }))
    .filter(({ count }) => count > 0)
    .map(({ status, count }) =>
      t('panel.status-count', { status: t(statusMessages[status]), count }),
    );

  return (
    <button
      className={styles.registerLine}
      onClick={(event) => {
        event.currentTarget.focus();
        openThreatRegister();
      }}
      ref={line}
      type="button"
    >
      <span>
        {t('commands.label-threat-register')}{' '}
        <span className={styles.count}>{threats.length}</span>
      </span>
      <ChevronRightIcon aria-hidden="true" />
      {counts.length > 0 && (
        <span className={styles.registerCounts}>
          {new Intl.ListFormat(locale, { type: 'unit' }).format(counts)}
        </span>
      )}
    </button>
  );
}

function changeMetadata(change: ModelMetadataChange): void {
  dispatch(Action.SetModelMetadata({ change }));
}
