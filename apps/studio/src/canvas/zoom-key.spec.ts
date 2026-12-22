import { fireEvent, renderHook } from '@testing-library/react';
import { useZoomKeyHeld, zoomKeysFor } from './zoom-key.js';

const press = (init: KeyboardEventInit): void => {
  fireEvent.keyDown(document.body, init);
};

describe('zoomKeysFor', () => {
  it('adds Control to Command on Apple platforms, and is Control alone elsewhere', () => {
    expect(zoomKeysFor('apple')).toEqual(['Meta', 'Control']);
    expect(zoomKeysFor('other')).toEqual(['Control']);
  });
});

describe('useZoomKeyHeld', () => {
  it('holds from the press to the release, through a wheel event that says the key is up', () => {
    const { result } = renderHook(() => useZoomKeyHeld('apple'));
    expect(result.current).toBe(false);

    press({ key: 'Control', ctrlKey: true });
    fireEvent.wheel(document.body, { deltaY: 30, ctrlKey: false });
    expect(result.current).toBe(true);

    fireEvent.keyUp(document.body, { key: 'Control' });
    expect(result.current).toBe(false);
  });

  it('lets go of a key whose release never arrived, on a context menu, a blur or the next press that says so', () => {
    const { result } = renderHook(() => useZoomKeyHeld('apple'));
    press({ key: 'Control', ctrlKey: true });
    fireEvent.contextMenu(document.body, { ctrlKey: true });
    expect(result.current).toBe(false);

    press({ key: 'Meta', metaKey: true });
    fireEvent.blur(window);
    expect(result.current).toBe(false);

    press({ key: 'Meta', metaKey: true });
    fireEvent.pointerDown(document.body);
    expect(result.current).toBe(false);

    press({ key: 'Meta', metaKey: true });
    press({ key: 'a' });
    expect(result.current).toBe(false);
  });

  it('leaves Command to its own meaning off Apple platforms', () => {
    const { result } = renderHook(() => useZoomKeyHeld('other'));
    press({ key: 'Meta', metaKey: true });
    expect(result.current).toBe(false);
  });
});
