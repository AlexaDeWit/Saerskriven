import { exportText } from '../messages/catalogues.js';
import { translatedLocales } from '../render.fixtures.js';
import { listedCharacters, renderUndrawnWarning } from './undrawn-warning.js';

const many = Array.from(
  '\u4e00\u4e01\u4e02\u4e03\u4e04\u4e05\u4e06\u4e07\u4e08\u4e09\u4e0a\u4e0b\u4e0c\u4e0d',
);

describe('renderUndrawnWarning', () => {
  it('counts the characters and names them on one line', () => {
    expect(renderUndrawnWarning(['\u6f22', '\u2713'], 'en-CA')).toBe(
      'warning: the bundled fonts cannot draw 2 characters, which show as empty boxes: \u6f22 \u2713\n',
    );
  });

  it('writes nothing where every character is drawn', () => {
    expect(renderUndrawnWarning([], 'en-CA')).toBe('');
  });

  it.each(translatedLocales)('words the warning in %s', (locale) => {
    expect(renderUndrawnWarning(many, locale)).toBe(
      `${exportText(locale).t('warning.undrawn', { count: many.length, characters: listedCharacters(many) })}\n`,
    );
  });
});

describe('listedCharacters', () => {
  it('shows the first twelve and says there are more', () => {
    expect(listedCharacters(many)).toBe(
      `${many.slice(0, 12).join(' ')} \u2026`,
    );
    expect(listedCharacters(many.slice(0, 12))).not.toContain('\u2026');
  });
});
