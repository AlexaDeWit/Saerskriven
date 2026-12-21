import type { ModelFeature } from '@saerskriven/formats';
import { useCommandSurface } from '../commands/binding.js';
import { commandById, runCommand } from '../commands/registry.js';
import { formatNames } from '../format-names.js';
import { useTranslator } from '../messages/locale.js';
import { useModelStore } from '../store/store.js';
import { notKeptIn } from './capabilities.js';
import styles from './not-kept.module.css';
import { formatOf } from './session.js';

/**
 * Convert to a Saerskriven model as a button, worded as the File menu words
 * it.
 */
export function ConvertButton({ className }: { readonly className?: string }) {
  const surface = useCommandSurface();
  const { t } = useTranslator();
  return (
    <button
      className={className ?? styles.convert}
      data-convert=""
      onClick={() => {
        runCommand(commandById('convert'), surface);
      }}
      type="button"
    >
      {t('commands.label-convert')}
    </button>
  );
}

/**
 * One line naming which of `features` the open file's format does not keep,
 * so the controls that would make them are left off, with Convert to a
 * Saerskriven model beside it. It draws nothing where the format keeps them
 * all.
 */
export function NotKept({
  features,
}: {
  readonly features: readonly ModelFeature[];
}) {
  const file = useModelStore((state) => state.file);
  const { t } = useTranslator();
  const off = notKeptIn(file);
  const named = features.filter((feature) => off.has(feature));
  if (named.length === 0) {
    return null;
  }
  return (
    <div className={styles.notKept} data-testid="not-kept">
      <p className={styles.reason}>
        {t('panel.not-kept', {
          format: formatNames[formatOf(file)],
          features: named.map((feature) => t(`enums.feature-${feature}`)),
        })}
      </p>
      <ConvertButton />
    </div>
  );
}
