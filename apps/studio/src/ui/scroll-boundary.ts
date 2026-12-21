import { useCallback, useState } from 'react';

function scrollBox(element: Element | null): Element | null {
  const parent = element?.parentElement ?? null;
  return parent === null || getComputedStyle(parent).overflowY !== 'visible'
    ? parent
    : scrollBox(parent);
}

/** The box a field scrolls in, as the boundary its list is placed within, and the ref callback that reads it from the field. */
export function useScrollBoundary(): readonly [
  Element[],
  (field: Element | null) => void,
] {
  const [boundary, setBoundary] = useState<Element[]>([]);
  const boundTo = useCallback((field: Element | null) => {
    const box = scrollBox(field);
    setBoundary(box === null ? [] : [box]);
  }, []);
  return [boundary, boundTo];
}
