import type { Element } from '@saerskriven/model';
import { mergeable } from '../canvas/merge-into.js';
import { useCommandSurface } from '../commands/binding.js';
import {
  commandById,
  runCommand,
  type CommandId,
} from '../commands/registry.js';
import { RegisteredMenuCommand } from '../files/menu-items.js';
import { renameable } from '../store/selectors.js';
import { useModelStore } from '../store/store.js';

/**
 * The commands that edit the one selected element, which its panel's menu and
 * the one a right click opens on the canvas both hold. One that does not apply
 * to the element is left out. All but Duplicate open a field or a card over the
 * canvas, which `onOpen` hears first, so a pane can make way for it.
 */
export function ElementActions({
  element,
  onOpen,
}: {
  readonly element: Element;
  readonly onOpen?: () => void;
}) {
  const surface = useCommandSurface();
  const renamable = useModelStore(renameable);
  const merging = useModelStore(mergeable);
  const offered: readonly CommandId[] = [
    ...(renamable ? ['rename' as const] : []),
    ...(element.kind === 'flow' ? [] : ['edit-geometry' as const]),
    'duplicate',
    ...(merging ? ['merge-into' as const] : []),
  ];

  return offered.map((id) => (
    <RegisteredMenuCommand
      entry={commandById(id)}
      key={id}
      onChoose={() => {
        if (id !== 'duplicate') {
          onOpen?.();
        }
        runCommand(commandById(id), surface);
      }}
    />
  ));
}
