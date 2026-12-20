import {
  isEmptyName,
  linksOf,
  tagsOf,
  type Element,
  type ElementDetailsChange,
} from '@saerskriven/model';
import { resetAnnouncements } from '../canvas/announcements.js';
import { useTranslator } from '../messages/locale.js';
import type { Said } from '../messages/said.js';
import { ProseField, type RefusedDraft } from '../ui/text-field.js';
import { RequiredBooleanProperty } from './element-property-fields.js';
import { LinksGroup } from './links-group.js';
import { TagsField } from './tags-field.js';

/** The element details that can hold a refused draft. */
export type DetailField = 'description' | 'reasonOutOfScope';

/**
 * Whether the reason field shows: while the flag is set or the element holds a
 * reason, so it never hides text a file holds.
 */
export function showsReason(element: Element): boolean {
  return element.outOfScope || element.reasonOutOfScope !== '';
}

/** The accessible name of an element's description field, worded for its kind, with its name where it has one. */
export function descriptionLabel(
  element: Pick<Element, 'name' | 'kind'>,
): Said {
  const { name, kind } = element;
  return (speak) =>
    isEmptyName(name)
      ? speak(`fields.description-of-${kind}`)
      : speak(`fields.description-of-${kind}-named`, { name });
}

/**
 * An element's description, its links, its tags, its out-of-scope flag and
 * reason, for every kind. Each field commits a change naming it alone, and
 * text the element already holds commits nothing.
 */
export function ElementDetails({
  element,
  held,
  onCommit,
  onRefused,
}: {
  readonly element: Element;
  readonly held: (field: DetailField) => string | undefined;
  readonly onCommit: (change: ElementDetailsChange) => void;
  readonly onRefused: (
    field: DetailField,
  ) => (draft: RefusedDraft | undefined) => void;
}) {
  const { t } = useTranslator();
  const commitText =
    (field: DetailField) =>
    (text: string): void => {
      if (element[field] === text) {
        return;
      }
      onCommit(
        field === 'description'
          ? { description: text }
          : { reasonOutOfScope: text },
      );
    };

  return (
    <>
      <ProseField
        compact
        held={held('description')}
        label={descriptionLabel(element)}
        onChange={resetAnnouncements}
        onCommit={commitText('description')}
        onRefused={onRefused('description')}
        shownLabel={t('fields.description')}
        value={element.description}
      />
      <LinksGroup
        links={linksOf(element)}
        onCommit={(links) => {
          onCommit({ links: [...links] });
        }}
      />
      <TagsField
        onCommit={(tags) => {
          onCommit({ tags: [...tags] });
        }}
        tags={tagsOf(element)}
      />
      <RequiredBooleanProperty
        label={t('fields.out-of-scope')}
        onCommit={(outOfScope) => {
          onCommit({ outOfScope });
        }}
        value={element.outOfScope}
      />
      {showsReason(element) && (
        <ProseField
          compact
          held={held('reasonOutOfScope')}
          label={(speak) => speak('fields.reason-out-of-scope')}
          onChange={resetAnnouncements}
          onCommit={commitText('reasonOutOfScope')}
          onRefused={onRefused('reasonOutOfScope')}
          value={element.reasonOutOfScope}
        />
      )}
    </>
  );
}
