import {
  useCallback,
  useId,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { Select } from 'radix-ui';

import { CappedList } from './capped-list.js';
import cursor from './cursor-row.module.css';
import styles from './enum-field.module.css';
import { OptionDetail, OptionLabel, type OptionText } from './option-text.js';
import { scrollBox } from './scroll-box.js';

/** Narrows a primitive choice to the declared options before committing. */
export function enumCommitter<Value extends string>(
  options: readonly Value[],
  onCommit: (chosen: Value) => void,
): (chosen: string) => void {
  return (chosen) => {
    const named = options.find((option) => option === chosen);
    if (named !== undefined) {
      onCommit(named);
    }
  };
}

function Listed({
  value,
  text,
  tabStop,
}: {
  readonly value: string;
  readonly text: OptionText;
  readonly tabStop: boolean;
}) {
  const textId = useId();
  return (
    <Select.Item
      aria-labelledby={textId}
      className={`${styles.item} ${cursor.row}`}
      value={value}
      tabIndex={tabStop ? 0 : -1}
    >
      <span className={styles.body} id={textId}>
        <Select.ItemText>
          <OptionLabel text={text} />
        </Select.ItemText>
        <OptionDetail text={text} />
      </span>
      <Select.ItemIndicator className={styles.indicator}>
        ✓
      </Select.ItemIndicator>
    </Select.Item>
  );
}

function grouped<Value extends string>(
  options: readonly Value[],
  groupOf: (option: Value) => string,
): (readonly [string, readonly Value[]])[] {
  const groups = new Map<string, Value[]>();
  for (const option of options) {
    const name = groupOf(option);
    groups.set(name, [...(groups.get(name) ?? []), option]);
  }
  return [...groups];
}

type EnumFieldProps<Value extends string> = {
  readonly label: string;
  readonly shownLabel?: string;
  readonly value: Value;
  readonly options: readonly Value[];
  readonly labelOf: (option: Value) => string | OptionText;
  readonly groupOf?: (option: Value) => string;
  readonly onCommit: (chosen: Value) => void;
  readonly mark?: ReactNode;
  readonly quiet?: boolean;
  readonly ref?: RefObject<HTMLButtonElement | null>;
};

/**
 * Commits a labelled choice within the containing scroll box. An empty
 * `shownLabel` hides the field label. A `quiet` one draws its choice as text,
 * after `mark` where one is given.
 */
export function EnumField<Value extends string>({
  label,
  shownLabel,
  value,
  options,
  groupOf,
  labelOf,
  onCommit,
  mark,
  quiet = false,
  ref,
}: EnumFieldProps<Value>) {
  const triggerId = useId();
  const [boundary, setBoundary] = useState<Element[]>([]);
  const bound = useCallback(
    (trigger: HTMLButtonElement | null) => {
      const box = scrollBox(trigger);
      setBoundary(box === null ? [] : [box]);
      if (ref !== undefined) {
        ref.current = trigger;
      }
    },
    [ref],
  );
  const item = (option: Value) => {
    const text = labelOf(option);
    return (
      <Listed
        key={option}
        tabStop={option === value}
        text={typeof text === 'string' ? { label: text } : text}
        value={option}
      />
    );
  };

  return (
    <div className={styles.field}>
      {shownLabel !== '' && (
        <label className={styles.label} htmlFor={triggerId}>
          {shownLabel ?? label}
        </label>
      )}
      <Select.Root
        onValueChange={enumCommitter(options, onCommit)}
        value={value}
      >
        <Select.Trigger
          aria-label={shownLabel === undefined ? undefined : label}
          className={
            quiet ? `${styles.trigger} ${styles.quiet}` : styles.trigger
          }
          id={triggerId}
          ref={bound}
        >
          {mark}
          <Select.Value />
          <Select.Icon className={styles.icon}>▾</Select.Icon>
        </Select.Trigger>
        <CappedList
          collisionBoundary={boundary}
          contentClassName={styles.content}
          viewportClassName={styles.viewport}
        >
          {groupOf === undefined
            ? options.map(item)
            : grouped(options, groupOf).map(([name, members]) => (
                <Select.Group key={name}>
                  <Select.Label className={styles.group}>{name}</Select.Label>
                  {members.map(item)}
                </Select.Group>
              ))}
        </CappedList>
      </Select.Root>
    </div>
  );
}
