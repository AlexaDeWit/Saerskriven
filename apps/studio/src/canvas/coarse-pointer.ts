import { useSyncExternalStore } from 'react';

const coarsePointerQuery = '(pointer: coarse)';

/**
 * Whether the primary pointer is coarse now, by the `(pointer: coarse)` query
 * the token sheet's `--saer-resize-frame` follows.
 */
export function prefersCoarsePointer(): boolean {
  return window.matchMedia(coarsePointerQuery).matches;
}

/** {@link prefersCoarsePointer}, rendered again when the pointer changes. */
export function useCoarsePointer(): boolean {
  return useSyncExternalStore(subscribeToPointer, prefersCoarsePointer);
}

function subscribeToPointer(changed: () => void): () => void {
  const query = window.matchMedia(coarsePointerQuery);
  query.addEventListener('change', changed);
  return () => {
    query.removeEventListener('change', changed);
  };
}
