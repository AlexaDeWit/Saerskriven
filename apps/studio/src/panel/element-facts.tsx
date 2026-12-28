import {
  isEmptyName,
  type Element,
  type ElementDetailsChange,
  type ElementId,
  type ElementProperties,
} from '@saerskriven/model';
import {
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
} from 'react';
import { resetAnnouncements } from '../canvas/announcements.js';
import { ownName, type Called } from '../canvas/names.js';
import { useTranslator } from '../messages/locale.js';
import type { Said } from '../messages/said.js';
import { filteredList, moveInList } from '../ui/filtered-list.js';
import { ProseField, type RefusedDraft } from '../ui/text-field.js';
import { ownKeys, type Adding } from './adding.js';
import { FlagRow, RelationshipRow, TextRow } from './element-fact-rows.js';
import finder from './record-finder.module.css';
import styles from './threat-panel.module.css';

/** The accessible name of an element's description field, worded for its kind, with its name where it has one. */
export function descriptionLabel(element: Called): Said {
  const { kind } = element;
  const name = ownName(element);
  return (speak) =>
    isEmptyName(name)
      ? speak(`fields.description-of-${kind}`)
      : speak(`fields.description-of-${kind}-named`, { name });
}

/**
 * Whether the reason field shows: while the flag is set or the element holds a
 * reason, so it never hides text a file holds.
 */
export function showsReason(element: Element): boolean {
  return element.outOfScope || element.reasonOutOfScope !== '';
}

type Named<Id extends string, Label extends string> = {
  readonly id: Id;
  readonly label: `fields.${Label}`;
};

type FlagFact = Named<
  string,
  | 'provides-authentication'
  | 'handles-card-payments'
  | 'handles-goods-or-services'
  | 'web-application'
  | 'log-store'
  | 'encrypted-storage'
  | 'signed-storage'
  | 'stores-credentials'
  | 'stores-inventory'
  | 'encrypted-flow'
  | 'public-network'
> & {
  readonly type: 'flag';
  readonly value: boolean | undefined;
  readonly put: (value: boolean | undefined) => ElementProperties;
};

type TextFact = Named<
  'privilegeLevel' | 'protocol',
  'privilege-level' | 'protocol'
> & {
  readonly type: 'text';
  readonly value: string | undefined;
  readonly put: (value: string | undefined) => ElementProperties;
};

type RelationshipFact = Named<
  string,
  'crossed-trust-boundaries' | 'contained-elements' | 'crossing-flows'
> & {
  readonly type: 'relationship';
  readonly value: readonly ElementId[] | undefined;
  readonly takes: (candidate: Element) => boolean;
  readonly put: (value: ElementId[] | undefined) => ElementProperties;
};

type Fact = FlagFact | TextFact | RelationshipFact;

const outOfScope = 'outOfScope';

/**
 * What is recorded of an element's own facts, one line each with its value at
 * the end, out of scope among them. A fact nothing is recorded for is left
 * off, and `adding` lists those the element's kind can hold. A fact goes in
 * as Yes, as empty text or as a list of nothing, with focus on it, and goes
 * out again as Not recorded, or with Remove. A row that goes while it holds
 * focus hands it to the word that adds one. A reason for being out of scope
 * shows wherever the element holds one, under its name while it is in scope.
 */
