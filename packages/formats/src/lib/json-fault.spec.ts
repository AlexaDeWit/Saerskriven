import { jsonFault } from './json-fault.js';
import { readLimits } from './read-limits.js';

const parses = (text: string): boolean => {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
};

describe('jsonFault', () => {
  it.each([
    '{}',
    '[]',
    ' [1, -2.5e+3, "a\\u00e9\\n", true, false, null, {"a": [[], {}]}] ',
    '"text"',
    '0',
    '',
    '[1,]',
    '{"a":1,}',
    '{,}',
    '[,1]',
    '{"a"}',
    '{"a":}',
    '{"a" 1}',
    '{1: 2}',
    '[1 2]',
    '[1}',
    '{"a":1]',
    '{"a":1}}',
    '01',
    '+1',
    '.5',
    '1.',
    '"a\nb"',
    '"a\\x"',
    '"a\\u12"',
    '"a\\\\"',
    '"a\\"',
    '"\u007f\u0085"',
    "{'a': 1}",
    'True',
    '[1] []',
    '{"a": nul}',
  ])('finds a fault exactly where JSON.parse does: %j', (text) => {
    expect(jsonFault(text) === undefined).toBe(parses(text));
  });

  it('reads a string of millions of escapes', () => {
    expect(
      jsonFault(`{"a":"${'\\n'.repeat(readLimits.maxTextBytes / 2 - 8)}"}`),
    ).toBeUndefined();
  });

  it('names the character and its place, past a byte order mark and any line end', () => {
    expect(jsonFault('\uFEFF[1,\r\n2,\r 3\n😀]')).toMatchObject({
      _tag: 'MalformedText',
      message: 'Unexpected character 😀 at line 4, column 1',
    });
  });
});
