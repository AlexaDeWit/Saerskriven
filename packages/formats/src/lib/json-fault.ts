import { ReadFailure } from './codec.js';
import { withConflict } from './merge-conflict.js';

type Expected =
  | 'value'
  | 'first value'
  | 'name'
  | 'first name'
  | 'colon'
  | 'next'
  | 'nothing';

const blank = /[\t\n\r ]*/uy;

const token =
  /[{}[\],:]|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[Ee][+-]?\d+)?|true|false|null/uy;

const escape = /\\(?:["\\/bfnrt]|u[\dA-Fa-f]{4})/uy;

/**
 * Where a text stops being JSON, as the failure of a read, or nothing where it
 * is JSON throughout. `JSON.parse` leaves the place out of some of its
 * messages, each engine in its own way, and the YAML parser accepts a comma
 * too many.
 */
export function jsonFault(text: string): ReadFailure | undefined {
  const closers: ('}' | ']')[] = [];
  let expected: Expected | undefined = 'value';
  let at = text.startsWith('\uFEFF') ? 1 : 0;
  for (;;) {
    at += matchAt(blank, text, at).length;
    if (at === text.length) {
      return expected === 'nothing' ? undefined : faultAt(text, at);
    }
    const found = text.startsWith('"', at)
      ? stringAt(text, at)
      : matchAt(token, text, at);
    expected = after(expected, found, closers);
    if (expected === undefined) {
      return faultAt(text, at);
    }
    at += found.length;
  }
}

function after(
  expected: Expected,
  found: string,
  closers: ('}' | ']')[],
): Expected | undefined {
  const held = (): Expected => (closers.length === 0 ? 'nothing' : 'next');
  const closes =
    expected === 'next' ||
    expected === 'first name' ||
    expected === 'first value';
  if (closes && found !== '' && found === closers.at(-1)) {
    closers.pop();
    return held();
  }
  switch (expected) {
    case 'name':
    case 'first name':
      return found.startsWith('"') ? 'colon' : undefined;
    case 'colon':
      return found === ':' ? 'value' : undefined;
    case 'next':
      return found === ','
        ? closers.at(-1) === '}'
          ? 'name'
          : 'value'
        : undefined;
    case 'nothing':
      return undefined;
    case 'value':
    case 'first value':
      break;
  }
  if (found === '{') {
    closers.push('}');
    return 'first name';
  }
  if (found === '[') {
    closers.push(']');
    return 'first value';
  }
  return /^[^}\],:]/u.test(found) ? held() : undefined;
}

function stringAt(text: string, from: number): string {
  let at = from + 1;
  while (at < text.length && text.charAt(at) >= ' ') {
    if (text.startsWith('"', at)) {
      return text.slice(from, at + 1);
    }
    const length = text.startsWith('\\', at)
      ? matchAt(escape, text, at).length
      : 1;
    if (length === 0) {
      return '';
    }
    at += length;
  }
  return '';
}

function matchAt(pattern: RegExp, text: string, at: number): string {
  pattern.lastIndex = at;
  return pattern.exec(text)?.[0] ?? '';
}

function faultAt(text: string, at: number): ReadFailure {
  const lines = text.slice(0, at).split(/\r\n|\r|\n/u);
  const character = text.codePointAt(at);
  const found =
    character === undefined
      ? 'end of the file'
      : `character ${String.fromCodePoint(character)}`;
  return withConflict(
    ReadFailure.MalformedText({
      message: `Unexpected ${found} at line ${String(lines.length)}, column ${String((lines.at(-1) ?? '').length + 1)}`,
    }),
    text,
  );
}
