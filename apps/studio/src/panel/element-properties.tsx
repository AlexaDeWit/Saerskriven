import {
  diagramsOf,
  elementIdsIn,
  elementsById,
  firstDrawings,
  type Diagram,
  type Element,
  type ElementDetailsChange,
  type ElementId,
  type ElementProperties,
  type Model,
  linksOf,
  tagsOf,
} from '@saerskriven/model';
import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  announceRefusal,
  resetAnnouncements,
} from '../canvas/announcements.js';
import { useKeeps, useStaysShown } from '../files/capabilities.js';
import { NotKept } from '../files/not-kept.js';
import { useTranslator } from '../messages/locale.js';
import { Action } from '../store/actions.js';
import type { StudioTranslator } from '../messages/catalogues.js';
import { diagramTitle } from '../messages/diagram-title.js';
import { activeDiagram, elementsAndDiagrams } from '../store/selectors.js';
import { dispatch, useModelStore } from '../store/store.js';
import { ProseField, type RefusedDraft } from '../ui/text-field.js';
import { AddWords, useAddingWords, wordsKey } from './adding.js';
import { ElementAssumptions } from './element-assumptions.js';
import {
  canRecord,
  descriptionLabel,
  ElementFacts,
  showsReason,
} from './element-facts.js';
import { LinksGroup } from './links-group.js';
import { PanelPage } from './panel-frame.js';
import type { RefusedField } from './refusals.js';
import { TagsField } from './tags-field.js';
import { elementHeading } from './threats.js';

type PropertyDraft = RefusedDraft & {
  readonly value: string | undefined;
  readonly field?: RefusedField['field'];
};

const assumptionDraft = 'assumptions';

/** Refused property drafts persist across selection changes and panel closing. */
export type ElementPropertyDrafts = Map<ElementId, Map<string, PropertyDraft>>;

/**
 * The page of an element's own facts: its description, its assumptions, what
 * is recorded of its properties, its links and its tags, each edited through
 * the model store's history and validation, over one row of words that adds
 * what it can take. What it holds nothing of is left off. While the open
 * file's format keeps no relationship to an element of another diagram, a
 * relationship offers only the elements of the diagram on screen. What the
 * format does not keep is left off the row, and named in one line with
 * Convert beside it. Links and tags the element holds already then only go
 * out, their groups staying while the element is selected.
 */
