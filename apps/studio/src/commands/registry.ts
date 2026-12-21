import type { Accent } from '@saerskriven/model';
import type { StudioTranslator } from '../messages/catalogues.js';
import type { Tool } from '../canvas/tools.js';
import { commandTable, type CommandEntry } from './table.js';
import {
  describeShortcutEntries,
  type CommandMessageId,
  firedBy,
  type ChordEvent,
  type Platform,
} from './shortcuts.js';
import type { CommandSurface } from './surface.js';

/** Every command the studio offers, named once. */
export type CommandId = keyof typeof commandTable;

/**
 * One command: what it is called, what presses it, and what it then does.
 * `available` gates only the key binding: while it is false the chord is left
 * to the browser.
 */
export type Command = CommandEntry & { readonly id: CommandId };

/** Every command, in table order. */
export const commands: readonly Command[] = Object.values(commandTable);

/** The registered command for each toolbox mode. */
export const toolCommands = {
  select: 'select-tool',
  actor: 'actor-tool',
  process: 'process-tool',
  store: 'store-tool',
  note: 'note-tool',
  'boundary-box': 'boundary-box-tool',
  'boundary-curve': 'boundary-curve-tool',
  hand: 'hand-tool',
} as const satisfies Record<Tool, CommandId>;

/** The registered command that gives the selection each accent key. */
export const accentCommands = {
  s1: 'accent-s1',
  s2: 'accent-s2',
  s3: 'accent-s3',
  s4: 'accent-s4',
  l1: 'accent-l1',
  l2: 'accent-l2',
  l3: 'accent-l3',
  l4: 'accent-l4',
} as const satisfies Record<Accent, CommandId>;

/** The command `id` names. */
export function commandById(id: CommandId): Command {
  return commandTable[id];
}

/** The first command whose shortcut matches the event, in table order. */
export function commandFor(
  event: ChordEvent,
  platform: Platform,
): Command | undefined {
  return commands.find((entry) =>
    entry.shortcuts.some((chord) => firedBy(event, chord, platform)),
  );
}

/** Runs a command against the mounted surface. */
export function runCommand(entry: Command, surface: CommandSurface): void {
  entry.run(surface);
}

/** The spoken description of registered commands, each with the context it is told in. */
export function describeCommandShortcuts(
  described: readonly {
    readonly id: CommandId;
    readonly when: CommandMessageId;
  }[],
  platform: Platform,
  t: StudioTranslator['t'],
): string {
  return describeShortcutEntries(
    described.map(({ id, when }) => ({ ...commandTable[id], when })),
    platform,
    t,
  );
}
