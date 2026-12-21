import { Link2Icon } from '@radix-ui/react-icons';
import { useId, useState } from 'react';
import { ChoiceField, type Choice } from '../ui/choice-field.js';
import { VisuallyHidden } from '../ui/visually-hidden.js';
import styles from './threat-panel.module.css';

type PickExistingProps<Id extends string> = {
  readonly choices: readonly Choice<Id>[];
  readonly fieldLabel: string;
  readonly actionLabel: string;
  readonly actionText: string;
  readonly reason: string;
  readonly onPick: (id: Id) => void;
};

/**
 * A filtered list of what a group can take on, beside the control that takes it on.
 * The control stays on the Tab path while nothing is chosen and is described
 * by `reason` there. The choice is cleared once it is handed back.
 */
export function PickExisting<Id extends string>({
  choices,
  fieldLabel,
  actionLabel,
  actionText,
  reason,
  onPick,
}: PickExistingProps<Id>) {
  const [chosen, setChosen] = useState<Id | undefined>(undefined);
  const offered = choices.find((choice) => choice.id === chosen);
  const reasonId = useId();

  return (
    <div className={styles.existing}>
      <ChoiceField
        choices={choices}
        label={fieldLabel}
        onCommit={setChosen}
        value={offered?.id}
      />
      <button
        aria-describedby={offered === undefined ? reasonId : undefined}
        aria-disabled={offered === undefined}
        aria-label={actionLabel}
        className={styles.recordAction}
        onClick={() => {
          if (offered !== undefined) {
            onPick(offered.id);
            setChosen(undefined);
          }
        }}
        type="button"
      >
        <Link2Icon aria-hidden="true" />
        {actionText}
      </button>
      {offered === undefined && (
        <VisuallyHidden id={reasonId}>{reason}</VisuallyHidden>
      )}
    </div>
  );
}
