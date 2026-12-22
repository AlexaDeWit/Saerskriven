import {
  NodeResizeControl,
  ResizeControlVariant,
  useInternalNode,
  useViewportStore,
  type OnResize,
  type OnResizeEnd,
  type OnResizeStart,
  type ResizeDragEvent,
  type ShouldResize,
} from '@xyflow/react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type TouchEvent,
} from 'react';
import { handleSides, type HandleSide, type NodeBox } from './handles.js';
import type { CanvasNode } from './layout.js';
import { svgNumber } from './numbers.js';
import { CoarsePointer, frameReachAt, viewportScale } from './resize-frame.js';
import {
  isResizeKey,
  keyboardResizeStep,
  minimumMeasuredResizeExtent,
  resizeBoxByKey,
  resizeBoxFromMeasurement,
  resizeControlsOf,
  resizeKeys,
  shiftedKeyboardResizeStep,
  type GestureInput,
  type ResizeControlPosition,
} from './resizing.js';
import { nodeTextPlacement, textPlacementCorners } from './text-placement.js';
import { resizeFrame, resizeHandle } from './tokens.js';

/** The accessible name of each resize control, which the mounting canvas words. */
export type ResizeLabels = Readonly<Record<ResizeControlPosition, string>>;

/** The mounting canvas subscribes cancellation callbacks and calls them before releasing a blurred mouse gesture. */
export const ResizeMouseCancellation = createContext<
  (cancel: () => void) => () => void
>(() => () => undefined);

type ResizeSubject = {
  readonly node: CanvasNode;
  readonly onResize: (() => void) | undefined;
  readonly onResizeEnd:
    | ((box: NodeBox, input: GestureInput) => void)
    | undefined;
};

type Gesture = ResizeDragEvent['identifier'];

type Settled = (
  pressed: CanvasNode,
  measured: NodeBox['size'],
  resized: NodeBox['size'],
) => NodeBox;

type Press = {
  readonly position: ResizeControlPosition;
  readonly subject: ResizeSubject;
  readonly measured: NodeBox['size'];
  readonly gestures: Set<Gesture>;
  extent: NodeBox['size'];
  resized: boolean;
  cancelled: boolean;
};

type NodePress = {
  readonly generation: () => number;
  readonly refuses: (
    position: ResizeControlPosition,
    gestures: readonly Gesture[],
  ) => boolean;
  readonly pressed: () => boolean;
  readonly releaseCancelled: (gestures: readonly Gesture[]) => boolean;
  readonly initial: () => Pick<Press, 'subject' | 'measured'> | undefined;
  readonly start: (
    position: ResizeControlPosition,
    gesture: Gesture,
    measured: NodeBox['size'],
  ) => void;
  readonly holds: (
    position: ResizeControlPosition,
    gesture: Gesture,
  ) => boolean;
  readonly resize: (
    position: ResizeControlPosition,
    extent: NodeBox['size'],
  ) => void;
  readonly end: (
    position: ResizeControlPosition,
    gesture: Gesture,
    cancelled: boolean,
    settled: Settled,
  ) => void;
  readonly unmount: (position: ResizeControlPosition) => void;
};

/**
 * Controls from {@link resizeControlsOf} resize side axes or both corner
 * axes. `onResizeEnd` receives position, size and input together. Pointer
 * resizes use the node and callbacks from the render their press began on.
 * A press with no resize sends no end, since React Flow's measured extent
 * rounds fractional sizes to whole pixels.
 *
 * Buttons claim all arrow keys, including those off their axes or blocked by
 * `minimumNodeExtent`, so React Flow cannot move the selection with them. A
 * key on a control's axis that the least extent blocks calls
 * `onResizeRefused`, and a key off its axis calls nothing.
 *
 * One control holds the press. Fingers on it join, while other controls and
 * arrow keys wait. The last release ends the resize. Touch cancellation or
 * control unmount without a mouse restores its starting box. The mounting
 * canvas signals window blur through {@link ResizeMouseCancellation}, ending
 * a held mouse press and its joined touches with its starting box instead.
 * Later moves and releases from those inputs change nothing. A mouse press
 * outlives its control until release or blur.
 * Blur renews the controls' callbacks to retire their d3 gestures. Cancelled
 * touch releases prevent the browser's compatibility mouse events.
 *
 * A lost release without blur leaves the press held. Its only pointer pressing
 * again restores the box and starts anew, from the extent still on screen.
 *
 * Every control lies outside the element, on a frame around it: corner
 * handles outside their corners and side targets in strips along the sides,
 * so no two controls' targets share a point, and none covers a connection
 * handle, at any size or zoom. A boundary curve's frame sits
 * `resizeHandle.curveGap` outside its points, clear of a handle on a point
 * there, and its strips stop short of its name where {@link sideStripEnds}
 * finds room.
 */
