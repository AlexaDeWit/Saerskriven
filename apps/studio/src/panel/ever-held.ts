import { useState } from 'react';

/**
 * Every id `held` has named while the component is mounted and `of` is the
 * same, so a choice that leaves a list once it is taken out stays in it, with
 * focus, and can be put back. Another `of` starts again.
 */
export function useEverHeld<Id extends string>(
  of: string,
  held: readonly Id[],
): readonly Id[] {
  const [seen, setSeen] = useState({ of, held: [...new Set(held)] });
  const before = seen.of === of ? seen.held : [];
  const joined = [...new Set(held)].filter((id) => !before.includes(id));
  if (seen.of !== of || joined.length > 0) {
    setSeen({ of, held: [...before, ...joined] });
  }
  return [...before, ...joined];
}
