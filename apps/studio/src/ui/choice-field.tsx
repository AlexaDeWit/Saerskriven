import { Popover } from 'radix-ui';
import { useId, useState, type KeyboardEvent } from 'react';
import styles from './choice-field.module.css';
import cursor from './cursor-row.module.css';
import field from './enum-field.module.css';
import { FilterField } from './filter-field.js';
import { filteredList, moveInList, typeInFilter } from './filtered-list.js';
import {
  OptionDetail,
  OptionLabel,
  optionName,
  type OptionText,
} from './option-text.js';
import { useScrollBoundary } from './scroll-boundary.js';
import { closestFirst } from './fuzzy-search.js';
import { VisuallyHidden } from './visually-hidden.js';

/** One thing a filtered field offers: the id it hands back and how its option reads. */
export type Choice<Id extends string> = {
  readonly id: Id;
  readonly text: OptionText;
};

type ChoiceFieldProps<Id extends string> = {
  readonly label: string;
  readonly choices: readonly Choice<Id>[];
  readonly value: Id | undefined;
  readonly onCommit: (chosen: Id) => void;
};

/**
 * A button that opens a list of options under a filter, for a choice among
 * everything a model holds. It shows `label` until something is chosen, and
 * its name leads with it after. Opening it puts focus on the chosen option,
 * or else the first, and never on the filter, so a touch screen raises no
 * keyboard. Up and Down open it too. Text typed there goes to the filter,
 * which lists the options that match it, the closest first.
 */
export function ChoiceField<Id extends string>({
  label,
  choices,
  value,
  onCommit,
}: ChoiceFieldProps<Id>) {
  const [open, setOpen] = useState(false);
  const [boundary, boundTo] = useScrollBoundary();
  const chosen = choices.find(({ id }) => id === value);

  return (
    <Popover.Root onOpenChange={setOpen} open={open}>
      <Popover.Trigger
        className={field.trigger}
        data-placeholder={chosen === undefined ? '' : undefined}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setOpen(true);
          }
        }}
        ref={boundTo}
      >
        <span className={styles.shown}>
          {chosen === undefined ? (
            label
          ) : (
            <>
              <VisuallyHidden>{label}</VisuallyHidden>{' '}
              <OptionLabel text={chosen.text} />
            </>
          )}
        </span>
        <span aria-hidden="true" className={field.icon}>
          ▾
        </span>
      </Popover.Trigger>
      <Popover.Content
        {...filteredList.root}
        align="start"
        aria-label={label}
        className={styles.content}
        collisionBoundary={boundary}
        collisionPadding={4}
        onOpenAutoFocus={focusTabStop}
      >
        <FilteredOptions
          choices={choices}
          label={label}
          onChoose={(id) => {
            onCommit(id);
            setOpen(false);
          }}
          value={chosen?.id}
        />
      </Popover.Content>
    </Popover.Root>
  );
}

/** The list takes its height as it is placed, after focus, so the option is scrolled to a frame later. */
function focusTabStop(event: Event): void {
  const content = event.currentTarget;
  if (content instanceof HTMLElement) {
    event.preventDefault();
    const option = content.querySelector<HTMLElement>(
      '[data-list-item][tabindex="0"]',
    );
    option?.focus({ preventScroll: true });
    requestAnimationFrame(() => {
      option?.scrollIntoView({ block: 'nearest' });
    });
  }
}

function FilteredOptions<Id extends string>({
  label,
  choices,
  value,
  onChoose,
}: Omit<ChoiceFieldProps<Id>, 'onCommit'> & {
  readonly onChoose: (chosen: Id) => void;
}) {
  const [query, setQuery] = useState('');
  const [reached, setReached] = useState(value);
  const [inList, setInList] = useState(false);
  const shown = closestFirst(choices, query, ({ text }) => ({
    name: optionName(text),
    detail: text.detail,
  }));
  const tabStop = shown.some(({ id }) => id === reached)
    ? reached
    : shown.at(0)?.id;

  return (
    <>
      <div className={styles.filter}>
        <FilterField
          matches={shown.length}
          onChange={(next) => {
            setQuery(next);
            setReached(undefined);
          }}
          query={query}
        />
      </div>
      {shown.length > 0 && (
        <ul aria-label={label} className={styles.list}>
          {shown.map(({ id, text }) => (
            <Option
              chosen={id === value}
              key={id}
              onBlur={() => {
                setInList(false);
              }}
              onChoose={() => {
                onChoose(id);
              }}
              onFocus={() => {
                setReached(id);
                setInList(true);
              }}
              reached={id === tabStop}
              text={text}
              underCursor={inList && id === tabStop}
            />
          ))}
        </ul>
      )}
    </>
  );
}

const keyedInList = (event: KeyboardEvent<HTMLElement>): void => {
  moveInList(event);
  typeInFilter(event);
};

function Option({
  text,
  chosen,
  reached,
  underCursor,
  onChoose,
  onFocus,
  onBlur,
}: {
  readonly text: OptionText;
  readonly chosen: boolean;
  readonly reached: boolean;
  readonly underCursor: boolean;
  readonly onChoose: () => void;
  readonly onFocus: () => void;
  readonly onBlur: () => void;
}) {
  const textId = useId();
  return (
    <li className={styles.row}>
      <button
        {...filteredList.item}
        aria-current={chosen ? 'true' : undefined}
        aria-labelledby={textId}
        className={`${field.item} ${cursor.row} ${styles.option}`}
        data-highlighted={underCursor ? '' : undefined}
        data-state={chosen ? 'checked' : 'unchecked'}
        onBlur={onBlur}
        onClick={onChoose}
        onFocus={onFocus}
        onKeyDown={keyedInList}
        onPointerMove={(event) => {
          if (event.pointerType === 'mouse') {
            event.currentTarget.focus({ preventScroll: true });
          }
        }}
        tabIndex={reached ? 0 : -1}
        type="button"
      >
        <span className={field.body} id={textId}>
          <span>
            <OptionLabel text={text} />
          </span>
          <OptionDetail text={text} />
        </span>
        {chosen && (
          <span aria-hidden="true" className={field.indicator}>
            ✓
          </span>
        )}
      </button>
    </li>
  );
}
