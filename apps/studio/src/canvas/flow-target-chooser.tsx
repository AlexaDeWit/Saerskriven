import {
  FlowGlyph,
  type CanvasEdge,
  type CanvasNode,
  type GestureInput,
} from '@saerskriven/canvas';
import {
  addElement,
  elementsById,
  type DiagramId,
  type ElementId,
  type Model,
} from '@saerskriven/model';
import { ViewportPortal } from '@xyflow/react';
import { Result } from 'effect';
import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { useTranslator } from '../messages/locale.js';
import { ownKeys } from '../panel/adding.js';
import { distinctTexts } from '../panel/distinct-labels.js';
import { elementLabel, labelledElement } from '../panel/threats.js';
import { activeDiagramId } from '../store/selectors.js';
import { useModelStore } from '../store/store.js';
import cursor from '../ui/cursor-row.module.css';
import { FilterField } from '../ui/filter-field.js';
import { filteredList, moveInList, typeInFilter } from '../ui/filtered-list.js';
import { closestFirst } from '../ui/fuzzy-search.js';
import { OptionLabel, optionName } from '../ui/option-text.js';
import { CardBeside } from './card-beside.js';
import {
  commitFlowTarget,
  endFlow,
  headTowards,
  useConnecting,
} from './connecting.js';
import { focusElement } from './edits.js';
import { flowEnds, freshFlow } from './elements.js';
import { currentLayout } from './layout.js';
import { useBadgeMarks } from './names.js';
import { elementGlyphs } from './stroke-glyph.js';
import styles from './flow-target-chooser.module.css';

/**
 * The list of what a started flow can run to, beside the element it runs from
 * and headed with its name. It is there only while the flow waits for its
 * target. The one the keyboard or the pointer is on is drawn on the canvas by
 * {@link FlowTargetPreview}, as is the closest to what is typed, which Enter
 * chooses. Escape ends the flow and hands focus back to the
 * element, and a press or focus elsewhere ends it too.
 */
export function FlowTargetChooser({
  panelCover,
}: {
  readonly panelCover: number;
}) {
  const layout = useModelStore(currentLayout);
  const { open, from } = useConnecting();
  const source = flowEnds(layout).find(({ id }) => id === from);
  const gone = open && source === undefined;
  useEffect(() => {
    if (gone) {
      endFlow();
    }
  }, [gone]);

  return open && source !== undefined ? (
    <TargetCard key={source.id} panelCover={panelCover} source={source} />
  ) : null;
}