export function ResizeControls({
  labels,
  node,
  onResize,
  onResizeEnd,
  onResizeRefused,
  visible,
}: ResizeSubject & {
  readonly labels: ResizeLabels;
  readonly onResizeRefused: (() => void) | undefined;
  readonly visible: boolean;
}): ReactElement {
  const { press, generation } = useNodePress({ node, onResize, onResizeEnd });
  const scale = useViewportStore(viewportScale);
  const coarse = useContext(CoarsePointer);
  const frameReach = frameReachAt(scale, coarse);
  return (
    <>
      {resizeControlsOf(node).map((position) => (
        <ResizeControl
          key={position}
          generation={generation}
          label={labels[position]}
          node={node}
          onResizeEnd={onResizeEnd}
          onResizeRefused={onResizeRefused}
          position={position}
          press={press}
          scale={scale}
          frameReach={frameReach}
          visible={visible}
        />
      ))}
    </>
  );
}

function useNodePress(subject: ResizeSubject) {
  const subscribeCancellation = useContext(ResizeMouseCancellation);
  const rendered = useRef({ subject, subscribeCancellation });
  const press = useRef<Press>(undefined);
  const unsubscribeCancellation = useRef<(() => void) | undefined>(undefined);
  const [generation, setGeneration] = useState(0);
  useLayoutEffect(() => {
    rendered.current = { subject, subscribeCancellation };
  });

  const [nodePress] = useState((): NodePress => {
    let activeGeneration = 0;
    const cancelledTouches = new Set<Gesture>();
    const settle = (settled: Settled): void => {
      const held = press.current;
      if (held === undefined || held.gestures.size > 0) {
        return;
      }
      press.current = undefined;
      unsubscribeCancellation.current?.();
      unsubscribeCancellation.current = undefined;
      if (held.resized) {
        const box = held.cancelled ? ownBox : settled;
        held.subject.onResizeEnd?.(
          box(held.subject.node, held.measured, held.extent),
          'pointer',
        );
      }
    };
    return {
      generation: () => activeGeneration,
      refuses: (position, gestures) =>
        press.current !== undefined &&
        press.current.position !== position &&
        !gestures.some((gesture) => press.current?.gestures.has(gesture)),
      pressed: () => press.current !== undefined,
      initial: () => press.current,
      releaseCancelled: (gestures) => {
        let cancelled = false;
        for (const gesture of gestures) {
          cancelled = cancelledTouches.delete(gesture) || cancelled;
        }
        return cancelled;
      },
      start: (position, gesture, measured) => {
        cancelledTouches.delete(gesture);
        if (press.current?.gestures.delete(gesture) === true) {
          settle(ownBox);
        }
        press.current ??= {
          position,
          subject: rendered.current.subject,
          measured,
          extent: measured,
          gestures: new Set(),
          resized: false,
          cancelled: false,
        };
        if (press.current.position === position) {
          press.current.gestures.add(gesture);
          if (
            gesture === 'mouse' &&
            unsubscribeCancellation.current === undefined
          ) {
            unsubscribeCancellation.current =
              rendered.current.subscribeCancellation(() => {
                if (press.current !== undefined) {
                  press.current.cancelled = true;
                  dropTouches(press.current.gestures, cancelledTouches);
                  press.current.gestures.clear();
                  settle(ownBox);
                  activeGeneration += 1;
                  setGeneration(activeGeneration);
                }
              });
          }
        }
      },
      holds: (position, gesture) =>
        press.current?.position === position &&
        press.current.gestures.has(gesture),
      resize: (position, extent) => {
        if (press.current?.position === position) {
          press.current.resized = true;
          press.current.extent = extent;
          press.current.subject.onResize?.();
        }
      },
      end: (position, gesture, cancelled, settled) => {
        if (
          press.current?.position === position &&
          press.current.gestures.delete(gesture)
        ) {
          press.current.cancelled ||= cancelled;
          settle(settled);
        }
      },
      unmount: (position) => {
        if (press.current?.position === position) {
          dropTouches(press.current.gestures);
          settle(ownBox);
        }
      },
    };
  });
  return { press: nodePress, generation };
}

