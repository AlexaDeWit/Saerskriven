import { holdsUnsavedWork } from '../store/selectors.js';
import { modelStore } from '../store/store.js';
import { holdsUnaddedText } from '../ui/typed-text.js';

/**
 * Whether opening another model now loses work, which Open, Recent files and
 * New model ask about first: unsaved work in the store, text typed in a field
 * that adds something and not added, or text the model refuses.
 */
export function losesWork(): boolean {
  return holdsUnsavedWork(modelStore.getState()) || holdsUnaddedText();
}
