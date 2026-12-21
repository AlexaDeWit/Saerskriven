import type { KeyboardEvent } from 'react';
import { pressesContextualShortcut } from '../commands/contextual-shortcuts.js';
import { hostPlatform } from '../commands/shortcuts.js';

/**
 * The attributes the keys of a filtered list find its parts by: the element
 * around both parts, the filter's text field, and each item of the list.
 */
export const filteredList = {
  root: { 'data-filtered-list': '' },
  filter: { 'data-list-filter': '' },
  item: { 'data-list-item': '' },
} as const;

const itemsBeside = (part: Element): HTMLElement[] => [
  ...(part
    .closest('[data-filtered-list]')
    ?.querySelectorAll<HTMLElement>('[data-list-item]') ?? []),
];

/** Moves focus from the filter to the list's first item on ArrowDown. */
export function enterList(event: KeyboardEvent<HTMLInputElement>): void {
  const first = itemsBeside(event.currentTarget).at(0);
  if (
    !event.nativeEvent.isComposing &&
    event.key === 'ArrowDown' &&
    pressesContextualShortcut('move-in-list', event, hostPlatform) &&
    first !== undefined
  ) {
    event.preventDefault();
    first.focus();
  }
}

/** Moves focus between a list's items: Up and Down by one, stopping at the ends, Home and End to them. */
export function moveInList(event: KeyboardEvent<HTMLElement>): void {
  if (
    !pressesContextualShortcut('move-in-list', event, hostPlatform) &&
    !pressesContextualShortcut('list-ends', event, hostPlatform)
  ) {
    return;
  }
  event.preventDefault();
  const items = itemsBeside(event.currentTarget);
  const at = items.indexOf(event.currentTarget);
  const to = {
    ArrowUp: Math.max(at - 1, 0),
    ArrowDown: Math.min(at + 1, items.length - 1),
    Home: 0,
    End: items.length - 1,
  }[event.key];
  if (to !== undefined) {
    items.at(to)?.focus();
  }
}

/** The character a key press types, and undefined for a key that types none, a chord, or Space, which picks. */
export function typedCharacter({
  key,
  ctrlKey,
  metaKey,
  altKey,
}: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>):
  | string
  | undefined {
  return key.length === 1 && key !== ' ' && !ctrlKey && !metaKey && !altKey
    ? key
    : undefined;
}

/**
 * Hands text typed on a list's item to its filter: focus moves to the end of
 * the field as the key goes down, so the character lands there. Backspace
 * does the same while the filter holds text. Space stays with the item, which
 * it picks.
 */
export function typeInFilter(event: KeyboardEvent<HTMLElement>): void {
  const field = event.currentTarget
    .closest('[data-filtered-list]')
    ?.querySelector<HTMLInputElement>('[data-list-filter]');
  if (
    field === null ||
    field === undefined ||
    (event.key === 'Backspace'
      ? field.value === ''
      : typedCharacter(event) === undefined)
  ) {
    return;
  }
  field.focus();
  field.setSelectionRange(field.value.length, field.value.length);
}