export function ElementPropertiesEditor({
  elementId,
  drafts,
}: {
  readonly elementId: ElementId;
  readonly drafts?: ElementPropertyDrafts;
}) {
  const { t } = useTranslator();
  const model = useModelStore(useShallow(elementsAndDiagrams));
  const onScreen = useModelStore(activeDiagram);
  const keepsElsewhere = useKeeps('cross-diagram-relationships');
  const [diagram] = diagramsOf(model, elementId);
  const element = model.elements.find(
    (candidate) => candidate.id === elementId,
  );
  const keepsLinks = useKeeps('links');
  const keepsTags = useKeeps('tags');
  const keepsAssumptions = useKeeps('assumptions');
  const keepsScope = useKeeps('note-names-and-scope');
  const assumed = useModelStore((state) =>
    state.present.assumptions.some(({ elements }) =>
      elements.includes(elementId),
    ),
  );
  const row = wordsKey.details(elementId);
  const words = useAddingWords(row);
  const linksShown = useStaysShown(
    keepsLinks || (element !== undefined && linksOf(element).length > 0),
    elementId,
  );
  const tagsShown = useStaysShown(
    keepsTags || (element !== undefined && tagsOf(element).length > 0),
    elementId,
  );
  const [refusals, setRefusals] = useState(
    () => drafts?.get(elementId) ?? new Map<string, PropertyDraft>(),
  );
  const current = new Map(
    [...refusals].filter(
      ([field, draft]) => propertyValue(element, field) === draft.value,
    ),
  );
  if (current.size !== refusals.size) {
    setRefusals(current);
  }
  useEffect(() => {
    drafts?.set(elementId, refusals);
  }, [drafts, elementId, refusals]);
  if (element === undefined || diagram === undefined) {
    return null;
  }
  const commit = (properties: ElementProperties) => {
    resetAnnouncements();
    dispatch(Action.SetElementProperties({ elementId, properties }));
  };
  const commitDetails = (change: ElementDetailsChange) => {
    resetAnnouncements();
    dispatch(Action.SetElementDetails({ elementId, change }));
  };
  const noteRefusal = (field: string, draft: PropertyDraft | undefined) => {
    setRefusals((noted) => {
      if (draft === undefined && !noted.has(field)) {
        return noted;
      }
      const next = new Map(noted);
      if (draft === undefined) {
        next.delete(field);
      } else {
        next.set(field, draft);
      }
      return next;
    });
  };
  const heldAssumption = (refusal: RefusedField | undefined): void => {
    noteRefusal(
      assumptionDraft,
      refusal === undefined ? undefined : { ...refusal, value: undefined },
    );
  };
  const refused = (field: string) => (draft: RefusedDraft | undefined) => {
    if (draft === undefined) {
      noteRefusal(field, undefined);
    } else {
      noteRefusal(field, { ...draft, value: propertyValue(element, field) });
      announceRefusal(draft, refusals.get(field)?.text);
    }
  };
  const scoped =
    keepsScope ||
    (element.kind !== 'text' && element.kind !== 'trust-boundary');
  const description = descriptionLabel(element);

  return (
    <PanelPage
      foot={
        <AddWords
          adds={[
            ...(canRecord(element, scoped) ? (['property'] as const) : []),
            ...(keepsAssumptions ? (['assumption'] as const) : []),
            ...(keepsLinks ? (['link'] as const) : []),
            ...(keepsTags ? (['tag'] as const) : []),
          ]}
          label={t('panel.add-to', {
            name: elementHeading(element, elementsById(model.elements), t),
          })}
          words={words}
        >
          <NotKept
            features={leftOff(element).filter(
              (feature) =>
                !(feature === 'links' && linksShown) &&
                !(feature === 'tags' && tagsShown) &&
                !(feature === 'assumptions' && assumed),
            )}
          />
        </AddWords>
      }
    >
      <ProseField
        compact
        held={current.get('description')?.text}
        label={description}
        look="text"
        onChange={resetAnnouncements}
        onCommit={(text) => {
          if (text !== element.description) {
            commitDetails({ description: text });
          }
        }}
        onRefused={refused('description')}
        placeholder={t('fields.description')}
        shownLabel=""
        value={element.description}
      />
      <ElementAssumptions
        adding={words.addingOf('assumption')}
        elementId={elementId}
        held={assumptionHeld(current.get(assumptionDraft))}
        onHeld={heldAssumption}
      />
      <ElementFacts
        adding={words.addingOf('property')}
        drafts={current}
        element={element}
        elements={model.elements}
        elsewhere={elsewhereOf(model, onScreen, t)}
        offered={
          keepsElsewhere ? model.elements : drawnOn(model.elements, onScreen)
        }
        onCommit={commit}
        onDetails={commitDetails}
        refused={refused}
        scoped={scoped}
      />
      {linksShown && (
        <LinksGroup
          adding={words.addingOf('link')}
          adds={keepsLinks}
          links={linksOf(element)}
          onCommit={(links) => {
            commitDetails({ links: [...links] });
          }}
          place={{
            row,
            linksIn: (held) => {
              const stored = held.elements.find(({ id }) => id === elementId);
              return stored === undefined ? undefined : linksOf(stored);
            },
          }}
        />
      )}
      {tagsShown && (
        <TagsField
          adding={words.addingOf('tag')}
          adds={keepsTags}
          onCommit={(tags) => {
            commitDetails({ tags: [...tags] });
          }}
          tags={tagsOf(element)}
        />
      )}
    </PanelPage>
  );
}

const leftOffEverywhere = ['links', 'tags', 'assumptions'] as const;

function leftOff(element: Element) {
  return [
    ...leftOffEverywhere,
    ...(element.kind === 'text' || element.kind === 'trust-boundary'
      ? (['note-names-and-scope'] as const)
      : []),
    ...(element.kind === 'flow' || element.kind === 'trust-boundary'
      ? (['cross-diagram-relationships'] as const)
      : []),
  ];
}

function drawnOn(
  elements: readonly Element[],
  diagram: Diagram | undefined,
): readonly Element[] {
  const here =
    diagram === undefined ? new Set<string>() : elementIdsIn(diagram);
  return elements.filter(({ id }) => here.has(id));
}

function elsewhereOf(
  model: Pick<Model, 'elements' | 'diagrams'>,
  onScreen: Diagram | undefined,
  t: StudioTranslator['t'],
): ReadonlyMap<ElementId, string> {
  const here =
    onScreen === undefined ? new Set<string>() : elementIdsIn(onScreen);
  return new Map(
    firstDrawings(model)
      .filter(({ element }) => !here.has(element.id))
      .map(({ element, diagram }) => [
        element.id,
        diagramTitle(diagram.title, t),
      ]),
  );
}

function assumptionHeld(
  draft: PropertyDraft | undefined,
): RefusedField | undefined {
  return draft?.field === undefined
    ? undefined
    : {
        field: draft.field,
        said: draft.said,
        text: draft.text,
      };
}

/** What an element holds in one of the text fields its Details page draws, by the name a refused draft is kept under. */
export function propertyValue(
  element: Element | undefined,
  field: string,
): string | undefined {
  if (field === 'description') {
    return element?.description;
  }
  if (field === 'reasonOutOfScope') {
    return element !== undefined && showsReason(element)
      ? element.reasonOutOfScope
      : undefined;
  }
  if (field === 'protocol' && element?.kind === 'flow') {
    return element.protocol;
  }
  if (field === 'privilegeLevel' && element?.kind === 'process') {
    return element.privilegeLevel;
  }
  return undefined;
}
