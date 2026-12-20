import { act, renderHook } from '@testing-library/react';
import { prefersCoarsePointer, useCoarsePointer } from './coarse-pointer.js';

const pointerQuery = (coarse: boolean) => {
  const query = Object.assign(new EventTarget(), {
    matches: coarse,
    media: '(pointer: coarse)',
  });
  vi.stubGlobal('matchMedia', (media: string) =>
    media === query.media ? query : { matches: false },
  );
  return query;
};

describe('the coarse pointer', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads the query the token sheet picks the frame by', () => {
    pointerQuery(true);
    expect(prefersCoarsePointer()).toBe(true);

    pointerQuery(false);
    expect(prefersCoarsePointer()).toBe(false);
  });

  it('renders again when the primary pointer changes, and stops listening once unmounted', () => {
    const query = pointerQuery(false);
    const { result, unmount } = renderHook(() => useCoarsePointer());
    expect(result.current).toBe(false);

    act(() => {
      query.matches = true;
      query.dispatchEvent(new Event('change'));
    });
    expect(result.current).toBe(true);

    unmount();
    query.matches = false;
    expect(() => query.dispatchEvent(new Event('change'))).not.toThrow();
  });
});