function TargetCard({
  source,
  panelCover,
}: {
  readonly source: CanvasNode;
  readonly panelCover: number;
}) {
  const layout = useModelStore(currentLayout);
  const facts = useModelStore((state) => state.present.elements);
  const { towards } = useConnecting();
  const [query, setQuery] = useState('');
  const card = useRef<HTMLElement>(null);
  const { t } = useTranslator();
  const known = elementsById(facts);
  const from = known.get(source.id);
  const ends = flowEnds(layout).filter(({ id }) => id !== source.id);
  const targets = distinctTexts(
    ends.flatMap((node) => {
      const element = known.get(node.id);
      return element === undefined
        ? []
        : [{ ...labelledElement(element, known, t), kind: element.kind }];
    }),
  );
  const matching = (typed: string) =>
    closestFirst(targets, typed, ([, text]) => ({
      name: optionName(text),
      detail: undefined,
    }));
  const shown = matching(query);
  const reached = shown.some(([{ id }]) => id === towards)
    ? towards
    : shown.at(0)?.[0].id;

  const leave = useEffectEvent((event: PointerEvent) => {
    if (
      !(event.target instanceof Node) ||
      card.current?.contains(event.target) !== true
    ) {
      endFlow();
    }
  });
  useEffect(() => {
    card.current?.querySelector<HTMLElement>('[data-list-item]')?.focus();
    const pressed = (event: PointerEvent): void => {
      leave(event);
    };
    document.addEventListener('pointerdown', pressed);
    return () => {
      document.removeEventListener('pointerdown', pressed);
    };
  }, []);

  return (
    <CardBeside
      bounds={{ ...source.position, ...source.size }}
      card={card}
      heading={t('tools.flow-from', {
        name: from === undefined ? '' : elementLabel(from, known, t),
      })}
      panelCover={panelCover}
    >
      <div
        {...ownKeys(() => {
          endFlow();
          focusElement(source.id);
        })}
        {...filteredList.root}
        className={styles.body}
        onBlur={({ currentTarget, relatedTarget }) => {
          if (
            relatedTarget !== null &&
            !currentTarget.contains(relatedTarget)
          ) {
            endFlow();
          }
        }}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (reached !== undefined) {
              commitFlowTarget(reached, 'keyboard', source.id);
            }
          }}
        >
          <FilterField
            matches={shown.length}
            onChange={(next) => {
              setQuery(next);
              headTowards(matching(next).at(0)?.[0].id);
            }}
            query={query}
          />
        </form>
        {targets.length === 0 && (
          <p className={styles.none}>{t('tools.no-flow-target')}</p>
        )}
        {shown.length > 0 && (
          <ul aria-label={t('tools.flow-target')} className={styles.list}>
            {shown.map(([{ id, kind }, text]) => (
              <li key={id}>
                <button
                  {...filteredList.item}
                  className={`${styles.option} ${cursor.row}`}
                  data-highlighted={id === towards ? '' : undefined}
                  onClick={({ detail }) => {
                    commitFlowTarget(id, pressedBy(detail), source.id);
                  }}
                  onFocus={() => {
                    headTowards(id);
                  }}
                  onKeyDown={keyed}
                  onPointerMove={({ pointerType }) => {
                    if (pointerType === 'mouse') {
                      headTowards(id);
                    }
                  }}
                  tabIndex={id === reached ? 0 : -1}
                  type="button"
                >
                  {kind === 'actor' || kind === 'process' || kind === 'store'
                    ? elementGlyphs[kind]
                    : null}
                  <span>
                    <OptionLabel text={text} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </CardBeside>
  );
}

/** A click counts no presses where no pointer made it. */
const pressedBy = (presses: number): GestureInput =>
  presses === 0 ? 'keyboard' : 'pointer';

const keyed = (event: KeyboardEvent<HTMLElement>): void => {
  moveInList(event);
  typeInFilter(event);
};

/** Draws the flow a chooser's list is on as it would be drawn, and marks what it would run to. */
export function FlowTargetPreview() {
  const { from, towards } = useConnecting();
  return from === undefined || towards === undefined ? null : (
    <Preview from={from} towards={towards} />
  );
}

function Preview({
  from,
  towards,
}: {
  readonly from: ElementId;
  readonly towards: ElementId;
}) {
  const model = useModelStore((state) => state.present);
  const shownOn = useModelStore((state) => state.activeDiagram);
  const layout = useModelStore(currentLayout);
  const marks = useBadgeMarks();
  const edge = useMemo(
    () => drawnFlow(model, shownOn, from, towards),
    [model, shownOn, from, towards],
  );
  const target = layout.nodes.find(({ id }) => id === towards);
  if (edge === undefined || target === undefined) {
    return null;
  }
  return (
    <ViewportPortal>
      <svg
        aria-hidden="true"
        className={styles.preview}
        data-testid="flow-preview"
      >
        <FlowGlyph blockVisible={false} edge={edge} marks={marks} />
        <rect
          height={target.size.height}
          width={target.size.width}
          x={target.position.x}
          y={target.position.y}
        />
      </svg>
    </ViewportPortal>
  );
}

function drawnFlow(
  present: Model,
  activeDiagram: DiagramId | undefined,
  from: ElementId,
  towards: ElementId,
): CanvasEdge | undefined {
  const diagramId = activeDiagramId({ present, activeDiagram });
  if (diagramId === undefined) {
    return undefined;
  }
  const flow = freshFlow(from, towards);
  return Result.match(addElement(present, diagramId, flow), {
    onFailure: () => undefined,
    onSuccess: (model) =>
      currentLayout({ present: model, activeDiagram }).edges.find(
        ({ id }) => id === flow.id,
      ),
  });
}
