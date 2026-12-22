import type { CanvasBounds } from '@saerskriven/canvas';
import { useStore, useViewport } from '@xyflow/react';
import { useId, useState, type ReactNode, type RefObject } from 'react';
import { useMeasured } from '../ui/measure.js';
import { besideBox } from './card-placement.js';
import styles from './card-beside.module.css';
import { clearOfPanel } from './viewport.js';

/**
 * A card beside what it acts on, `bounds` in the diagram's own units: right of
 * it, or else left, below or above, whichever side has the room first, and
 * always inside the canvas left of what `panelCover` says a pane covers. It
 * stays beside it as the view pans and zooms. `heading` names what it acts on
 * and `detail`, where given, says what it does to it.
 */
export function CardBeside({
  bounds,
  panelCover,
  heading,
  detail,
  card,
  children,
}: {
  readonly bounds: CanvasBounds;
  readonly panelCover: number;
  readonly heading: string;
  readonly detail?: string;
  readonly card: RefObject<HTMLElement | null>;
  readonly children: ReactNode;
}) {
  const { x, y, zoom } = useViewport();
  const width = useStore((state) => state.width);
  const height = useStore((state) => state.height);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const headingId = useId();
  const detailId = useId();
  useMeasured(
    card,
    (node) => {
      const drawn = node.getBoundingClientRect();
      setSize((previous) =>
        previous.width === drawn.width && previous.height === drawn.height
          ? previous
          : { width: drawn.width, height: drawn.height },
      );
    },
    () => {},
  );
  const { left, top } = besideBox(
    {
      minX: x + bounds.x * zoom,
      minY: y + bounds.y * zoom,
      maxX: x + (bounds.x + bounds.width) * zoom,
      maxY: y + (bounds.y + bounds.height) * zoom,
    },
    size,
    clearOfPanel({ width, height }, panelCover),
  );

  return (
    <section
      aria-labelledby={
        detail === undefined ? headingId : `${headingId} ${detailId}`
      }
      className={styles.card}
      data-pane=""
      ref={card}
      style={{
        left,
        top: `clamp(var(--saer-pane-block-start), ${String(top)}px, max(var(--saer-pane-block-start), 100% - 4rem - var(--saer-pane-bar) - ${String(size.height)}px))`,
      }}
    >
      <h2 className={styles.heading} id={headingId}>
        {heading}
      </h2>
      {detail !== undefined && (
        <p className={styles.detail} id={detailId}>
          {detail}
        </p>
      )}
      {children}
    </section>
  );
}
