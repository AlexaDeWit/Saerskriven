import { Panel, useViewport, useViewportStore } from '@xyflow/react';
import { useState, type ReactNode, type RefObject } from 'react';
import { useThreatRegisterOpen } from '../panel/threat-register-state.js';
import { useMeasured } from '../ui/measure.js';
import styles from './handles.module.css';

/** What a toolbar stands beside, in the diagram's own units. */
export type ToolbarAnchor = {
  readonly centreX: number;
  readonly top: number;
  readonly bottom: number;
};

type CanvasToolbarProps = {
  readonly anchor: ToolbarAnchor;
  readonly panelCover: number;
  readonly toolbar: RefObject<HTMLFieldSetElement | null>;
  readonly label?: string;
  readonly labelledBy?: string;
  readonly describedBy?: string;
  readonly flowRoute?: boolean;
  readonly children: ReactNode;
};

/**
 * A toolbar under what it acts on, or over it where the window has no room
 * below, kept inside the canvas and clear of the panel.
 */
export function CanvasToolbar({
  anchor,
  panelCover,
  toolbar,
  label,
  labelledBy,
  describedBy,
  flowRoute = false,
  children,
}: CanvasToolbarProps) {
  const { x, y, zoom } = useViewport();
  const canvasHeight = useViewportStore((state) => state.height);
  const registerOpen = useThreatRegisterOpen();
  const [size, setSize] = useState({ width: 0, height: 0 });
  useMeasured(
    toolbar,
    (node) => {
      const { width, height } = node.getBoundingClientRect();
      setSize((previous) =>
        previous.width === width && previous.height === height
          ? previous
          : { width, height },
      );
    },
    () => {},
  );
  const left = x + anchor.centreX * zoom - size.width / 2;
  const below = y + anchor.bottom * zoom + 28;
  const top =
    below + size.height + 64 <= canvasHeight
      ? below
      : y + anchor.top * zoom - size.height - 28;

  return (
    <Panel
      position="top-left"
      className={styles.routePanel}
      style={{ right: panelCover }}
    >
      <fieldset
        aria-describedby={describedBy}
        aria-label={label}
        aria-labelledby={labelledBy}
        className={`${styles.toolbar} ${styles.routeToolbar} nodrag nopan`}
        data-bend-toolbar={flowRoute ? '' : undefined}
        data-selection-commands={flowRoute ? undefined : ''}
        inert={registerOpen}
        ref={toolbar}
        style={{
          left: `clamp(8px, ${String(left)}px, calc(100% - ${String(size.width + 8)}px))`,
          top: `clamp(var(--saer-pane-block-start), ${String(top)}px, calc(100% - ${String(size.height + 64)}px - var(--saer-pane-bar)))`,
        }}
        tabIndex={-1}
      >
        {children}
      </fieldset>
    </Panel>
  );
}
