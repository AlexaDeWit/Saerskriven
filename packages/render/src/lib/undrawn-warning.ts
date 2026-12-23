import type { Locale } from '@saerskriven/i18n';
import { exportText } from '../messages/catalogues.js';

const shownCharacters = 12;

/**
 * The first few of `undrawn`, the characters `undrawnCharacters` answers, set
 * apart by spaces, with an ellipsis where there are more.
 */
export function listedCharacters(undrawn: readonly string[]): string {
  return [
    ...undrawn.slice(0, shownCharacters),
    ...(undrawn.length > shownCharacters ? ['…'] : []),
  ].join(' ');
}

/**
 * The warning, in `locale`'s words, for characters no bundled face draws: one
 * line with how many there are and the first few. Empty when every character
 * is drawn.
 */
export function renderUndrawnWarning(
  undrawn: readonly string[],
  locale: Locale,
): string {
  return undrawn.length > 0
    ? `${exportText(locale).t('warning.undrawn', {
        count: undrawn.length,
        characters: listedCharacters(undrawn),
      })}\n`
    : '';
}
