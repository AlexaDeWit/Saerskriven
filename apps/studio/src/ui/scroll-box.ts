/** The nearest ancestor of `element` that clips or scrolls what is in it. */
export function scrollBox(element: Element | null): Element | null {
  const parent = element?.parentElement ?? null;
  return parent === null || getComputedStyle(parent).overflowY !== 'visible'
    ? parent
    : scrollBox(parent);
}

/** How far an overlay keeps from each edge of the window. */
export type Clearance = {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
};

const edgeGap = 4;

const filterAndOneOption = 128;

/**
 * What keeps an overlay to the sides and the top of the box `trigger` scrolls
 * in. It has the window's room below, since that box can be shorter than one
 * option, and above it too where neither side has room for one.
 */
export function paneClearance(trigger: HTMLElement | null): Clearance {
  const box = scrollBox(trigger)?.getBoundingClientRect();
  const button = trigger?.getBoundingClientRect();
  const top = box?.top ?? 0;
  const roomiest = Math.max(
    (button?.top ?? 0) - top,
    window.innerHeight - (button?.bottom ?? 0),
  );
  return {
    top: (roomiest < filterAndOneOption ? 0 : top) + edgeGap,
    right: window.innerWidth - (box?.right ?? window.innerWidth) + edgeGap,
    bottom: edgeGap,
    left: (box?.left ?? 0) + edgeGap,
  };
}
