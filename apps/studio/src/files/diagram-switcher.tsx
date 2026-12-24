import { DropdownMenu } from 'radix-ui';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { Diagram, DiagramId } from '@saerskriven/model';
import { useShallow } from 'zustand/react/shallow';
import { focusAddExisting, offersExisting } from '../canvas/add-existing.js';
import { announceRefusal, announceUndrawn } from '../canvas/announcements.js';
import {
  activeDiagramHolds,
  deleteActiveDiagram,
  endRenamingDiagram,
  renameActiveDiagram,
  retitleActiveDiagram,
  stepDiagram,
  switchDiagram,
  useDiagramRenaming,
} from '../canvas/diagrams.js';
import { commandForKey } from '../commands/binding.js';
import { commandById, type CommandId } from '../commands/registry.js';
import { hostPlatform } from '../commands/shortcuts.js';
import { activeDiagram } from '../store/selectors.js';
import { useModelStore } from '../store/store.js';
import { useTranslator } from '../messages/locale.js';
import { diagramTitle } from '../messages/diagram-title.js';
import { refusedName, useTextDraft } from '../ui/text-field.js';
import { useCloseFocus } from '../ui/close-focus.js';
import styles from './menu.module.css';
import {
  AskingMenuCommand,
  MenuCommand,
  panelPlacement,
  RegisteredMenuCommand,
} from './menu-items.js';
import { RadioChoices } from './radio-choices.js';

/**
 * Enter and Escape return focus to the button. A blur commits without moving
 * focus. Diagram steps on the button announce without drawing a status line.
 */
export function DiagramSwitcher() {
  const diagrams = useModelStore((state) => state.present.diagrams);
  const active = useModelStore(activeDiagram);
  const renaming = useDiagramRenaming();
  const trigger = useRef<HTMLButtonElement>(null);
  const editing = active !== undefined && renaming === active.id;
  const wasEditing = useRef(false);
  const blurred = useRef(false);
  const closeFocus = useCloseFocus(focusAddExisting);
  const addable = useModelStore(offersExisting);
  const { t } = useTranslator();

  useEffect(() => {
    if (wasEditing.current && !editing) {
      if (!blurred.current) {
        trigger.current?.focus();
      }
      blurred.current = false;
    }
    wasEditing.current = editing;
  }, [editing]);

  useEffect(() => {
    if (renaming !== undefined && renaming !== active?.id) {
      endRenamingDiagram();
    }
  }, [renaming, active]);

  if (editing) {
    return (
      <TitleField
        key={active.id}
        onClose={(by) => {
          blurred.current = by === 'blur';
          endRenamingDiagram();
        }}
        title={active.title}
      />
    );
  }
  const title =
    active === undefined ? t('menu.no-diagram') : diagramTitle(active.title, t);
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label={t('menu.diagram-named', {
          title,
        })}
        className={styles.switcher}
        data-testid="diagram-switcher"
        onKeyDown={stepUndrawn}
        ref={trigger}
      >
        {title}
      </DropdownMenu.Trigger>
      <DropdownMenu.Content
        {...closeFocus}
        {...panelPlacement}
        className={styles.panel}
        tabIndex={0}
      >
        {active !== undefined && (
          <>
            <RadioChoices
              choices={diagrams.map((diagram) => ({
                value: diagram.id,
                label: diagramTitle(diagram.title, t),
              }))}
              label={t('menu.diagram')}
              onChoose={switchDiagram}
              value={active.id}
            />
            <DropdownMenu.Separator className={styles.rule} />
          </>
        )}
        {active !== undefined && (
          <>
            <MenuCommand command="add-existing" disabled={!addable} />
            <MenuCommand command="rename-diagram" />
          </>
        )}
        {diagrams.length > 1 && (
          <OrderAndDelete active={active?.id} diagrams={diagrams} />
        )}
        <MenuCommand command="new-diagram" />
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  );
}

/**
 * The commands on the diagram on screen's place in the list, while there are
 * several. Deleting it asks first where elements would leave the model.
 */
function OrderAndDelete({
  active,
  diagrams,
}: {
  readonly active: DiagramId | undefined;
  readonly diagrams: readonly Diagram[];
}) {
  const holds = useModelStore(useShallow(activeDiagramHolds));
  const [asking, setAsking] = useState(false);
  const { t } = useTranslator();
  const asksFirst = holds.elements > 0;
  const place = diagrams.findIndex(({ id }) => id === active);

  return (
    <>
      <RegisteredMenuCommand
        disabled={place <= 0}
        entry={commandById('move-diagram-up')}
        keepOpen
      />
      <RegisteredMenuCommand
        disabled={place === diagrams.length - 1}
        entry={commandById('move-diagram-down')}
        keepOpen
      />
      <AskingMenuCommand
        asking={asking && asksFirst}
        asksFirst={asksFirst}
        cancel={() => {
          setAsking(false);
        }}
        command="delete-diagram"
        onChoose={
          asksFirst
            ? () => {
                setAsking(true);
              }
            : undefined
        }
        proceed={deleteActiveDiagram}
        question={t('menu.delete-diagram-with', {
          things: [
            t('panel.detail-elements', { count: holds.elements }),
            ...(holds.threats === 0
              ? []
              : [t('panel.threat-count', { count: holds.threats })]),
          ],
        })}
      />
    </>
  );
}

const steps: Partial<Record<CommandId, 'next' | 'previous'>> = {
  'next-diagram': 'next',
  'previous-diagram': 'previous',
};

function stepUndrawn(event: KeyboardEvent<HTMLButtonElement>): void {
  const command = commandForKey(event.nativeEvent, hostPlatform);
  const direction = command === undefined ? undefined : steps[command.id];
  if (direction !== undefined) {
    event.preventDefault();
    stepDiagram(direction, announceUndrawn);
  }
}

type TitleFieldProps = {
  readonly title: string;
  readonly onClose: (by: 'keyboard' | 'blur') => void;
};

function TitleField({ title, onClose }: TitleFieldProps) {
  const field = useRef<HTMLInputElement>(null);
  const refusalId = useId();
  const settled = useRef(false);
  const leaving = useRef(false);
  const { t } = useTranslator();
  const draft = useTextDraft(
    (speak) => speak('fields.diagram-title'),
    title,
    undefined,
    (text) => {
      if (leaving.current) {
        renameActiveDiagram(text);
      } else {
        retitleActiveDiagram(text);
      }
    },
    announceRefusal,
    refusedName,
  );

  useEffect(() => {
    settled.current = false;
    field.current?.focus();
    field.current?.select();
    return () => {
      settled.current = true;
    };
  }, []);

  const close = (by: 'keyboard' | 'blur'): void => {
    settled.current = true;
    onClose(by);
  };
  const keyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (draft.commit()) {
        close('keyboard');
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close('keyboard');
    }
  };
  const blur = (): void => {
    if (settled.current) {
      return;
    }
    leaving.current = true;
    draft.commit();
    close('blur');
  };

  return (
    <div className={styles.titleEditor}>
      <input
        aria-describedby={draft.refusal === undefined ? undefined : refusalId}
        aria-invalid={draft.refusal !== undefined}
        aria-label={t('fields.diagram-title')}
        className={styles.titleField}
        data-testid="diagram-title"
        onBlur={blur}
        onChange={(event) => {
          draft.change(event.target.value);
        }}
        onKeyDown={keyDown}
        ref={field}
        type="text"
        value={draft.text}
      />
      {draft.refusal !== undefined && (
        <p className={styles.titleRefusal} id={refusalId}>
          {draft.refusal.shown(t)}
        </p>
      )}
    </div>
  );
}
