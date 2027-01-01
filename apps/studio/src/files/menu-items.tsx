import { DropdownMenu } from 'radix-ui';
import { Fragment, useEffect, useId, useRef, type ReactNode } from 'react';
import { ControlTooltip } from '../ui/control-tooltip.js';
import { useCommandSurface } from '../commands/binding.js';
import {
  commandById,
  runCommand,
  type Command,
  type CommandId,
} from '../commands/registry.js';
import {
  hostPlatform,
  shortcutLabelText,
  shortcutText,
  type ShortcutText,
} from '../commands/shortcuts.js';
import { useTranslator } from '../messages/locale.js';
import cursor from '../ui/cursor-row.module.css';
import styles from './menu.module.css';

/**
 * Where the burger menu and the diagram switcher open their panels: under the
 * card, kept off each screen edge by the chrome band's own gutter
 * (`--saer-space-3`, at the default font size), which also narrows the width
 * Radix reports as available to the panel.
 */
export const panelPlacement = {
  align: 'start',
  collisionPadding: 12,
  sideOffset: 6,
} as const;

type MenuItemProps = {
  readonly shortcut?: ShortcutText;
  readonly children: ReactNode;
  readonly description?: string;
  readonly detail?: string;
  readonly disabled?: boolean;
  readonly keepOpen?: boolean;
  readonly onChoose: () => void;
  readonly takesFocus?: boolean;
};

function Alternatives({ shortcut }: { readonly shortcut: ShortcutText }) {
  const { t } = useTranslator();
  const separator = t('commands.either-chord', { first: '', second: '' });

  return (
    <span aria-hidden="true" className={`${styles.chord} ${styles.chords}`}>
      {shortcut.alternatives.map((chord, index) => (
        <Fragment key={index}>
          {index > 0 && separator}
          <span className={styles.alternative}>{chord}</span>
        </Fragment>
      ))}
    </span>
  );
}

/**
 * One item of the menu, its chord drawn beside it and declared for assistive
 * technology. A row too narrow for both wraps between the alternative chords,
 * never inside one. A `detail` is a line under the item that says what
 * choosing it does, where that must be read before it is chosen. `takesFocus`
 * moves focus to the item once it is set, before the menu that opens with it
 * gives focus to its first.
 */
export function MenuItem({
  shortcut,
  description,
  detail,
  children,
  disabled,
  keepOpen,
  onChoose,
  takesFocus = false,
}: MenuItemProps) {
  const row = useRef<HTMLDivElement>(null);
  const nameId = useId();
  const detailId = useId();
  useEffect(() => {
    if (takesFocus) {
      row.current?.focus();
    }
  }, [takesFocus]);
  const item = (
    <DropdownMenu.Item
      aria-describedby={detail === undefined ? undefined : detailId}
      aria-keyshortcuts={shortcut?.keyShortcuts}
      aria-labelledby={detail === undefined ? undefined : nameId}
      className={`${styles.item} ${cursor.row}`}
      disabled={disabled}
      onSelect={(event) => {
        if (keepOpen === true) {
          event.preventDefault();
        }
        onChoose();
      }}
      ref={row}
    >
      <span id={nameId}>{children}</span>
      {shortcut !== undefined && <Alternatives shortcut={shortcut} />}
      {detail !== undefined && (
        <span className={styles.detail} id={detailId}>
          {detail}
        </span>
      )}
    </DropdownMenu.Item>
  );
  return description === undefined ? (
    item
  ) : (
    <ControlTooltip content={description} side="right">
      {item}
    </ControlTooltip>
  );
}

type MenuCommandProps = {
  readonly command: CommandId;
  readonly children?: ReactNode;
  readonly description?: string;
  readonly disabled?: boolean;
};

/** A registered command as a menu item, run through the mounted surface. */
export function MenuCommand({
  command,
  children,
  disabled,
  description,
}: MenuCommandProps) {
  return (
    <RegisteredMenuCommand
      disabled={disabled}
      description={description}
      entry={commandById(command)}
    >
      {children}
    </RegisteredMenuCommand>
  );
}

type MenuQuestion = {
  readonly question: string;
  readonly answer: () => void;
};

type RegisteredMenuCommandProps = {
  readonly entry: Command;
  readonly children?: ReactNode;
  readonly description?: string;
  readonly disabled?: boolean;
  readonly keepOpen?: boolean;
  readonly onChoose?: () => void;
  readonly asking?: MenuQuestion;
};

/**
 * A command bound at render time, such as one export item per diagram.
 * `onChoose` replaces running the command through the surface. While `asking`,
 * the item shows the question without the chord, holds focus, and choosing it
 * answers.
 */
export function RegisteredMenuCommand({
  entry,
  children,
  description,
  disabled,
  keepOpen,
  onChoose,
  asking,
}: RegisteredMenuCommandProps) {
  const surface = useCommandSurface();
  const { t } = useTranslator();

  if (asking !== undefined) {
    return (
      <MenuItem
        disabled={disabled}
        keepOpen={keepOpen}
        onChoose={asking.answer}
        takesFocus
      >
        {asking.question}
      </MenuItem>
    );
  }
  return (
    <MenuItem
      disabled={disabled}
      description={description}
      keepOpen={keepOpen}
      onChoose={
        onChoose ??
        (() => {
          runCommand(entry, surface);
        })
      }
      shortcut={
        entry.shortcuts.length === 0
          ? undefined
          : shortcutText(entry.shortcuts, hostPlatform, t)
      }
    >
      {children ?? shortcutLabelText(entry.label, t)}
    </MenuItem>
  );
}

type AskingMenuCommandProps = {
  readonly asking: boolean;
  readonly asksFirst: boolean;
  readonly cancel: () => void;
  readonly command: CommandId;
  readonly onChoose?: () => void;
  readonly proceed: () => void;
  readonly question: string;
};

/**
 * A command that asks in the menu before it takes something away. While
 * `asksFirst`, choosing it leaves the menu open on `question` with a Cancel
 * under it, and choosing it again proceeds.
 */
export function AskingMenuCommand({
  asking,
  asksFirst,
  cancel,
  command,
  onChoose,
  proceed,
  question,
}: AskingMenuCommandProps) {
  const { t } = useTranslator();

  return (
    <>
      <RegisteredMenuCommand
        asking={asking ? { question, answer: proceed } : undefined}
        entry={commandById(command)}
        keepOpen={asksFirst && !asking}
        onChoose={onChoose}
      />
      {asking && <MenuItem onChoose={cancel}>{t('menu.cancel')}</MenuItem>}
    </>
  );
}
