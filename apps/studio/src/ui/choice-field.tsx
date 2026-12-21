import { Popover } from 'radix-ui';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import styles from './choice-field.module.css';
import cursor from './cursor-row.module.css';
import field from './enum-field.module.css';
import { FilterField } from './filter-field.js';
import {
  filteredList,
  moveInList,
  typedCharacter,
  typeInFilter,
} from './filtered-list.js';
import {
  OptionDetail,
  OptionLabel,
  optionName,
  type OptionText,
} from './option-text.js';
import { scrollBox } from './scroll-box.js';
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
 * keyboard. Up and Down open it too. Text typed on the button or in the list
 * goes to the filter, which lists the options that match it, the closest
 * first. The list keeps to the sides and the top of the box the button
 * scrolls in, and has the window's room below, since that box can be shorter
 * than one option. In a window with no room for an option that way, it may
 * cover what is above the box. It never gets shorter while it is open, so the
 * filter stays where it is as it is typed in. An option takes focus as the list is placed, before it has
 * its height, so it is scrolled to a frame later.
 */
export function ChoiceField<Id extends string>({
  label,
  choices,
  value,
  onCommit,
}: ChoiceFieldProps<Id>) {
  const [opened, setOpened] = useState<
    { readonly typed: string; readonly clear: Clearance } | undefined
  >(undefined);
  const trigger = useRef<HTMLButtonElement>(null);
  const chosen = choices.find(({ id }) => id === value);

  const openWith = (typed: string): void => {
    setOpened({ typed, clear: clearanceOf(trigger.current) });
  };

  const isOpen = opened !== undefined;
  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    const resized = (): void => {
      setOpened(
        (held) => held && { ...held, clear: clearanceOf(trigger.current) },
      );
    };
    window.addEventListener('resize', resized);
    return () => {
      window.removeEventListener('resize', resized);
    };
  }, [isOpen]);

  return (
    <Popover.Root
      onOpenChange={(open) => {
        if (open) {
          openWith('');
        } else {
          setOpened(undefined);
        }
      }}
      open={isOpen}
    >
      <Popover.Trigger
        className={field.trigger}
        data-choice-field=""
        data-placeholder={chosen === undefined ? '' : undefined}
        onKeyDown={(event) => {
          const typed = typedCharacter(event);
          if (
            typed !== undefined ||
            event.key === 'ArrowDown' ||
            event.key === 'ArrowUp'
          ) {
            event.preventDefault();
            openWith(typed ?? '');
          }
        }}
        ref={trigger}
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
        collisionPadding={opened?.clear}
        onOpenAutoFocus={focusOnOpening}
      >
        <FilteredOptions
          choices={choices}
          label={label}
          onChoose={(id) => {
            onCommit(id);
            setOpened(undefined);
          }}
          typed={opened?.typed ?? ''}
          value={chosen?.id}
        />
      </Popover.Content>
    </Popover.Root>
  );
}

type Clearance = {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
};

const edgeGap = 4;

const filterAndOneOption = 128;

function clearanceOf(trigger: HTMLElement | null): Clearance {
  const box = scrollBox(trigger)?.getBoundingClientRect();
  const button = trigger?.getBoundingClientRect();
  const top = box?.top ?? 0;
  const roomiest = Math.max(
    (button?.top ?? 0) - top,
    window.innerHeight - (button?.bottom ?? 0),
  );
  return {
    top: (roomiest < filterAndOneOption ? 0 : top) + edgeGap,
    right: window.innerWidth - (box?.right ?? window.innerWidth) + edgeGap,
    bottom: edgeGap,
    left: (box?.left ?? 0) + edgeGap,
  };
}

function focusOnOpening(event: Event): void {
  const content = event.currentTarget;
  if (!(content instanceof HTMLElement)) {
    return;
  }
  event.preventDefault();
  const filter = content.querySelector<HTMLInputElement>('[data-list-filter]');
  if (filter !== null && filter.value !== '') {
    filter.focus();
    filter.setSelectionRange(filter.value.length, filter.value.length);
    return;
  }
  const option = content.querySelector<HTMLElement>(
    '[data-list-item][tabindex="0"]',
  );
  option?.focus({ preventScroll: true });
  requestAnimationFrame(() => {
    option?.scrollIntoView({ block: 'nearest' });
  });
}

function FilteredOptions<Id extends string>({
  label,
  choices,
  value,
  typed,
  onChoose,
}: Omit<ChoiceFieldProps<Id>, 'onCommit'> & {
  readonly typed: string;
  readonly onChoose: (chosen: Id) => void;
}) {
  const [query, setQuery] = useState(typed);
  const [reached, setReached] = useState(value);
  const [cursorOn, setCursorOn] = useState<Id | undefined>(undefined);
  const [height, setHeight] = useState(0);
  const sized = useRef<HTMLDivElement>(null);
  const shown = closestFirst(choices, query, ({ text }) => ({
    name: optionName(text),
    detail: text.detail,
  }));
  const tabStop = shown.some(({ id }) => id === reached)
    ? reached
    : shown.at(0)?.id;

  return (
    <div
      className={styles.sized}
      ref={sized}
      style={{
        minBlockSize: `min(${String(height)}px, 24rem - 2px, var(--radix-popover-content-available-height) - 2px)`,
      }}
    >
      <div className={styles.filter}>
        <FilterField
          matches={shown.length}
          onChange={(next) => {
            setHeight(Math.max(height, sized.current?.offsetHeight ?? 0));
            setQuery(next);
            setReached(undefined);
            setCursorOn(undefined);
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
              onLeave={() => {
                setCursorOn(undefined);
              }}
              onChoose={() => {
                onChoose(id);
              }}
              onFocus={() => {
                setReached(id);
                setCursorOn(id);
              }}
              onPoint={() => {
                setCursorOn(id);
              }}
              reached={id === tabStop}
              text={text}
              underCursor={id === cursorOn}
            />
          ))}
        </ul>
      )}
    </div>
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
  onPoint,
  onLeave,
}: {
  readonly text: OptionText;
  readonly chosen: boolean;
  readonly reached: boolean;
  readonly underCursor: boolean;
  readonly onChoose: () => void;
  readonly onFocus: () => void;
  readonly onPoint: () => void;
  readonly onLeave: () => void;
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
        onBlur={onLeave}
        onClick={onChoose}
        onFocus={onFocus}
        onKeyDown={keyedInList}
        onPointerLeave={(event) => {
          if (document.activeElement !== event.currentTarget) {
            onLeave();
          }
        }}
        onPointerMove={(event) => {
          if (event.pointerType !== 'mouse') {
            return;
          }
          if (document.activeElement instanceof HTMLInputElement) {
            onPoint();
          } else {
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
