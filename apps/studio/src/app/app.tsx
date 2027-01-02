import { ReactFlowProvider } from '@xyflow/react';
import { useEffect, useMemo, useState } from 'react';
import { DiagramCanvas } from '../canvas/diagram-canvas.js';
import { useViewCommands } from '../canvas/view-commands.js';
import { unmeasuredCardBottom, usePaneCover } from '../canvas/viewport.js';
import { CommandSurfaceProvider } from '../commands/binding.js';
import type { CommandSurface } from '../commands/surface.js';
import {
  ShortcutReference,
  useShortcutReference,
} from '../commands/shortcut-reference.js';
import { useFileSession } from '../files/file-commands.js';
import { useTranslator } from '../messages/locale.js';
import { joinOtherTabs } from '../store/store.js';
import { useColourMode } from '../theme.js';
import { studioReleaseTag, studioVersion } from '../version.js';
import styles from './app.module.css';
import { StudioChrome } from './chrome.js';
import { useRestoreSettled } from './restore-settled.js';

/**
 * The studio shell and the provider that exposes its viewport commands. Its
 * first draw standing is what lowers the restore mark, and mounting is what
 * joins the history of the tabs already open.
 */
export function App() {
  useRestoreSettled();
  useEffect(joinOtherTabs, []);
  return (
    <ReactFlowProvider>
      <Studio />
    </ReactFlowProvider>
  );
}

function Studio() {
  const session = useFileSession();
  const paneCover = usePaneCover();
  const [cardBottom, setCardBottom] = useState(unmeasuredCardBottom);
  const view = useViewCommands(paneCover[0], cardBottom);
  const [colourMode, setColourMode] = useColourMode();
  const reference = useShortcutReference();
  const { t } = useTranslator();

  const surface = useMemo<CommandSurface>(
    () => ({
      files: session.commands,
      reference: reference.commands,
      view,
    }),
    [reference.commands, session.commands, view],
  );

  return (
    <CommandSurfaceProvider surface={surface}>
      <div className={styles.shell}>
        <main className={styles.diagram}>
          <h1 className={styles.title}>Saerskriven</h1>
          <div className={styles.stage}>
            <StudioChrome
              colourMode={colourMode}
              onCardBottom={setCardBottom}
              onColourModeChange={setColourMode}
              session={session}
              triggerRef={reference.menuTrigger}
            />
            <DiagramCanvas cardBottom={cardBottom} paneCover={paneCover} />
            <span className={styles.version} data-testid="studio-version">
              {studioReleaseTag === ''
                ? t('shell.development-version', { version: studioVersion })
                : studioVersion}
            </span>
            {reference.open && <ShortcutReference onClose={reference.close} />}
          </div>
        </main>
      </div>
    </CommandSurfaceProvider>
  );
}
