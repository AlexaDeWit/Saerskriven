import { severitySchema, type Severity } from '@saerskriven/model';
import type { ReactNode } from 'react';

import { severityMessages } from '../messages/enum-labels.js';
import { useTranslator } from '../messages/locale.js';
import { EnumField } from './enum-field.js';

type SeverityFieldProps = {
  readonly value: Severity;
  readonly quiet?: { readonly mark: ReactNode };
  readonly onCommit: (severity: Severity) => void;
};

/**
 * The severity of a threat, as a listbox over the model's own severity union,
 * each option under its catalogue label.
 * `quiet` draws it as text after its `mark`, with no label of its own.
 */
export function SeverityField({ value, quiet, onCommit }: SeverityFieldProps) {
  const { t } = useTranslator();

  return (
    <EnumField
      label={t('fields.severity')}
      labelOf={(option) => t(severityMessages[option])}
      mark={quiet?.mark}
      onCommit={onCommit}
      options={severitySchema.options}
      quiet={quiet !== undefined}
      shownLabel={quiet === undefined ? undefined : ''}
      value={value}
    />
  );
}
