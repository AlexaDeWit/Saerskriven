import { useSnap } from '../canvas/snap.js';
import { ExternalLinkIcon } from '@radix-ui/react-icons';
import { DropdownMenu } from 'radix-ui';
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { commandById } from '../commands/registry.js';
import { useTranslator } from '../messages/locale.js';
import {
  activeDiagramId,
  canRedo,
  canUndo,
  holdsUnsavedWork,
  isDirty,
  needsCloseGuard,
} from '../store/selectors.js';
import { nameOf } from '../store/state.js';
import { modelStore, useModelStore } from '../store/store.js';
import { useCloseFocus } from '../ui/close-focus.js';
import { commitTypedText, holdsUnaddedText } from '../ui/typed-text.js';
import type { ColourMode } from '../theme-preference.js';
import { notKeptIn } from './capabilities.js';
import { DiagramSwitcher } from './diagram-switcher.js';
import {
  AskingMenuCommand,
  MenuCommand,
  MenuItem,
  panelPlacement,
  RegisteredMenuCommand,
} from './menu-items.js';
import type { FileSession } from './file-commands.js';
import { RecentMenu } from './recent-menu.js';
import cursor from '../ui/cursor-row.module.css';
import styles from './menu.module.css';
import { AppearanceMenu, LanguageMenu } from './settings-menu.js';
import { Submenu, SubmenuEdge } from './submenu.js';
import { formatFiles, formatOf, formatsFrom } from './session.js';

function ProjectLink({
  href,
  children,
}: {
  readonly href: string;
  readonly children: ReactNode;
}) {
  return (
    <DropdownMenu.Item asChild className={`${styles.item} ${cursor.row}`}>
      <a href={href} rel="noopener noreferrer" target="_blank">
        <span>{children}</span>
        <ExternalLinkIcon aria-hidden="true" className={styles.externalLink} />
      </a>
    </DropdownMenu.Item>
  );
}

/** The session the items run their commands through. */
export type StudioMenuProps = {
  readonly session: FileSession;
  readonly colourMode?: ColourMode;
  readonly onColourModeChange?: (mode: ColourMode) => void;
  readonly triggerRef?: RefObject<HTMLButtonElement | null>;
};

/** The non-modal menu of the file and the app, as row one of the chrome card. */
export function StudioMenu({
  session,
  colourMode,
  onColourModeChange,
  triggerRef,
}: StudioMenuProps) {
  const dirty = useModelStore(isDirty);
  const unsaved = useModelStore(holdsUnsavedWork) || holdsUnaddedText();
  const [open, setOpen] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const { t } = useTranslator();

  useCloseGuard();
  useAsking(session.opening, unsaved, setOpen, session.cancelOpen);
  useAsking(session.closing, unsaved, setOpen, session.cancelClose);
  const cancelRecent = session.recent?.cancel ?? nothingAsked;
  useAsking(
    session.recent?.asking !== undefined,
    unsaved,
    setOpen,
    cancelRecent,
  );
  useChoosing(session.choosing, setOpen);

  const { attachPicker, cancelOpen, cancelChoice, cancelClose, receive } =
    session;

  return (
    <div className={styles.bar} ref={bar}>
      <DropdownMenu.Root
        modal={false}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) {
            cancelOpen();
            cancelClose();
            cancelChoice();
            cancelRecent();
          }
        }}
        open={open}
      >
        <DropdownMenu.Trigger
          aria-label={t(dirty ? 'menu.menu-unsaved' : 'menu.menu')}
          className={styles.burger}
          ref={triggerRef}
        >
          <span aria-hidden="true">☰</span>
          {dirty && <span aria-hidden="true" className={styles.dot} />}
        </DropdownMenu.Trigger>
        <SubmenuEdge value={bar}>
          <MenuPanel
            colourMode={colourMode ?? 'system'}
            dirty={dirty}
            onColourModeChange={onColourModeChange}
            session={session}
            unsaved={unsaved}
          />
        </SubmenuEdge>
      </DropdownMenu.Root>
      <DiagramSwitcher />
      <input
        className={styles.input}
        data-testid="file-input"
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          event.target.value = '';
          void receive(chosen);
        }}
        ref={attachPicker}
        type="file"
      />
    </div>
  );
}

type MenuPanelProps = {
  readonly colourMode: ColourMode;
  readonly dirty: boolean;
  readonly onColourModeChange?: (mode: ColourMode) => void;
  readonly session: FileSession;
  readonly unsaved: boolean;
};

function MenuPanel({
  colourMode,
  dirty,
  onColourModeChange,
  session,
  unsaved,
}: MenuPanelProps) {
  const closeFocus = useCloseFocus();
  const { t } = useTranslator();

  return (
    <DropdownMenu.Content
      tabIndex={0}
      {...closeFocus}
      {...panelPlacement}
      className={styles.panel}
    >
      <FileState dirty={dirty} />
      <DropdownMenu.Separator className={styles.rule} />
      <FileMenu session={session} unsaved={unsaved} />
      <DropdownMenu.Separator className={styles.rule} />
      <EditMenu />
      <DropdownMenu.Separator className={styles.rule} />
      <DropdownMenu.Group>
        <MenuCommand command="threat-register" />
        <MenuCommand command="model-panel" />
      </DropdownMenu.Group>
      <DropdownMenu.Separator className={styles.rule} />
      <DropdownMenu.Group>
        <AppearanceMenu mode={colourMode} onChange={onColourModeChange} />
        <LanguageMenu />
        <SnapCommand />
      </DropdownMenu.Group>
      <DropdownMenu.Separator className={styles.rule} />
      <DropdownMenu.Group>
        <MenuCommand command="shortcut-reference" />
        <ProjectLink href="https://github.com/AlexaDeWit/Saerskriven">
          {t('menu.view-source')}
        </ProjectLink>
      </DropdownMenu.Group>
    </DropdownMenu.Content>
  );
}

