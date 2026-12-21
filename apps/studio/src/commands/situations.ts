import type { State } from '../store/state.js';
import { selectedElementRecord } from '../store/selectors.js';
import type { CommandMessageId } from './shortcuts.js';

/** Where a person is when a shortcut works, in the order the shortcut reference lists them. */
export const situations = [
  'element',
  'anywhere',
  'tools',
  'diagram',
  'several',
  'flow',
  'drawing',
  'typing',
  'lists',
] as const;

/** One place a shortcut works in. */
export type Situation = (typeof situations)[number];

/** What the shortcut reference calls each situation. */
export const situationNames = {
  element: 'commands.situation-element',
  anywhere: 'commands.situation-anywhere',
  tools: 'commands.situation-tools',
  diagram: 'commands.situation-diagram',
  several: 'commands.situation-several',
  flow: 'commands.situation-flow',
  drawing: 'commands.situation-drawing',
  typing: 'commands.situation-typing',
  lists: 'commands.situation-lists',
} as const satisfies Record<Situation, CommandMessageId>;

/** The situation the selection puts a person in. */
export function situationOf(state: State): Situation {
  if (state.selection.length === 0) {
    return 'anywhere';
  }
  if (state.selection.length > 1) {
    return 'several';
  }
  return selectedElementRecord(state)?.kind === 'flow' ? 'flow' : 'element';
}

const needs: Partial<
  Record<
    Situation,
    { readonly first: CommandMessageId; readonly met: readonly Situation[] }
  >
> = {
  element: {
    first: 'commands.select-element-first',
    met: ['element', 'several', 'flow'],
  },
  several: { first: 'commands.select-several-first', met: ['several'] },
  flow: { first: 'commands.select-flow-first', met: ['flow'] },
};

/** What to select before the shortcuts of a situation work, where the selection does not do yet. */
export function neededFor(
  situation: Situation,
  state: State,
): CommandMessageId | undefined {
  const need = needs[situation];
  return need === undefined || need.met.includes(situationOf(state))
    ? undefined
    : need.first;
}