function ResizeControl({
  generation,
  label,
  node,
  onResizeEnd,
  onResizeRefused,
  position,
  press,
  scale,
  frameReach,
  visible,
}: Pick<ResizeSubject, 'node' | 'onResizeEnd'> & {
  readonly scale: number;
  readonly frameReach: number;
  readonly generation: number;
  readonly label: string;
  readonly onResizeRefused: (() => void) | undefined;
  readonly position: ResizeControlPosition;
  readonly press: NodePress;
  readonly visible: boolean;
}): ReactElement {
  const internal = useInternalNode(node.id);
  const initial = press.initial();
  const size = initial?.subject.node.size ?? node.size;
  const measurement = initial?.measured ?? internal?.measured;
  const start = useCallback<OnResizeStart>(
    (event, extent) => {
      if (generation === press.generation()) {
        press.start(position, event.identifier, extent);
      }
    },
    [generation, position, press],
  );
  const holds = useCallback<ShouldResize>(
    (event): boolean => press.holds(position, event.identifier),
    [position, press],
  );
  const resize = useCallback<OnResize>(
    (_, extent): void => {
      press.resize(position, extent);
    },
    [position, press],
  );
  const end = useCallback<OnResizeEnd>(
    (event) => {
      press.end(
        position,
        event.identifier,
        cancels(event),
        (pressed, measured, extent) =>
          resizeBoxFromMeasurement(pressed, position, measured, extent),
      );
    },
    [position, press],
  );
  useEffect(
    () => () => {
      press.unmount(position);
    },
    [position, press],
  );
  const refuse = (event: MouseEvent | TouchEvent): void => {
    if (press.refuses(position, pressing(event))) {
      event.stopPropagation();
    }
  };
  const release = (event: TouchEvent): void => {
    if (press.releaseCancelled(pressing(event)) && event.cancelable) {
      event.preventDefault();
    }
  };
  const keyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (!isResizeKey(event.key)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const { key } = event;
    const box = resizeBoxByKey(
      node,
      position,
      key,
      event.shiftKey ? shiftedKeyboardResizeStep : keyboardResizeStep,
    );
    if (press.pressed()) {
      return;
    }
    if (box !== undefined) {
      onResizeEnd?.(box, 'keyboard');
    } else if (resizeControlKeys[position].some((used) => used === key)) {
      onResizeRefused?.();
    }
  };

  return (
    <span
      onMouseDownCapture={refuse}
      onTouchCancelCapture={release}
      onTouchEndCapture={release}
      onTouchStartCapture={refuse}
      style={wholeControl}
    >
      <NodeResizeControl
        minHeight={minimumMeasuredResizeExtent(
          size.height,
          measurement?.height ?? 0,
        )}
        minWidth={minimumMeasuredResizeExtent(
          size.width,
          measurement?.width ?? 0,
        )}
        onResize={resize}
        onResizeEnd={end}
        onResizeStart={start}
        position={position}
        resizeDirection={
          position === 'left' || position === 'right'
            ? 'horizontal'
            : position === 'top' || position === 'bottom'
              ? 'vertical'
              : undefined
        }
        shouldResize={holds}
        style={controlStyle(node, position, visible, scale, frameReach)}
        variant={
          sideControls.has(position)
            ? ResizeControlVariant.Line
            : ResizeControlVariant.Handle
        }
      >
        <button
          aria-keyshortcuts={resizeControlKeys[position].join(' ')}
          aria-label={label}
          onKeyDown={keyDown}
          type="button"
        />
      </NodeResizeControl>
    </span>
  );
}

const wholeControl: CSSProperties = { display: 'contents' };

function pressing(event: MouseEvent | TouchEvent): readonly Gesture[] {
  return 'changedTouches' in event
    ? Array.from(event.changedTouches, (touch) => touch.identifier)
    : ['mouse'];
}

function cancels({ sourceEvent }: ResizeDragEvent): boolean {
  const source: unknown = sourceEvent;
  return source instanceof Event && source.type === 'touchcancel';
}

function dropTouches(gestures: Set<Gesture>, discarded?: Set<Gesture>): void {
  for (const gesture of gestures) {
    if (gesture !== 'mouse') {
      discarded?.add(gesture);
      gestures.delete(gesture);
    }
  }
}

function ownBox({ position, size }: CanvasNode): NodeBox {
  return { position, size };
}

const verticalKeys = resizeKeys.filter(
  (key) => key === 'ArrowUp' || key === 'ArrowDown',
);

