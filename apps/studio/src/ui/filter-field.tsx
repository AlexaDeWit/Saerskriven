import { useId } from 'react';
import { useTranslator } from '../messages/locale.js';
import fieldLabel from './field-label.module.css';
import styles from './filter-field.module.css';
import { enterList, filteredList } from './filtered-list.js';
import { LiveRegion } from './live-region.js';
import { VisuallyHidden } from './visually-hidden.js';

/**
 * The field that filters the list it heads. While it holds text, a status
 * says how many options match, and draws it where none does. ArrowDown moves
 * focus into the list.
 */
export function FilterField({
  query,
  matches,
  onChange,
}: {
  readonly query: string;
  readonly matches: number;
  readonly onChange: (query: string) => void;
}) {
  const { t } = useTranslator();
  const inputId = useId();
  return (
    <div>
      <div className={styles.field}>
        <label className={fieldLabel.label} htmlFor={inputId}>
          {t('fields.filter')}
        </label>
        <input
          {...filteredList.filter}
          autoComplete="off"
          className={styles.input}
          id={inputId}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          onKeyDown={enterList}
          spellCheck={false}
          type="text"
          value={query}
        />
      </div>
      <LiveRegion testId="filter-matches">
        {query.trim() === '' ? null : matches === 0 ? (
          <p className={styles.none}>{t('fields.no-match')}</p>
        ) : (
          <VisuallyHidden>
            {t('fields.matches-shown', { count: matches })}
          </VisuallyHidden>
        )}
      </LiveRegion>
    </div>
  );
}
