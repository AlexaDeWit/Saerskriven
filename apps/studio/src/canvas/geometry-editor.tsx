import { resizableAxes } from '@saerskriven/canvas';
import {
  decimalsOf,
  geometryLimits,
  pointSchema,
  sizeSchema,
  storedNumber,
} from '@saerskriven/model';
import { useId, useState, type FormEvent } from 'react';
import { keeps } from '../files/capabilities.js';
import { NotKept } from '../files/not-kept.js';
import { useTranslator } from '../messages/locale.js';
import { Action } from '../store/actions.js';
import { activeDiagramId } from '../store/selectors.js';
import type { State } from '../store/state.js';
import { dispatch, modelStore } from '../store/store.js';
import { announce } from './announcements.js';
import { resizeNode } from './edits.js';
import { currentLayout, selectionPosition } from './layout.js';
import { typedDecimals } from './stored-decimals.js';
import styles from './selection-controls.module.css';

/**
 * The position and size form over the selected nodes, committing one move or
 * resize on Apply, stored at the count {@link typedDecimals} gives its
 * fields, so a number of six decimals or fewer is stored as typed. While the
 * open file's format raises a width or a height under 10, a typed one under
 * 10 is refused, and the form says why.
 */
export function GeometryEditor({
  state,
  close,
}: {
  readonly state: State;
  readonly close: () => void;
}) {
  const layout = currentLayout(state);
  const nodes = layout.nodes.filter((node) =>
    state.selection.includes(node.id),
  );
  const single =
    nodes.length === 1 && state.selection.length === 1 ? nodes[0] : undefined;
  const axes = single === undefined ? undefined : resizableAxes(single);
  const origin = selectionPosition(layout, state.selection);
  const [position, setPosition] = useState({
    x: String(origin?.x ?? 0),
    y: String(origin?.y ?? 0),
  });
  const [size, setSize] = useState({
    width: String(single?.size.width ?? 1),
    height: String(single?.size.height ?? 1),
  });
  const [refused, setRefused] = useState(false);
  const { t } = useTranslator();
  const range = keeps(state, 'small-sizes')
    ? geometryRange
    : { ...geometryRange, least: keptExtent };
  if (origin === undefined) {
    return (
      <>
        <p>{t('tools.select-node-geometry')}</p>
        <button onClick={close} type="button">
          {t('tools.close')}
        </button>
      </>
    );
  }
  const commit = (event: FormEvent) => {
    event.preventDefault();
    const at = pointSchema.safeParse({
      x: numeric(position.x),
      y: numeric(position.y),
    });
    const extent = sizeSchema.safeParse({
      width: numeric(size.width),
      height: numeric(size.height),
    });
    if (
      !at.success ||
      (single !== undefined &&
        (!extent.success ||
          (axes?.width === true && extent.data.width < range.least) ||
          (axes?.height === true && extent.data.height < range.least)))
    ) {
      setRefused(true);
      announce((speak) => speak('canvas.geometry-invalid', range));
      return;
    }
    if (single !== undefined && extent.success) {
      resizeNode(
        single,
        { position: at.data, size: extent.data },
        typedDecimals([
          at.data.x,
          at.data.y,
          extent.data.width,
          extent.data.height,
        ]),
      );
    } else {
      const offset = { x: at.data.x - origin.x, y: at.data.y - origin.y };
      const diagramId = activeDiagramId(state);
      if (diagramId !== undefined && (offset.x !== 0 || offset.y !== 0)) {
        dispatch(
          Action.MoveElements({
            diagramId,
            elementIds: state.selection,
            offset,
            decimals: typedDecimals([at.data.x, at.data.y]),
          }),
        );
      }
    }
    close();
    if (modelStore.getState().present !== state.present) {
      announce((speak) => speak('canvas.geometry-updated'));
    }
  };
  return (
    <form onSubmit={commit}>
      <h2>{t('commands.label-edit-geometry')}</h2>
      {(['x', 'y'] as const).map((axis) => (
        <NumberField
          key={axis}
          quantity={`axis-${axis}`}
          value={position[axis]}
          change={(value) => {
            setPosition({ ...position, [axis]: value });
          }}
        />
      ))}
      {(['width', 'height'] as const)
        .filter((axis) => axes?.[axis] === true)
        .map((axis) => (
          <NumberField
            key={axis}
            quantity={axis}
            value={size[axis]}
            change={(value) => {
              setSize({ ...size, [axis]: value });
            }}
          />
        ))}
      {refused && <p>{t('canvas.geometry-invalid', range)}</p>}
      {axes !== undefined && <NotKept features={['small-sizes']} />}
      <div className={styles.actions}>
        <button type="submit">{t('tools.apply-geometry')}</button>
        <button onClick={close} type="button">
          {t('tools.cancel')}
        </button>
      </div>
    </form>
  );
}

/** The range a typed coordinate lies in, as a form's refusal states it. */
export const coordinateRange = {
  low: -geometryLimits.bound,
  high: geometryLimits.bound,
} as const;

const geometryRange = {
  low: coordinateRange.low,
  high: coordinateRange.high,
  least: geometryLimits.leastExtent,
} as const;

const keptExtent = 10;

/** A typed number, where an empty field is no number at all. */
export function numeric(value: string): number {
  return value.trim() === '' ? Number.NaN : Number(value);
}

/**
 * A number input between Decrease and Increase buttons that step it by one,
 * keeping the decimals the field is written with.
 */
export function NumberField({
  quantity,
  value,
  change,
}: {
  readonly quantity: 'axis-x' | 'axis-y' | 'width' | 'height';
  readonly value: string;
  readonly change: (value: string) => void;
}) {
  const inputId = useId();
  const { t } = useTranslator();
  const label = t(`tools.${quantity}`);
  return (
    <div className={styles.field}>
      <label htmlFor={inputId}>{label}</label>
      <span>
        <button
          aria-label={t(`tools.decrease-${quantity}`)}
          onClick={() => {
            change(stepped(value, -1));
          }}
          type="button"
        >
          −
        </button>
        <input
          id={inputId}
          aria-label={label}
          type="number"
          step="any"
          value={value}
          onChange={(event) => {
            change(event.target.value);
          }}
        />
        <button
          aria-label={t(`tools.increase-${quantity}`)}
          onClick={() => {
            change(stepped(value, 1));
          }}
          type="button"
        >
          +
        </button>
      </span>
    </div>
  );
}

function stepped(value: string, by: number): string {
  const typed = numeric(value);
  return String(storedNumber(typed + by, decimalsOf(typed)));
}
