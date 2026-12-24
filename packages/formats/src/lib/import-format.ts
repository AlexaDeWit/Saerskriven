import { z } from 'zod';
import { isRecord } from './records.js';

/** The formats an import converts into a new native model. */
export const importFormatSchema = z.enum(['otm', 'tmbom']);

/** A format an import reads and no codec writes. */
export type ImportFormat = z.infer<typeof importFormatSchema>;

const tmbomSchemaRepository =
  'https://github.com/OWASP/www-project-threat-model-library/';

/**
 * The import format the root of a parsed document names, by an `otmVersion`
 * key or by a `$schema` of the OWASP Threat Model Library, whatever its
 * release, or nothing where it names neither. A `$schema` alone names none,
 * since many files that are no threat model hold one.
 */
export function importFormatNamed(given: unknown): ImportFormat | undefined {
  if (!isRecord(given)) {
    return undefined;
  }
  if (Object.hasOwn(given, 'otmVersion')) {
    return 'otm';
  }
  const schema = given['$schema'];
  return typeof schema === 'string' && schema.startsWith(tmbomSchemaRepository)
    ? 'tmbom'
    : undefined;
}
