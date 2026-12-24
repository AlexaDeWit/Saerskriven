import { z } from 'zod';
import { isRecord } from './records.js';

/** The formats an import converts into a new native model. */
export const importFormatSchema = z.enum(['otm', 'tmbom']);

/** A format an import reads and no codec writes. */
export type ImportFormat = z.infer<typeof importFormatSchema>;

/**
 * The import format the root of a parsed document names, by an `otmVersion`
 * or a `$schema` key, or nothing where it names neither.
 */
export function importFormatNamed(given: unknown): ImportFormat | undefined {
  if (!isRecord(given)) {
    return undefined;
  }
  if (Object.hasOwn(given, 'otmVersion')) {
    return 'otm';
  }
  return Object.hasOwn(given, '$schema') ? 'tmbom' : undefined;
}
