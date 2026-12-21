import {
  linksOf,
  tagsOf,
  type ElementId,
  type Threat,
} from '@saerskriven/model';
import { ChevronRightIcon, PlusIcon } from '@radix-ui/react-icons';
import { Accordion } from 'radix-ui';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { ActionsMenu } from '../files/actions-menu.js';
import { useKeeps, useStaysShown } from '../files/capabilities.js';
import { MenuItem } from '../files/menu-items.js';
import { NotKept } from '../files/not-kept.js';
import type { StudioTranslator } from '../messages/catalogues.js';
import { useTranslator } from '../messages/locale.js';
import { CategoryField } from '../ui/category-field.js';
import { SeverityField } from '../ui/severity-field.js';
import { StatusField } from '../ui/status-field.js';
import { ProseField } from '../ui/text-field.js';
import type { State } from '../store/state.js';
import { useModelStore } from '../store/store.js';
import styles from './threat-panel.module.css';
import { assumptionKind, mitigationKind, threatTarget } from './records.js';
import { draftIn, useRefusals, type RefusedField } from './refusals.js';
import { LinksGroup } from './links-group.js';
import { TagsField } from './tags-field.js';
import type { Adding } from './adding.js';
import { AttachmentLine } from './threat-attachments.js';
import { FlagMarks, SeverityDot, StatusGlyph } from './threat-marks.js';
import { RecordGroup } from './threat-records.js';
import { ThreatSummary } from './threat-summary.js';

/** Focus after adding or deleting a threat. */
export type EditorFocus = 'title' | 'disclosure';

/** The threat, panel element and callbacks for edits and refused drafts. */
export type ThreatEditorProps = {
  readonly threat: Threat;
  readonly on: ElementId | undefined;
  readonly focus: EditorFocus | undefined;
  readonly held: RefusedField | undefined;
  readonly onChange: () => void;
  readonly onCommit: (patch: Partial<Threat>) => void;
  readonly onRefusal: (refused: RefusedField | undefined) => void;
  readonly onAttach: (elementId: ElementId) => void;
  readonly onDetach: (elementId: ElementId) => void;
  readonly onModelLink: (applies: boolean) => void;
  readonly onDelete: () => void;
  readonly onFocused: () => void;
};

/**
 * An expandable threat with one commit per field. Folded, its disclosure
 * draws the whole summary. Open, the disclosure keeps that name and draws the
 * chevron alone, beside the pinned heading its title, severity, status and
 * category are edited in.
 */
export function ThreatEditor({
  threat,
  on,
  focus,
  onFocused,
  ...fields
}: ThreatEditorProps) {
  const titleField = useRef<HTMLTextAreaElement>(null);
  const disclosure = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (focus === 'title') {
      titleField.current?.focus();
    }
    if (focus === 'disclosure') {
      disclosure.current?.focus();
    }
    if (focus !== undefined) {
      onFocused();
    }
  }, [focus, onFocused]);

  return (
    <Accordion.Item
      className={styles.item}
      data-live={threat.status === 'open'}
      data-threat-item={threat.id}
      value={threat.id}
    >
      <Accordion.Header className={styles.header}>
        <Accordion.Trigger className={styles.disclosure} ref={disclosure}>
          <ThreatSummary on={on} threat={threat} />
          <ChevronRightIcon aria-hidden="true" className={styles.chevron} />
        </Accordion.Trigger>
      </Accordion.Header>
      <Accordion.Content>
        <OpenThreat
          {...fields}
          on={on}
          threat={threat}
          titleField={titleField}
        />
      </Accordion.Content>
    </Accordion.Item>
  );
}

const addable = ['mitigation', 'assumption', 'link', 'tag'] as const;

type Addable = (typeof addable)[number];

/**
 * An open threat: the facts it is judged by in a heading that stays pinned
 * while any of the threat is in view, then its description, what it holds and
 * what it is on, and one row that adds what it can take. A group that holds
 * nothing is left off. Refusal notes unmount with the fields when the threat
 * folds. What the open file's format does not keep is left off the row, and
 * named in one line with Convert beside it. A group that holds some of it
 * only removes, says why itself, and stays while the threat is open.
 */
