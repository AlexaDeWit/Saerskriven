import {
  linksOf,
  tagsOf,
  type ElementId,
  type Threat,
} from '@saerskriven/model';
import { Accordion } from 'radix-ui';
import { useEffect, useId, useRef, type RefObject } from 'react';
import { useKeeps, useStaysShown } from '../files/capabilities.js';
import { NotKept } from '../files/not-kept.js';
import { useTranslator } from '../messages/locale.js';
import { CategoryField } from '../ui/category-field.js';
import { SeverityField } from '../ui/severity-field.js';
import { StatusField } from '../ui/status-field.js';
import { ProseField, TextField } from '../ui/text-field.js';
import styles from './threat-panel.module.css';
import { assumptionKind, mitigationKind, threatTarget } from './records.js';
import { draftIn, useRefusals, type RefusedField } from './refusals.js';
import { LinksGroup } from './links-group.js';
import { TagsField } from './tags-field.js';
import { AttachmentGroup } from './threat-attachments.js';
import { FlagMarks } from './threat-marks.js';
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
 * An expandable threat with one commit per field.
 * Refusal notes unmount with the fields when the threat collapses. While the
 * open file's format keeps no links or tags, those groups are left off unless
 * the threat holds some, and one line under the description names what is
 * left off, with Convert beside it. A group the threat holds some of only
 * removes, says why itself, and stays while the threat is open.
 */
export function ThreatEditor({
  threat,
  on,
  focus,
  onFocused,
  ...fields
}: ThreatEditorProps) {
  const titleField = useRef<HTMLInputElement>(null);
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
      data-threat-item={threat.id}
      value={threat.id}
    >
      <Accordion.Header className={styles.header}>
        <Accordion.Trigger className={styles.disclosure} ref={disclosure}>
          <ThreatSummary on={on} threat={threat} />
          <span aria-hidden="true" className={styles.chevron}>
            ▾
          </span>
        </Accordion.Trigger>
      </Accordion.Header>
      <Accordion.Content className={styles.content}>
        <ThreatFields {...fields} threat={threat} titleField={titleField} />
      </Accordion.Content>
    </Accordion.Item>
  );
}

function ThreatFields({
  threat,
  held,
  titleField,
  onChange,
  onCommit,
  onRefusal,
  onAttach,
  onDetach,
  onModelLink,
  onDelete,
}: Omit<ThreatEditorProps, 'on' | 'focus' | 'onFocused'> & {
  readonly titleField: RefObject<HTMLInputElement | null>;
}) {
  const spreadId = useId();
  const { t } = useTranslator();
  const { refusals, note, refused } = useRefusals(onRefusal);
  const spread = threat.elements.length;
  const keepsLinks = useKeeps('links');
  const keepsTags = useKeeps('tags');
  const keepsPlot4ai = useKeeps('threats');
  const links = linksOf(threat);
  const tags = tagsOf(threat);
  const linksShown = useStaysShown(keepsLinks || links.length > 0, threat.id);
  const tagsShown = useStaysShown(keepsTags || tags.length > 0, threat.id);

  return (
    <>
      <TextField
        held={draftIn(held, 'Title')}
        label={(speak) => speak('fields.title')}
        onChange={onChange}
        onCommit={(title) => {
          onCommit({ title });
        }}
        onRefused={refused('Title')}
        ref={titleField}
        value={threat.title}
      />
      <CategoryField
        onCommit={(category) => {
          onCommit({ category });
        }}
        plot4ai={keepsPlot4ai}
        value={threat.category}
      />
      <ProseField
        compact
        held={draftIn(held, 'Description')}
        label={(speak) => speak('fields.description')}
        onChange={onChange}
        onCommit={(description) => {
          onCommit({ description });
        }}
        onRefused={refused('Description')}
        value={threat.description}
      />
      <NotKept
        features={[
          ...(linksShown ? [] : (['links'] as const)),
          ...(tagsShown ? [] : (['tags'] as const)),
          'threats',
          'model-wide-threats',
        ]}
      />
      {linksShown && (
        <LinksGroup
          adds={keepsLinks}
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
          adds={keepsTags}
          onCommit={(changed) => {
            onCommit({ tags: changed.length === 0 ? undefined : [...changed] });
          }}
          tags={tags}
        />
      )}
      <RecordGroup
        held={held}
        kind={mitigationKind}
        onChange={onChange}
        onRefused={note}
        refusals={refusals}
        target={threatTarget(mitigationKind, threat.id)}
      />
      <RecordGroup
        held={held}
        kind={assumptionKind}
        onChange={onChange}
        onRefused={note}
        refusals={refusals}
        target={threatTarget(assumptionKind, threat.id)}
      />
      <div className={styles.assessment}>
        <SeverityField
          onCommit={(severity) => {
            onCommit({ severity });
          }}
          value={threat.severity}
        />
        <div className={styles.statusColumn} data-status-column="">
          <StatusField
            onCommit={(status) => {
              onCommit({ status });
            }}
            value={threat.status}
          />
          <span className={styles.flags}>
            <FlagMarks threat={threat} />
          </span>
        </div>
      </div>
      <AttachmentGroup
        onAttach={onAttach}
        onDetach={onDetach}
        onModelLink={onModelLink}
        threat={threat}
      />
      {spread > 1 && (
        <p className={styles.spread} id={spreadId}>
          {t('panel.threat-spread', { count: spread })}
        </p>
      )}
      <button
        aria-describedby={spread > 1 ? spreadId : undefined}
        className={styles.delete}
        onClick={onDelete}
        type="button"
      >
        {t('panel.delete-threat', { number: threat.number })}
      </button>
    </>
  );
}
