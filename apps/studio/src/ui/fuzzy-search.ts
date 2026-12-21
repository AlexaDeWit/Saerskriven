/** What a search reads of an item: its name, and the line under it. */
export type Searchable = {
  readonly name: string;
  readonly detail?: string;
};

/** How far a match is from what was typed, nearest first. Only `loose` guesses. */
const distance = {
  wholeWord: 0,
  wordStart: 1,
  insideWord: 2,
  detail: 3,
  loose: 4,
} as const;

type Match<Item> = {
  readonly item: Item;
  readonly far: number;
  readonly loose: boolean;
};

/**
 * The items that match every word of `query`, the closest first and equals in
 * the order given: a whole word of the name, the start of one, letters inside
 * one, then the detail line, then a loose match of the name. Case and accents
 * do not count. A query of no words keeps every item.
 */
export function closestFirst<Item>(
  items: readonly Item[],
  query: string,
  read: (item: Item) => Searchable,
): readonly Item[] {
  const matches = matching(items, query, read);
  matches.sort((left, right) => left.far - right.far);
  return matches.map(({ item }) => item);
}

/**
 * The items that match every word of `query` in the order given, for a list
 * whose order means something. Loose matches come only where nothing matches
 * without them, since here none can stand last.
 */
export function inGivenOrder<Item>(
  items: readonly Item[],
  query: string,
  read: (item: Item) => Searchable,
): readonly Item[] {
  const matches = matching(items, query, read);
  const sure = matches.filter(({ loose }) => !loose);
  return (sure.length > 0 ? sure : matches).map(({ item }) => item);
}

function matching<Item>(
  items: readonly Item[],
  query: string,
  read: (item: Item) => Searchable,
): Match<Item>[] {
  const typed = folded(query)
    .split(/\s+/u)
    .filter((word) => word !== '');
  return items.flatMap((item) => {
    const { name, detail = '' } = read(item);
    const text = folded(name);
    const under = folded(detail);
    const words = text.split(/[^\p{L}\p{N}]+/u).filter((word) => word !== '');
    const found = typed.map((word) => distanceOf(word, text, words, under));
    return found.includes(undefined)
      ? []
      : [
          {
            item,
            far: found.reduce<number>((sum, far) => sum + (far ?? 0), 0),
            loose: found.includes(distance.loose),
          },
        ];
  });
}

function distanceOf(
  typed: string,
  text: string,
  words: readonly string[],
  detail: string,
): number | undefined {
  if (words.includes(typed)) {
    return distance.wholeWord;
  }
  if (words.some((word) => word.startsWith(typed))) {
    return distance.wordStart;
  }
  if (text.includes(typed)) {
    return distance.insideWord;
  }
  if (detail.includes(typed)) {
    return distance.detail;
  }
  return isLoose(typed, words) ? distance.loose : undefined;
}

/**
 * Whether `typed` is the initials of words in a row, a word with letters left
 * out, or the start of a word with one letter wrong, added or swapped with
 * the next. A word's first letter has to be right, and short text is not
 * guessed at, so that a loose match stays one a person can see the reason of.
 */
function isLoose(typed: string, words: readonly string[]): boolean {
  if (typed.length < 3) {
    return false;
  }
  const initials = words.map((word) => word.charAt(0)).join('');
  return (
    initials.includes(typed) ||
    words.some(
      (word) =>
        word[0] === typed[0] &&
        (leavesOut(typed, word) || (typed.length > 3 && oneSlip(typed, word))),
    )
  );
}

function leavesOut(typed: string, word: string): boolean {
  let at = 0;
  for (const letter of word) {
    if (letter === typed.charAt(at)) {
      at += 1;
    }
  }
  return at === typed.length;
}

function oneSlip(typed: string, word: string): boolean {
  let at = 0;
  while (at < typed.length && typed[at] === word[at]) {
    at += 1;
  }
  const rest = typed.slice(at + 1);
  return (
    word.slice(at + 1).startsWith(rest) ||
    word.slice(at).startsWith(rest) ||
    (typed[at] === word[at + 1] &&
      typed[at + 1] === word[at] &&
      word.slice(at + 2).startsWith(typed.slice(at + 2)))
  );
}

function folded(text: string): string {
  return text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');
}
