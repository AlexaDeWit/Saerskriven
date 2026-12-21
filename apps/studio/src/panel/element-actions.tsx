import type { Element } from '@saerskriven/model';
import { mergeable } from '../canvas/merge-into.js';
import { MenuCommand } from '../files/menu-items.js';
import { renameable } from '../store/selectors.js';
import { useModelStore } from '../store/store.js';

/**
 * The commands that edit the one selected element, as its panel's menu holds
 * them. One that does not apply to the element is left out.
 */
export function ElementActions({ element }: { readonly element: Element }) {
  const renamable = useModelStore(renameable);
  const merging = useModelStore(mergeable);

  return (
    <>
      {renamable && <MenuCommand command="rename" />}
      {element.kind !== 'flow' && <MenuCommand command="edit-geometry" />}
      {merging && <MenuCommand command="merge-into" />}
    </>
  );
}