function FileState({ dirty }: { readonly dirty: boolean }) {
  const file = useModelStore((state) => state.file);
  const { t } = useTranslator();
  const format = formatFiles[formatOf(file)].label;

  return (
    <DropdownMenu.Group className={styles.about} data-testid="file-state">
      <p className={styles.fileName}>
        {nameOf(file, t('defaults.untitled-model'))}
      </p>
      <p className={styles.state}>
        {t(dirty ? 'menu.file-state-dirty' : 'menu.file-state-clean', {
          format,
        })}
      </p>
    </DropdownMenu.Group>
  );
}

function FileMenu({
  session,
  unsaved,
}: {
  readonly session: FileSession;
  readonly unsaved: boolean;
}) {
  const file = useModelStore((state) => state.file);
  const {
    asksFormat,
    cancelOpen,
    cancelClose,
    chooseFormat,
    choosing,
    closing,
    commands,
    confirmOpen,
    confirmClose,
    opening,
    recent,
  } = session;
  const { t } = useTranslator();
  const format = formatOf(file);
  const convertible = notKeptIn(file).size > 0;
  const askingOpen = opening && unsaved;
  const askingClose = closing && unsaved;

  return (
    <DropdownMenu.Group>
      <AskingMenuCommand
        asking={askingOpen}
        asksFirst={unsaved}
        cancel={cancelOpen}
        command="open"
        proceed={confirmOpen}
        question={t('menu.discard-and-open')}
      />
      {recent !== undefined && <RecentMenu recent={recent} unsaved={unsaved} />}
      <MenuCommand command="save" />
      <RegisteredMenuCommand
        asking={
          choosing
            ? {
                question: t('menu.save-as-format', {
                  format: formatFiles[format].label,
                }),
                answer: () => {
                  chooseFormat(format);
                },
              }
            : undefined
        }
        entry={commandById('save-as')}
        keepOpen={asksFormat && !choosing}
        onChoose={() => {
          commands.saveAs();
        }}
      />
      {choosing &&
        formatsFrom(format)
          .slice(1)
          .map((option) => (
            <MenuItem
              key={option}
              onChoose={() => {
                chooseFormat(option);
              }}
            >
              {t('menu.save-as-format', {
                format: formatFiles[option].label,
              })}
            </MenuItem>
          ))}
      {convertible && <MenuCommand command="convert" />}
      <ExportMenu />
      <AskingMenuCommand
        asking={askingClose}
        asksFirst={unsaved}
        cancel={cancelClose}
        command="close-file"
        proceed={confirmClose}
        question={t('menu.discard-and-new')}
      />
    </DropdownMenu.Group>
  );
}

function EditMenu() {
  const undoable = useModelStore(canUndo);
  const redoable = useModelStore(canRedo);
  const pasteable = useModelStore(
    (state) => activeDiagramId(state) !== undefined,
  );

  return (
    <DropdownMenu.Group>
      <MenuCommand command="undo" disabled={!undoable} />
      <MenuCommand command="redo" disabled={!redoable} />
      <MenuCommand command="paste" disabled={!pasteable} />
    </DropdownMenu.Group>
  );
}

function SnapCommand() {
  const { t } = useTranslator();
  const snapping = useSnap();

  return (
    <MenuCommand command="snap-to-grid">
      {t(snapping ? 'menu.snap-on' : 'menu.snap-off')}
    </MenuCommand>
  );
}

function ExportMenu() {
  const { t } = useTranslator();
  const nothing = useModelStore((state) => state.present.diagrams.length === 0);

  return (
    <Submenu trigger={<span>{t('menu.export')}</span>}>
      <MenuCommand command="export-diagram" disabled={nothing} />
      <MenuCommand command="export-png" disabled={nothing} />
      <MenuCommand
        command="export-register"
        description={t('menu.markdown-register-description')}
      />
      <MenuCommand
        command="export-markdown-complete"
        description={t('menu.markdown-complete-description')}
      />
      <MenuCommand command="export-typst" />
      <MenuCommand command="export-pdf" />
    </Submenu>
  );
}

function nothingAsked(): void {
  return undefined;
}

function useAsking(
  asking: boolean,
  unsaved: boolean,
  show: (open: boolean) => void,
  cancel: () => void,
): void {
  useEffect(() => {
    if (!asking) {
      return;
    }
    if (unsaved) {
      show(true);
      return;
    }
    cancel();
  }, [asking, cancel, show, unsaved]);
}

function useChoosing(choosing: boolean, show: (open: boolean) => void): void {
  useEffect(() => {
    if (choosing) {
      show(true);
    }
  }, [choosing, show]);
}

function useCloseGuard(): void {
  useEffect(() => {
    const guard = (event: BeforeUnloadEvent): void => {
      commitTypedText();
      if (needsCloseGuard(modelStore.getState())) {
        event.preventDefault();
      }
    };
    globalThis.addEventListener('beforeunload', guard);
    return () => {
      globalThis.removeEventListener('beforeunload', guard);
    };
  }, []);
}
