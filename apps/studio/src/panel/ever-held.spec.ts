import { renderHook } from '@testing-library/react';
import { useEverHeld } from './ever-held.js';

describe('useEverHeld', () => {
  it('keeps what a list has held in the order it came, each once', () => {
    const { result, rerender } = renderHook(
      ({ held }) => useEverHeld('contained', held),
      { initialProps: { held: ['a', 'b', 'a'] } },
    );
    expect(result.current).toEqual(['a', 'b']);

    rerender({ held: ['b'] });
    expect(result.current).toEqual(['a', 'b']);

    rerender({ held: ['b', 'c', 'c'] });
    expect(result.current).toEqual(['a', 'b', 'c']);
  });

  it('starts again for another list', () => {
    const { result, rerender } = renderHook(
      ({ of, held }) => useEverHeld(of, held),
      { initialProps: { of: 'contained', held: ['a'] } },
    );

    rerender({ of: 'crossing', held: ['b'] });

    expect(result.current).toEqual(['b']);
  });
});
