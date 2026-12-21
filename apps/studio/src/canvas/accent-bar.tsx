import { accentParts, accentSchema, type Accent } from '@saerskriven/model';
import { IconCommandButton } from '../commands/command-button.js';
import { accentCommands } from '../commands/registry.js';
import { useState } from 'react';
import { useKeeps } from '../files/capabilities.js';
import { NotKept } from '../files/not-kept.js';
import { useTranslator } from '../messages/locale.js';
import { selectedElementRecords, selectionAccent } from '../store/selectors.js';
import { useModelStore } from '../store/store.js';
import { useToolbarRow } from '../ui/toolbar-row.js';
import { focusSelectedOrCanvas } from './edits.js';
import styles from './accent-bar.module.css';

const strengths = [true, false].map((strong) =>
  accentSchema.options.filter(
    (accent) => accentParts[accent].strong === strong,
  ),
);

const glyph = (accent: Accent | undefined) => (
  <svg
    aria-hidden="true"
    className={styles.glyph}
    data-slot={accent === undefined ? undefined : accentParts[accent].slot}
    data-strength={
      accent === undefined
        ? undefined
        : accentParts[accent].strong
          ? 'strong'
          : 'light'
    }
    viewBox="0 0 24 24"
  >
    <rect className={styles.shape} x="3" y="6" width="18" height="12" />
  </svg>
);

/**
 * The accent bar: no accent, the four strong keys and the four light ones,
 * each drawn as an element holding it. A press gives the key to every
 * selected element. The pressed swatch is the one they all hold, none is
 * pressed where they differ, and the row is disabled while nothing is
 * selected. The row is one toolbar and one Tab stop. While the open file's
 * format keeps no accent, it offers no accent alone, with the line saying
 * why and Convert, and only while the selection holds an accent or focus is
 * in it, so an accent the model already holds can be cleared and none added.
 */
export function AccentBar() {
  const shown = useModelStore(selectionAccent);
  const holds = useModelStore((state) =>
    selectedElementRecords(state).some(
      (element) => element.accent !== undefined,
    ),
  );
  const kept = useKeeps('accents');
  const [within, setWithin] = useState(false);
  const { t } = useTranslator();
  const inactive = shown === 'inactive';
  const row = useToolbarRow(focusSelectedOrCanvas);
  if (kept && within) {
    setWithin(false);
  }

  if (!kept && !holds && !within) {
    return null;
  }

  const bar = (
    <div
      aria-label={t('commands.group-accent')}
      className={styles.row}
      data-testid="accent-bar"
      ref={row}
      role="toolbar"
    >
      <IconCommandButton
        className={styles.swatch}
        command="accent-none"
        disabled={inactive}
        pressed={shown === 'none'}
        side="bottom"
      >
        {glyph(undefined)}
      </IconCommandButton>
      {kept &&
        strengths.map((accents) => (
          <span className={styles.strength} key={accents.join(' ')}>
            {accents.map((accent) => (
              <IconCommandButton
                className={styles.swatch}
                command={accentCommands[accent]}
                disabled={inactive}
                key={accent}
                pressed={shown === accent}
                side="bottom"
              >
                {glyph(accent)}
              </IconCommandButton>
            ))}
          </span>
        ))}
    </div>
  );

  if (kept) {
    return bar;
  }

  return (
    <div
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setWithin(false);
        }
      }}
      onFocus={() => {
        setWithin(true);
      }}
    >
      {bar}
      <div className={styles.notKept}>
        <NotKept features={['accents']} />
      </div>
    </div>
  );
}