const horizontalKeys = resizeKeys.filter(
  (key) => key === 'ArrowLeft' || key === 'ArrowRight',
);

const resizeControlKeys = {
  top: verticalKeys,
  right: horizontalKeys,
  bottom: verticalKeys,
  left: horizontalKeys,
  'top-left': resizeKeys,
  'top-right': resizeKeys,
  'bottom-right': resizeKeys,
  'bottom-left': resizeKeys,
} as const satisfies Record<ResizeControlPosition, readonly string[]>;

const sideControls = new Set<ResizeControlPosition>(handleSides);

type FrameStyle = CSSProperties & Record<`--saer-resize-${string}`, string>;

/**
 * How far a side's strip stops short of each end of the frame's side, in the
 * node's units along the strip from its top or left end. A left or right
 * strip stops `resizeFrame.overLine` short of both ends, where the top and
 * bottom strips cross the drawn line, so no two strips share a point. On a
 * boundary curve whose name's box lies across a strip, the strip keeps the
 * longer run beside the name, from its corner to two units short of the
 * name's edge, which leaves room for the browser's own measure of the text.
 * A run shorter than the frame's thickness grows to that length, over the
 * name's edge, so the side still takes a press at its centre however wide
 * the name. `scale` and `frameReach` are the frame's zoomed-out scale and its
 * thickness in the node's units, as the controls draw them.
 */
export function sideStripEnds(
  node: CanvasNode,
  side: HandleSide,
  scale: number,
  frameReach: number,
): { readonly start: number; readonly end: number } {
  const corner = side === 'left' || side === 'right' ? resizeFrame.overLine : 0;
  const whole = { start: corner, end: corner };
  if (node.kind !== 'boundary-curve') {
    return whole;
  }
  const [from, to] = textPlacementCorners(nodeTextPlacement(node));
  if (from === undefined || to === undefined) {
    return whole;
  }
  const out = resizeHandle.curveGap * scale;
  const across = side === 'top' || side === 'bottom' ? 'y' : 'x';
  const along = across === 'y' ? 'x' : 'y';
  const extent = across === 'y' ? node.size.height : node.size.width;
  const length =
    (across === 'y' ? node.size.width : node.size.height) + out * 2;
  const [stripFrom, stripTo] =
    side === 'top' || side === 'left'
      ? [-out - frameReach, -out + resizeFrame.overLine]
      : [extent + out - resizeFrame.overLine, extent + out + frameReach];
  const nameFrom = from[along] + out - nameClearance;
  const nameTo = to[along] + out + nameClearance;
  if (
    to[across] + nameClearance <= stripFrom ||
    from[across] - nameClearance >= stripTo ||
    nameTo <= corner ||
    nameFrom >= length - corner
  ) {
    return whole;
  }
  const before = Math.max(nameFrom, corner);
  const after = Math.max(length - nameTo, corner);
  const kept = Math.max(before, after, frameReach + corner);
  return before >= after
    ? { start: corner, end: length - kept }
    : { start: length - kept, end: corner };
}

const nameClearance = 2;

function controlStyle(
  node: CanvasNode,
  position: ResizeControlPosition,
  visible: boolean,
  scale: number,
  frameReach: number,
): FrameStyle {
  const gap = node.kind === 'boundary-curve' ? resizeHandle.curveGap : 0;
  const frame: FrameStyle = {
    '--saer-resize-scale': String(scale),
    '--saer-resize-out': `${svgNumber(gap * scale)}px`,
    ...(visible ? {} : { visibility: 'hidden' }),
  };
  if (!isSide(position)) {
    return { ...frame, ...outsideCorner(position, gap) };
  }
  const short = sideStripEnds(node, position, scale, frameReach);
  return {
    ...frame,
    '--saer-resize-start': `${svgNumber(short.start)}px`,
    '--saer-resize-end': `${svgNumber(short.end)}px`,
  };
}

function isSide(position: ResizeControlPosition): position is HandleSide {
  return sideControls.has(position);
}

function outsideCorner(
  position: ResizeControlPosition,
  gapSize: number,
): CSSProperties {
  const gap = `${svgNumber(gapSize)}px`;
  const before = {
    shift: `calc(-100% - ${gap})`,
    about: `calc(100% + ${gap})`,
  };
  const after = { shift: gap, about: `-${gap}` };
  const across = position.endsWith('left') ? before : after;
  const down = position.startsWith('top') ? before : after;
  return {
    translate: `${across.shift} ${down.shift}`,
    transformOrigin: `${across.about} ${down.about}`,
  };
}
