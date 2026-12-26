import {
  closestFirst,
  holding,
  inGivenOrder,
  wordsTyped,
  type Searchable,
} from './fuzzy-search.js';

const named = (...names: string[]): Searchable[] =>
  names.map((name) => ({ name }));

const itself = (item: Searchable): Searchable => item;

const ranked = (items: readonly Searchable[], query: string): string[] =>
  closestFirst(items, query, itself).map(({ name }) => name);

const kept = (items: readonly Searchable[], query: string): string[] =>
  inGivenOrder(items, query, itself).map(({ name }) => name);

describe('closestFirst', () => {
  it('puts a whole word first, then the start of one, then letters inside one, then the detail line, then a loose match', () => {
    const items: Searchable[] = [
      { name: 'Tokn proxy' },
      { name: 'Session store', detail: 'process, on Token service' },
      { name: 'Cybertoken vault' },
      { name: 'Tokenizer' },
      { name: 'Refresh token' },
    ];

    expect(ranked(items, 'token')).toEqual([
      'Refresh token',
      'Tokenizer',
      'Cybertoken vault',
      'Session store',
      'Tokn proxy',
    ]);
  });

  it('puts an item found by a guess on one of several words after every item found without', () => {
    const items: Searchable[] = [
      { name: 'Stere payments' },
      { name: 'Card vault', detail: 'store, on Payments' },
    ];

    expect(ranked(items, 'store payments')).toEqual([
      'Card vault',
      'Stere payments',
    ]);
  });

  it('keeps every item in the order given while nothing is typed, and equal matches in that order after', () => {
    const items = named('Web shop', 'Actor', 'Web site');

    expect(ranked(items, ' ')).toEqual(['Web shop', 'Actor', 'Web site']);
    expect(ranked(items, 'web')).toEqual(['Web shop', 'Web site']);
  });

  it('asks for every word typed, in any order, whatever the case or the accents', () => {
    const items = named('Hébergeur de paiement', 'Paiement refusé');

    expect(ranked(items, 'PAIEMENT heberg')).toEqual(['Hébergeur de paiement']);
  });

  it('reads a ligature as its two letters', () => {
    expect(ranked(named('Mise en œuvre'), 'oeuvre')).toEqual(['Mise en œuvre']);
    expect(ranked(named('Oeuvre'), 'œuvre')).toEqual(['Oeuvre']);
  });

  it('reads past punctuation, so a straight apostrophe finds a curly one', () => {
    expect(ranked(named('Jeton de l’utilisateur'), "l'utilisateur")).toEqual([
      'Jeton de l’utilisateur',
    ]);
    expect(ranked(named('Token store'), '"token store"')).toEqual([
      'Token store',
    ]);
  });

  it.each([
    ['a letter left out', 'definiton', 'One definition'],
    ['a consonant skeleton', 'pymts', 'Payments API'],
    ['two letters swapped', 'tokne', 'Refresh tokens'],
    ['a wrong letter', 'servar', 'MCP server'],
    ['a letter too many', 'regisster', 'Threat register'],
    ['the initials of words in a row', 'msa', 'The MCP server and tools'],
  ])('finds a name through %s', (_slip, query, name) => {
    expect(ranked(named('Unrelated', name), query)).toEqual([name]);
  });

  it('does not guess at a first letter, at short text, or across words', () => {
    expect(ranked(named('Token'), 'roken')).toEqual([]);
    expect(ranked(named('Payments'), 'pm')).toEqual([]);
    expect(ranked(named('Card vault store'), 'cavst')).toEqual([]);
  });
});

describe('inGivenOrder', () => {
  it('keeps the order given, and leaves loose matches out where a closer one is there', () => {
    const items = named('Tokn proxy', 'Tokenizer', 'Refresh token');

    expect(kept(items, 'token')).toEqual(['Tokenizer', 'Refresh token']);
    expect(kept(items, 'tokne')).toEqual([
      'Tokn proxy',
      'Tokenizer',
      'Refresh token',
    ]);
  });
});

describe('holding', () => {
  it('finds a typed word as letters anywhere in the text, and only as the start of a word of the label', () => {
    const holds = holding('Tillgångskontroll', 'Invalidated assumption');
    const all = (query: string): boolean => wordsTyped(query).every(holds);

    expect(all('KONTROLL')).toBe(true);
    expect(all('invalid assum')).toBe(true);
    expect(all('valid')).toBe(false);
  });
});
