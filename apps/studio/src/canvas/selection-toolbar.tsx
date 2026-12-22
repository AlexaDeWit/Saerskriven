import { useNodesStore, useViewport } from '@xyflow/react';
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { IconCommandButton } from '../commands/command-button.js';
import type { CommandId } from '../commands/registry.js';
import { ActionsMenu, MenuRule } from '../files/actions-menu.js';
import { MenuCommand } from '../files/menu-items.js';
import { useTranslator } from '../messages/locale.js';
import { useModelStore } from '../store/store.js';
import { useToolbarRow } from '../ui/toolbar-row.js';
import { CanvasToolbar } from './canvas-toolbar.js';
import { useCoarsePointer } from './coarse-pointer.js';
import { focusCanvas } from './edits.js';
import { currentLayout, selectionBounds } from './layout.js';
import styles from './handles.module.css';
import { strokeGlyph } from './stroke-glyph.js';
import toolbox from './toolbox.module.css';
import { useTool } from './tools.js';

const glyphs = {
  'align-left': <path d="M2.5 2v12M5 4h8v2.5H5zM5 9.5h5V12H5z" />,
  'align-centre': (
    <path d="M8 2v2m0 2.5v3M8 12v2M4 4h8v2.5H4zM5.5 9.5h5V12h-5z" />
  ),
  'align-right': <path d="M13.5 2v12M3 4h8v2.5H3zM6 9.5h5V12H6z" />,
  'align-top': <path d="M2 2.5h12M4 5v8h2.5V5zM9.5 5v5H12V5z" />,
  'align-middle': (
    <path d="M2 8h2m2.5 0h3M12 8h2M4 4v8h2.5V4zM9.5 5.5v5H12v-5z" />
  ),
  'align-bottom': <path d="M2 13.5h12M4 3v8h2.5V3zM9.5 6v5H12V6z" />,
  'distribute-horizontal': <path d="M2.5 2v12M13.5 2v12M6.5 4.5h3v7h-3z" />,
  'distribute-vertical': <path d="M2 2.5h12M2 13.5h12M4.5 6.5h7v3h-7z" />,
} satisfies Partial<Record<CommandId, ReactNode>>;

const groups = [
  { least: 2, commands: ['align-left', 'align-centre', 'align-right'] },
  { least: 2, commands: ['align-top', 'align-middle', 'align-bottom'] },
  { least: 3, commands: ['distribute-horizontal', 'distribute-vertical'] },
] as const;

/**
 * The toolbar under several selected elements: how many there are, the
 * commands that align and distribute them, and a menu of the rest. It waits
 * out a drag, whose elements it would trail behind.
 */
export function SelectionToolbar({
  panelCover,
}: {
  readonly panelCover: number;
}) {
  const several = useModelStore(
    (state) => state.selection.length > 1 && state.inlineEditor === undefined,
  );
  const selecting = useTool().active === 'select';
  const dragging = useNodesStore((state) =>
    state.nodes.some((node) => node.dragging),
  );

  return several && selecting && !dragging ? (
    <Toolbar panelCover={panelCover} />
  ) : null;
}

/** The items of the menu of what acts on several selected elements. */
export function SelectionActions() {
  return (
    <>
      <MenuCommand command="duplicate" />
      <MenuCommand command="copy" />
      <MenuCommand command="cut" />
      <MenuCommand command="fit-selection" />
      <MenuRule />
      <MenuCommand command="delete" />
      <MenuCommand command="delete-from-model" />
    </>
  );
}

function Toolbar({ panelCover }: { readonly panelCover: number }) {
  const { t } = useTranslator();
  const { zoom } = useViewport();
  const coarse = useCoarsePointer();
  const layout = useModelStore(currentLayout);
  const selection = useModelStore((state) => state.selection);
  const toolbar = useRef<HTMLFieldSetElement>(null);
  const countId = useId();
  const row = useToolbarRow(focusCanvas);
  const bounds = selectionBounds(layout, selection, { zoom, coarse });

  useLayoutEffect(() => {
    const drawn = toolbar.current;
    return () => {
      if (drawn?.contains(document.activeElement) === true) {
        focusCanvas();
      }
    };
  }, []);

  const nodes = layout.nodes.filter(({ id }) => selection.includes(id)).length;

  return (
    <CanvasToolbar
      anchor={{
        centreX: bounds.x + bounds.width / 2,
        top: bounds.y,
        bottom: bounds.y + bounds.height,
      }}
      labelledBy={countId}
      panelCover={panelCover}
      toolbar={toolbar}
    >
      <span className={styles.count} id={countId}>
        {t('tools.selected-count', { count: selection.length })}
      </span>
      <div
        aria-labelledby={countId}
        className={styles.buttons}
        ref={row}
        role="toolbar"
      >
        {groups.map(({ least, commands }) => (
          <div className={styles.buttonGroup} key={commands[0]}>
            {commands.map((command) => (
              <IconCommandButton
                className={toolbox.control}
                command={command}
                disabled={nodes < least}
                key={command}
                side="bottom"
              >
                {strokeGlyph(glyphs[command])}
              </IconCommandButton>
            ))}
          </div>
        ))}
        <ActionsMenu
          className={toolbox.control}
          label={t('menu.selection-actions')}
        >
          <SelectionActions />
        </ActionsMenu>
      </div>
    </CanvasToolbar>
  );
}