function OpenThreat({
  threat,
  on,
  held,
  titleField,
  onChange,
  onCommit,
  onRefusal,
  onAttach,
  onDetach,
  onModelLink,
  onDelete,
}: Omit<ThreatEditorProps, 'focus' | 'onFocused'> & {
  readonly titleField: RefObject<HTMLTextAreaElement | null>;
}) {
  const { t } = useTranslator();
  const { refusals, note, refused } = useRefusals(onRefusal);
  const keepsPlot4ai = useKeeps('threats');
  const takes = useAddable(threat);
  const links = linksOf(threat);
  const tags = tagsOf(threat);
  const linksShown = useStaysShown(takes.link || links.length > 0, threat.id);
  const tagsShown = useStaysShown(takes.tag || tags.length > 0, threat.id);
  const mitigated = useModelStore((state) =>
    holds(state, 'mitigations', threat),
  );
  const assumed = useModelStore((state) => holds(state, 'assumptions', threat));
  const [open, setOpen] = useState<Addable | undefined>(undefined);
  const row = useRef<HTMLDivElement>(null);
  const spread = threat.elements.length;

  const addingOf = (what: Addable): Adding => ({
    open: open === what,
    onClose: () => {
      setOpen(undefined);
    },
    home: () => {
      (
        row.current?.querySelector<HTMLElement>(`[data-add="${what}"]`) ??
        row.current?.querySelector<HTMLElement>('button')
      )?.focus();
    },
  });

  return (
    <>
      <div className={styles.pinned} data-pinned="">
        <span aria-hidden="true" className={styles.number}>
          {threat.number}
        </span>
        <div className={styles.facts}>
          <ProseField
            compact
            held={draftIn(held, 'Title')}
            label={(speak) => speak('fields.title')}
            look="title"
            onChange={onChange}
            onCommit={(title) => {
              onCommit({ title });
            }}
            onRefused={refused('Title')}
            placeholder={t('fields.title')}
            ref={titleField}
            shownLabel=""
            value={threat.title}
          />
          <div className={styles.judged}>
            <SeverityField
              onCommit={(severity) => {
                onCommit({ severity });
              }}
              quiet={{ mark: <SeverityDot severity={threat.severity} /> }}
              value={threat.severity}
            />
            <StatusField
              onCommit={(status) => {
                onCommit({ status });
              }}
              quiet={{ mark: <StatusGlyph status={threat.status} /> }}
              value={threat.status}
            />
            <CategoryField
              onCommit={(category) => {
                onCommit({ category });
              }}
              plot4ai={keepsPlot4ai}
              quiet
              value={threat.category}
            />
            <FlagMarks threat={threat} />
          </div>
        </div>
        <ActionsMenu
          className={styles.actions}
          label={t('panel.actions-for-threat', { number: threat.number })}
        >
          {on !== undefined && (
            <MenuItem
              onChoose={() => {
                onDetach(on);
              }}
            >
              {t('panel.take-off-element')}
            </MenuItem>
          )}
          <MenuItem
            detail={
              spread > 1
                ? t('panel.threat-spread', { count: spread })
                : undefined
            }
            onChoose={onDelete}
          >
            {t('panel.delete-threat', { number: threat.number })}
          </MenuItem>
        </ActionsMenu>
      </div>
      <div className={styles.read}>
        <ProseField
          compact
          held={draftIn(held, 'Description')}
          label={(speak) => speak('fields.description')}
          look="text"
          onChange={onChange}
          onCommit={(description) => {
            onCommit({ description });
          }}
          onRefused={refused('Description')}
          placeholder={t('fields.description')}
          shownLabel=""
          value={threat.description}
        />
        <RecordGroup
          adding={addingOf('mitigation')}
          held={held}
          kind={mitigationKind}
          onChange={onChange}
          onRefused={note}
          refusals={refusals}
          target={threatTarget(mitigationKind, threat.id)}
        />
        <RecordGroup
          adding={addingOf('assumption')}
          held={held}
          kind={assumptionKind}
          onChange={onChange}
          onRefused={note}
          refusals={refusals}
          target={threatTarget(assumptionKind, threat.id)}
        />
        {linksShown && (
          <LinksGroup
            adding={addingOf('link')}
            adds={takes.link}
            links={links}
            onCommit={(changed) => {
              onCommit({
                links: changed.length === 0 ? undefined : [...changed],
              });
            }}
          />
        )}
        {tagsShown && (
          <TagsField
            adding={addingOf('tag')}
            adds={takes.tag}
            onCommit={(changed) => {
              onCommit({
                tags: changed.length === 0 ? undefined : [...changed],
              });
            }}
            tags={tags}
          />
        )}
        <AttachmentLine
          onAttach={onAttach}
          onDetach={onDetach}
          onModelLink={onModelLink}
          threat={threat}
        />
        <div className={styles.adds} ref={row}>
          {addable
            .filter((what) => takes[what])
            .map((what) => {
              const said = addWords(what, t);
              return (
                <button
                  aria-expanded={open === what}
                  aria-label={said.name}
                  className={styles.addWord}
                  data-add={what}
                  key={what}
                  onClick={() => {
                    setOpen(open === what ? undefined : what);
                  }}
                  type="button"
                >
                  <PlusIcon aria-hidden="true" />
                  {said.word}
                </button>
              );
            })}
          <NotKept
            features={[
              ...(linksShown ? [] : (['links'] as const)),
              ...(tagsShown ? [] : (['tags'] as const)),
              ...(mitigated ? [] : (['mitigation-records'] as const)),
              ...(assumed ? [] : (['assumptions'] as const)),
              'threats',
              'model-wide-threats',
            ]}
          />
        </div>
      </div>
    </>
  );
}

function addWords(
  what: Addable,
  t: StudioTranslator['t'],
): { readonly word: string; readonly name: string } {
  if (what === 'link') {
    return { word: t('panel.link-word'), name: t('panel.add-link') };
  }
  if (what === 'tag') {
    return { word: t('panel.tag-word'), name: t('panel.add-tag') };
  }
  const { title, nounMessage } =
    what === 'mitigation' ? mitigationKind : assumptionKind;
  return {
    word: t(title),
    name: t('fields.add-record', { kind: t(nounMessage) }),
  };
}

/** What can be added to a threat while the open file keeps it, a threat's one mitigation included. */
function useAddable(threat: Threat): Readonly<Record<Addable, boolean>> {
  const mitigated = useModelStore((state) =>
    holds(state, 'mitigations', threat),
  );
  const mitigations = useKeeps('mitigation-records');
  const assumption = useKeeps('assumptions');
  const link = useKeeps('links');
  const tag = useKeeps('tags');
  return { mitigation: mitigations || !mitigated, assumption, link, tag };
}

function holds(
  state: State,
  records: 'mitigations' | 'assumptions',
  threat: Threat,
): boolean {
  return state.present[records].some(({ threats }) =>
    threats.includes(threat.id),
  );
}
