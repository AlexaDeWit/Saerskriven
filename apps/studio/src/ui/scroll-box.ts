/** The nearest ancestor of `element` that clips or scrolls what is in it. */
export function scrollBox(element: Element | null): Element | null {
  const parent = element?.parentElement ?? null;
  return parent === null || getComputedStyle(parent).overflowY !== 'visible'
    ? parent
    : scrollBox(parent);
}
