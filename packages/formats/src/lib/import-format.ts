import { z } from 'zod';
import { isRecord } from './records.js';

/** The formats an import converts into a new native model. */
export const importFormatSchema = z.enum(['otm', 'tmbom']);

/** A format an import reads and no codec writes. */
export type ImportFormat = z.infer<typeof importFormatSchema>;

const tmbomSchema =
  /\/www-project-threat-model-library\/|(?:^|\/)threat-model\.schema\.json$/u;

/**
 * Whether a `$schema` value points at the OWASP Threat Model Library's, at any
 * release or in a local copy.
 */
export function namesTmbom(schema: string): boolean {
  return tmbomSchema.test(schema);
}

/**
 * The import format the root of a parsed document names, by an `otmVersion`
 * key or by a `$schema` that points at the OWASP Threat Model Library's, at
 * any release or address and in a local copy, or nothing where it names
 * neither. Any other `$schema` names none, since many files that are no
 * threat model hold one.
 */
export function importFormatNamed(given: unknown): ImportFormat | undefined {
  if (!isRecord(given)) {
    return undefined;
  }
  if (Object.hasOwn(given, 'otmVersion')) {
    return 'otm';
  }
  const schema = given['$schema'];
  return typeof schema === 'string' && namesTmbom(schema) ? 'tmbom' : undefined;
}
