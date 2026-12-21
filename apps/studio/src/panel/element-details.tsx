import {
  isEmptyName,
  linksOf,
  tagsOf,
  type Element,
  type ElementDetailsChange,
} from '@saerskriven/model';
import { resetAnnouncements } from '../canvas/announcements.js';
import { useKeeps, useStaysShown } from '../files/capabilities.js';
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
 * text the element already holds commits nothing. While the open file's
 * format keeps no links, tags, or scope on a text or a trust boundary, that
 * control is left off unless the element holds some already, and the Links
 * group and the tag field then only remove, staying while the element is
 * selected once they show.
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
  const keepsLinks = useKeeps('links');
  const keepsTags = useKeeps('tags');
  const keepsScope =
    useKeeps('note-names-and-scope') ||
    (element.kind !== 'text' && element.kind !== 'trust-boundary');
  const links = linksOf(element);
  const tags = tagsOf(element);
  const linksShown = useStaysShown(keepsLinks || links.length > 0, element.id);
  const tagsShown = useStaysShown(keepsTags || tags.length > 0, element.id);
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
      {linksShown && (
        <LinksGroup
          adds={keepsLinks}
          links={links}
          onCommit={(changed) => {
            onCommit({ links: [...changed] });
          }}
        />
      )}
      {tagsShown && (
        <TagsField
          adds={keepsTags}
          onCommit={(changed) => {
            onCommit({ tags: [...changed] });
          }}
          tags={tags}
        />
      )}
      {(keepsScope || showsReason(element)) && (
        <RequiredBooleanProperty
          label={t('fields.out-of-scope')}
          onCommit={(outOfScope) => {
            onCommit({ outOfScope });
          }}
          value={element.outOfScope}
        />
      )}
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
