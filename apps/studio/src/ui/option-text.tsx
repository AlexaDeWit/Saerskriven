import styles from './option-text.module.css';

/** The visible label, suffix and detail form the option's accessible name. */
export type OptionText = {
  readonly label: string;
  readonly suffix?: string;
  readonly detail?: string;
};

/** An option's label and the suffix that tells it from a like one. */
export function optionName({ label, suffix }: OptionText): string {
  return suffix === undefined ? label : `${label} ${suffix}`;
}

/** An option's label, cut at two lines, and its suffix on a line of its own, as the option and its field both draw them. */
export function OptionLabel({ text }: { readonly text: OptionText }) {
  return (
    <>
      <span className={styles.text} data-option-label>
        {text.label}
      </span>
      {text.suffix !== undefined && (
        <>
          {' '}
          <span className={styles.suffix} data-option-suffix>
            {text.suffix}
          </span>
        </>
      )}
    </>
  );
}

/** The line under an option's label, where it has one. */
export function OptionDetail({ text }: { readonly text: OptionText }) {
  return text.detail === undefined ? null : (
    <>
      {' '}
      <span className={styles.detail} data-option-detail>
        {text.detail}
      </span>
    </>
  );
}