export function ElementFacts({
  element,
  elements,
  offered,
  elsewhere,
  scoped,
  adding,
  drafts,
  refused,
  onCommit,
  onDetails,
}: {
  readonly element: Element;
  readonly elements: readonly Element[];
  readonly offered: readonly Element[];
  readonly elsewhere: ReadonlyMap<ElementId, string>;
  readonly scoped: boolean;
  readonly adding: Adding;
  readonly drafts: ReadonlyMap<string, { readonly text: string }>;
  readonly refused: (
    field: string,
  ) => (draft: RefusedDraft | undefined) => void;
  readonly onCommit: (properties: ElementProperties) => void;
  readonly onDetails: (change: ElementDetailsChange) => void;
}) {
  const { t } = useTranslator();
  const group = useRef<HTMLFieldSetElement>(null);
  const focus = useRef<string | undefined>(undefined);
  const focusedRow = useRef<string | undefined>(undefined);
  const facts = factsOf(element);
  const recorded = facts.filter(({ value }) => value !== undefined);
  const reasoned = showsReason(element);

  useEffect(() => {
    const rowOf = (fact: string) =>
      group.current?.querySelector<HTMLElement>(`[data-fact="${fact}"]`);
    const wanted = focus.current;
    const lost = focusedRow.current;
    focus.current = undefined;
    if (wanted !== undefined && rowOf(wanted)) {
      rowOf(wanted)?.querySelector<HTMLElement>('button, input')?.focus();
    } else if (
      wanted !== undefined ||
      (lost !== undefined &&
        !rowOf(lost) &&
        !(group.current?.contains(document.activeElement) ?? false))
    ) {
      focusedRow.current = undefined;
      adding.home();
    }
  });

  const tracked = (event: FocusEvent<HTMLElement>): void => {
    const on = event.type === 'focus' ? event.target : event.relatedTarget;
    if (event.type === 'focus' || event.target.isConnected) {
      focusedRow.current =
        on !== null && event.currentTarget.contains(on)
          ? on.closest<HTMLElement>('[data-fact]')?.dataset['fact']
          : undefined;
    }
  };

  const record = (fact: Fact): void => {
    focus.current = fact.id;
    adding.onClose();
    if (fact.type === 'flag') {
      onCommit(fact.put(true));
    } else if (fact.type === 'text') {
      onCommit(fact.put(''));
    } else {
      onCommit(fact.put([]));
    }
  };
  const clear = (fact: Fact): void => {
    focus.current = fact.id;
    refused(fact.id)(undefined);
    onCommit(fact.put(undefined));
  };

  if (!adding.open && recorded.length === 0 && !reasoned) {
    return null;
  }

  return (
    <fieldset className={styles.records} ref={group}>
      <legend>{t('panel.properties')}</legend>
      <div className={styles.recordBody} onBlur={tracked} onFocus={tracked}>
        {recorded.length + (element.outOfScope ? 1 : 0) > 0 && (
          <div className={styles.factRows}>
            {recorded.map((fact) => {
              const { id } = fact;
              const label = t(fact.label);
              if (fact.type === 'flag') {
                return (
                  <FlagRow
                    clears
                    fact={id}
                    key={id}
                    label={label}
                    onCommit={(value) => {
                      if (value === undefined) {
                        clear(fact);
                      } else {
                        onCommit(fact.put(value));
                      }
                    }}
                    value={fact.value}
                  />
                );
              }
              if (fact.type === 'text') {
                return (
                  <TextRow
                    fact={id}
                    held={drafts.get(id)?.text}
                    key={id}
                    label={(speak) => speak(fact.label)}
                    onClear={() => {
                      clear(fact);
                    }}
                    onCommit={(value) => {
                      onCommit(fact.put(value));
                    }}
                    onRefused={refused(id)}
                    value={fact.value ?? ''}
                  />
                );
              }
              return (
                <RelationshipRow
                  choices={offered.filter(fact.takes)}
                  elements={elements}
                  elsewhere={elsewhere}
                  fact={id}
                  key={id}
                  label={label}
                  onClear={() => {
                    clear(fact);
                  }}
                  onCommit={(value) => {
                    onCommit(fact.put(value));
                  }}
                  value={fact.value ?? []}
                />
              );
            })}
            {element.outOfScope && (
              <FlagRow
                fact={outOfScope}
                label={t('fields.out-of-scope')}
                onCommit={(value) => {
                  focus.current = outOfScope;
                  onDetails({ outOfScope: value === true });
                }}
                value
              />
            )}
          </div>
        )}
        {reasoned && (
          <div data-fact="reasonOutOfScope">
            <ProseField
              compact
              held={drafts.get('reasonOutOfScope')?.text}
              label={(speak) => speak('fields.reason-out-of-scope')}
              look="text"
              onChange={resetAnnouncements}
              onCommit={(reasonOutOfScope) => {
                if (reasonOutOfScope !== element.reasonOutOfScope) {
                  onDetails({ reasonOutOfScope });
                }
              }}
              onRefused={refused('reasonOutOfScope')}
              placeholder={t('fields.reason-out-of-scope')}
              shownLabel={element.outOfScope ? '' : undefined}
              value={element.reasonOutOfScope}
            />
          </div>
        )}
      </div>
      {adding.open && (
        <FactPicker
          onClose={() => {
            adding.onClose();
            adding.home();
          }}
          options={[
            ...facts
              .filter(({ value }) => value === undefined)
              .map((fact) => ({
                id: fact.id,
                label: t(fact.label),
                record: () => {
                  record(fact);
                },
              })),
            ...(scoped && !element.outOfScope
              ? [
                  {
                    id: outOfScope,
                    label: t('fields.out-of-scope'),
                    record: () => {
                      focus.current = outOfScope;
                      adding.onClose();
                      onDetails({ outOfScope: true });
                    },
                  },
                ]
              : []),
          ]}
        />
      )}
    </fieldset>
  );
}

/** Whether an element's kind can hold a fact it has nothing recorded for. */
export function canRecord(element: Element, scoped: boolean): boolean {
  return (
    (scoped && !element.outOfScope) ||
    factsOf(element).some(({ value }) => value === undefined)
  );
}

