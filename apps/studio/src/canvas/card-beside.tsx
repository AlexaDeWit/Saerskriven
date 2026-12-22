import type { CanvasBounds } from '@saerskriven/canvas';
import { useViewport, useViewportStore } from '@xyflow/react';
import {
  useId,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { useMeasured } from '../ui/measure.js';
import { besideBox } from './card-placement.js';
import styles from './card-beside.module.css';

/**
 * A card beside what it acts on, `bounds` in the diagram's own units: right of
 * it, or else left, below or above, whichever side has the room first, and
 * always inside the canvas left of what `panelCover` says a pane covers. It
 * stays beside it as the view pans and zooms. A press on its own ground leaves
 * focus in it, so its keys go on being its own. `heading` names what it acts on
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
  const width = useViewportStore((state) => state.width);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const room = useRef<HTMLDivElement>(null);
  const [heights, setHeights] = useState({ top: 0, bottom: 0 });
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
  useMeasured(
    room,
    ({ offsetTop: top, offsetHeight }) => {
      const bottom = top + offsetHeight;
      setHeights((previous) =>
        previous.top === top && previous.bottom === bottom
          ? previous
          : { top, bottom },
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
    { width: Math.max(width - panelCover, 0), ...heights },
  );

  return (
    <>
      <div className={styles.room} ref={room} />
      <section
        aria-labelledby={
          detail === undefined ? headingId : `${headingId} ${detailId}`
        }
        className={styles.card}
        data-pane=""
        ref={card}
        style={{ left, top }}
      >
        <div
          className={styles.body}
          onMouseDown={keepFocus}
          role="presentation"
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
        </div>
      </section>
    </>
  );
}

const controls = 'input, select, button, label, a';

const keepFocus = (event: MouseEvent<HTMLElement>): void => {
  if (event.target instanceof Element && !event.target.closest(controls)) {
    event.preventDefault();
  }
};
