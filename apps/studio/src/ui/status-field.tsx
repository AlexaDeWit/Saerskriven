import type { ThreatStatus } from '@saerskriven/model';
import type { ReactNode } from 'react';

import { statusMessages } from '../messages/enum-labels.js';
import { useTranslator } from '../messages/locale.js';
import { EnumField } from './enum-field.js';
import { statusesByLiveRisk } from './review-order.js';

type StatusFieldProps = {
  readonly value: ThreatStatus;
  readonly quiet?: { readonly mark: ReactNode };
  readonly onCommit: (status: ThreatStatus) => void;
};

/**
 * Where a threat stands, as a listbox over the model's own status union: the
 * open threat and the six dispositions it can reach, each under its
 * catalogue label, in the order the panel lists threats.
 * `quiet` draws it as text after its `mark`, with no label of its own.
 */
export function StatusField({ value, quiet, onCommit }: StatusFieldProps) {
  const { t } = useTranslator();

  return (
    <EnumField
      label={t('fields.status')}
      labelOf={(option) => t(statusMessages[option])}
      mark={quiet?.mark}
      onCommit={onCommit}
      options={statusesByLiveRisk}
      quiet={quiet !== undefined}
      shownLabel={quiet === undefined ? undefined : ''}
      value={value}
    />
  );
}
