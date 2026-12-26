/** `items` itself, sorted in place, for a caller that has just made it. */
export function sortedBy<Item>(
  items: Item[],
  compare: (one: Item, other: Item) => number,
): Item[] {
  items.sort(compare);
  return items;
}