function FactPicker({
  options,
  onClose,
}: {
  readonly options: readonly {
    readonly id: string;
    readonly label: string;
    readonly record: () => void;
  }[];
  readonly onClose: () => void;
}) {
  const { t } = useTranslator();
  const list = useRef<HTMLUListElement>(null);
  const [reached, setReached] = useState(options.at(0)?.id);

  useEffect(() => {
    const first = list.current?.querySelector<HTMLElement>('button');
    first?.focus();
    list.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  return (
    <div {...filteredList.root} {...ownKeys(onClose)} className={finder.found}>
      <ul
        aria-label={t('panel.properties-to-add')}
        className={finder.list}
        ref={list}
      >
        {options.map(({ id, label, record }) => (
          <li key={id}>
            <button
              {...filteredList.item}
              className={finder.option}
              onClick={record}
              onFocus={() => {
                setReached(id);
              }}
              onKeyDown={(event: KeyboardEvent<HTMLElement>) => {
                moveInList(event);
              }}
              tabIndex={id === reached ? 0 : -1}
              type="button"
            >
              {label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function factsOf(element: Element): readonly Fact[] {
  switch (element.kind) {
    case 'actor':
      return [
        {
          type: 'flag',
          id: 'providesAuthentication',
          label: 'fields.provides-authentication',
          value: element.providesAuthentication,
          put: (value) => ({ kind: 'actor', providesAuthentication: value }),
        },
      ];
    case 'process':
      return [
        {
          type: 'flag',
          id: 'handlesCardPayment',
          label: 'fields.handles-card-payments',
          value: element.handlesCardPayment,
          put: (value) => ({ kind: 'process', handlesCardPayment: value }),
        },
        {
          type: 'flag',
          id: 'handlesGoodsOrServices',
          label: 'fields.handles-goods-or-services',
          value: element.handlesGoodsOrServices,
          put: (value) => ({ kind: 'process', handlesGoodsOrServices: value }),
        },
        {
          type: 'flag',
          id: 'isWebApplication',
          label: 'fields.web-application',
          value: element.isWebApplication,
          put: (value) => ({ kind: 'process', isWebApplication: value }),
        },
        {
          type: 'text',
          id: 'privilegeLevel',
          label: 'fields.privilege-level',
          value: element.privilegeLevel,
          put: (value) => ({ kind: 'process', privilegeLevel: value }),
        },
      ];
    case 'store':
      return [
        {
          type: 'flag',
          id: 'isALog',
          label: 'fields.log-store',
          value: element.isALog,
          put: (value) => ({ kind: 'store', isALog: value }),
        },
        {
          type: 'flag',
          id: 'isEncrypted',
          label: 'fields.encrypted-storage',
          value: element.isEncrypted,
          put: (value) => ({ kind: 'store', isEncrypted: value }),
        },
        {
          type: 'flag',
          id: 'isSigned',
          label: 'fields.signed-storage',
          value: element.isSigned,
          put: (value) => ({ kind: 'store', isSigned: value }),
        },
        {
          type: 'flag',
          id: 'storesCredentials',
          label: 'fields.stores-credentials',
          value: element.storesCredentials,
          put: (value) => ({ kind: 'store', storesCredentials: value }),
        },
        {
          type: 'flag',
          id: 'storesInventory',
          label: 'fields.stores-inventory',
          value: element.storesInventory,
          put: (value) => ({ kind: 'store', storesInventory: value }),
        },
      ];
    case 'flow':
      return [
        {
          type: 'flag',
          id: 'isEncrypted',
          label: 'fields.encrypted-flow',
          value: element.isEncrypted,
          put: (value) => ({ kind: 'flow', isEncrypted: value }),
        },
        {
          type: 'flag',
          id: 'isPublicNetwork',
          label: 'fields.public-network',
          value: element.isPublicNetwork,
          put: (value) => ({ kind: 'flow', isPublicNetwork: value }),
        },
        {
          type: 'text',
          id: 'protocol',
          label: 'fields.protocol',
          value: element.protocol,
          put: (value) => ({ kind: 'flow', protocol: value }),
        },
        {
          type: 'relationship',
          id: 'trustBoundaryIds',
          label: 'fields.crossed-trust-boundaries',
          value: element.trustBoundaryIds,
          takes: ({ kind }) => kind === 'trust-boundary',
          put: (value) => ({ kind: 'flow', trustBoundaryIds: value }),
        },
      ];
    case 'trust-boundary':
      return [
        {
          type: 'relationship',
          id: 'containedElements',
          label: 'fields.contained-elements',
          value: element.containedElements,
          takes: ({ id }) => id !== element.id,
          put: (value) => ({
            kind: 'trust-boundary',
            containedElements: value,
          }),
        },
        {
          type: 'relationship',
          id: 'crossingFlows',
          label: 'fields.crossing-flows',
          value: element.crossingFlows,
          takes: ({ kind }) => kind === 'flow',
          put: (value) => ({ kind: 'trust-boundary', crossingFlows: value }),
        },
      ];
    case 'text':
      return [];
    default:
      return element satisfies never;
  }
}
