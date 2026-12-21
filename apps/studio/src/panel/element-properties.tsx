import {
  diagramsOf,
  elementIdsIn,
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
import { Collapsible } from 'radix-ui';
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
import type { RefusedDraft } from '../ui/text-field.js';
import { ElementAssumptions } from './element-assumptions.js';
import {
  ElementDetails,
  showsReason,
  type DetailField,
} from './element-details.js';
import {
  BooleanProperty,
  TextProperty,
  RelationshipProperty,
} from './element-property-fields.js';
import styles from './element-properties.module.css';
import type { RefusedField } from './refusals.js';

type PropertyDraft = RefusedDraft & {
  readonly value: string | undefined;
  readonly field?: RefusedField['field'];
  readonly status?: string;
};

const assumptionDraft = 'assumptions';

const detailFields: ReadonlySet<string> = new Set<string>([
  'description',
  'reasonOutOfScope',
  assumptionDraft,
] satisfies (DetailField | typeof assumptionDraft)[]);

/** Refused property drafts persist across selection changes and panel closing. */
export type ElementPropertyDrafts = Map<ElementId, Map<string, PropertyDraft>>;

/**
 * Edits the selected element's description and scope, and for every kind but
 * a note its security facts, through the model store's history and
 * validation. The security facts sit in a disclosure that stays open while
 * one of them holds a refused draft. While the open file's format keeps no
 * relationship to an element of another diagram, a relationship list offers
 * only the elements of the diagram on screen, and one line names what the
 * format leaves off, with Convert beside it.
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
  const [open, setOpen] = useState(() => holdsSecurityDraft(refusals));
  const [hasOpened, setHasOpened] = useState(() =>
    holdsSecurityDraft(refusals),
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
  const heldAssumption = (refusal: RefusedField | undefined): void => {
    if (refusal === undefined && !refusals.has(assumptionDraft)) {
      return;
    }
    const next = new Map(refusals);
    if (refusal === undefined) {
      next.delete(assumptionDraft);
    } else {
      next.set(assumptionDraft, { ...refusal, value: undefined });
    }
    setRefusals(next);
  };
  const refused = (field: string) => (draft: RefusedDraft | undefined) => {
    if (draft === undefined && !refusals.has(field)) {
      return;
    }
    const next = new Map(refusals);
    if (draft === undefined) {
      next.delete(field);
    } else {
      next.set(field, { ...draft, value: propertyValue(element, field) });
      if (!detailFields.has(field)) {
        setOpen(true);
      }
      announceRefusal(draft, refusals.get(field)?.text);
    }
    setRefusals(next);
  };
  return (
    <>
      <ElementDetails
        element={element}
        held={(field) => current.get(field)?.text}
        onCommit={commitDetails}
        onRefused={refused}
      />
      <ElementAssumptions
        elementId={elementId}
        held={assumptionHeld(current.get(assumptionDraft))}
        onHeld={heldAssumption}
      />
      <NotKept
        features={leftOff(element).filter(
          (feature) =>
            !(feature === 'links' && linksShown) &&
            !(feature === 'tags' && tagsShown),
        )}
      />
      {element.kind !== 'text' && (
        <Collapsible.Root
          className={styles.properties}
          open={open}
          onOpenChange={(next) => {
            if (next) {
              setHasOpened(true);
            }
            setOpen(next || holdsSecurityDraft(current));
          }}
        >
          <Collapsible.Trigger className={styles.trigger}>
            {t('panel.security-properties')}{' '}
            <span aria-hidden="true">{open ? '▴' : '▾'}</span>
          </Collapsible.Trigger>
          <Collapsible.Content
            className={styles.content}
            forceMount
            hidden={!open}
          >
            <p className={styles.hint}>{t('panel.not-recorded-hint')}</p>
            {hasOpened && (
              <PropertyFields
                element={element}
                elements={model.elements}
                offered={
                  keepsElsewhere
                    ? model.elements
                    : drawnOn(model.elements, onScreen)
                }
                elsewhere={elsewhereOf(model, onScreen, t)}
                commit={commit}
                refused={refused}
                drafts={current}
              />
            )}
          </Collapsible.Content>
        </Collapsible.Root>
      )}
    </>
  );
}

const leftOffEverywhere = ['links', 'tags'] as const;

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
        ...(draft.status === undefined ? {} : { status: draft.status }),
      };
}

function holdsSecurityDraft(
  drafts: ReadonlyMap<string, PropertyDraft>,
): boolean {
  return [...drafts.keys()].some((field) => !detailFields.has(field));
}

function propertyValue(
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

function PropertyFields({
  element,
  elements,
  offered,
  elsewhere,
  commit,
  refused,
  drafts,
}: {
  readonly element: Exclude<Element, { kind: 'text' }>;
  readonly elements: readonly Element[];
  readonly offered: readonly Element[];
  readonly elsewhere: ReadonlyMap<ElementId, string>;
  readonly commit: (properties: ElementProperties) => void;
  readonly refused: (
    field: string,
  ) => (draft: RefusedDraft | undefined) => void;
  readonly drafts: ReadonlyMap<string, PropertyDraft>;
}) {
  const { t } = useTranslator();

  if (element.kind === 'actor') {
    return (
      <>
        <BooleanProperty
          label={t('fields.provides-authentication')}
          value={element.providesAuthentication}
          onCommit={(value) => {
            commit({ kind: 'actor', providesAuthentication: value });
          }}
        />
      </>
    );
  }
  if (element.kind === 'process') {
    return (
      <>
        <BooleanProperty
          label={t('fields.handles-card-payments')}
          value={element.handlesCardPayment}
          onCommit={(value) => {
            commit({ kind: 'process', handlesCardPayment: value });
          }}
        />
        <BooleanProperty
          label={t('fields.handles-goods-or-services')}
          value={element.handlesGoodsOrServices}
          onCommit={(value) => {
            commit({ kind: 'process', handlesGoodsOrServices: value });
          }}
        />
        <BooleanProperty
          label={t('fields.web-application')}
          value={element.isWebApplication}
          onCommit={(value) => {
            commit({ kind: 'process', isWebApplication: value });
          }}
        />
        <TextProperty
          fact="privilege-level"
          value={element.privilegeLevel}
          held={drafts.get('privilegeLevel')?.text}
          onRefused={refused('privilegeLevel')}
          onCommit={(value) => {
            commit({ kind: 'process', privilegeLevel: value });
          }}
        />
      </>
    );
  }
  if (element.kind === 'store') {
    return (
      <>
        <BooleanProperty
          label={t('fields.log-store')}
          value={element.isALog}
          onCommit={(value) => {
            commit({ kind: 'store', isALog: value });
          }}
        />
        <BooleanProperty
          label={t('fields.encrypted-storage')}
          value={element.isEncrypted}
          onCommit={(value) => {
            commit({ kind: 'store', isEncrypted: value });
          }}
        />
        <BooleanProperty
          label={t('fields.signed-storage')}
          value={element.isSigned}
          onCommit={(value) => {
            commit({ kind: 'store', isSigned: value });
          }}
        />
        <BooleanProperty
          label={t('fields.stores-credentials')}
          value={element.storesCredentials}
          onCommit={(value) => {
            commit({ kind: 'store', storesCredentials: value });
          }}
        />
        <BooleanProperty
          label={t('fields.stores-inventory')}
          value={element.storesInventory}
          onCommit={(value) => {
            commit({ kind: 'store', storesInventory: value });
          }}
        />
      </>
    );
  }
  if (element.kind === 'flow') {
    return (
      <>
        <BooleanProperty
          label={t('fields.encrypted-flow')}
          value={element.isEncrypted}
          onCommit={(value) => {
            commit({ kind: 'flow', isEncrypted: value });
          }}
        />
        <BooleanProperty
          label={t('fields.public-network')}
          value={element.isPublicNetwork}
          onCommit={(value) => {
            commit({ kind: 'flow', isPublicNetwork: value });
          }}
        />
        <TextProperty
          fact="protocol"
          value={element.protocol}
          held={drafts.get('protocol')?.text}
          onRefused={refused('protocol')}
          onCommit={(value) => {
            commit({ kind: 'flow', protocol: value });
          }}
        />
        <RelationshipProperty
          relationship="crossed-trust-boundaries"
          value={element.trustBoundaryIds}
          choices={offered.filter(
            (candidate) => candidate.kind === 'trust-boundary',
          )}
          elements={elements}
          elsewhere={elsewhere}
          onCommit={(value) => {
            commit({ kind: 'flow', trustBoundaryIds: value });
          }}
        />
      </>
    );
  }
  return (
    <>
      <RelationshipProperty
        relationship="contained-elements"
        value={element.containedElements}
        choices={offered.filter((candidate) => candidate.id !== element.id)}
        elements={elements}
        elsewhere={elsewhere}
        onCommit={(value) => {
          commit({ kind: 'trust-boundary', containedElements: value });
        }}
      />
      <RelationshipProperty
        relationship="crossing-flows"
        value={element.crossingFlows}
        choices={offered.filter((candidate) => candidate.kind === 'flow')}
        elements={elements}
        elsewhere={elsewhere}
        onCommit={(value) => {
          commit({ kind: 'trust-boundary', crossingFlows: value });
        }}
      />
    </>
  );
}
