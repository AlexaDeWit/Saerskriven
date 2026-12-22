import { useEffect, useState } from 'react';
import type { Platform } from '../commands/shortcuts.js';

/** The keys that turn scrolling into zoom: Command or Control on Apple platforms, Control elsewhere. */
export function zoomKeysFor(platform: Platform): readonly string[] {
  return platform === 'apple' ? ['Meta', 'Control'] : ['Control'];
}

/**
 * Whether a key that turns scrolling into zoom is held, by what each key press
 * and pointer press says of it. The events of a macOS scroll's momentum report
 * the modifiers held when the fingers left the trackpad, and React Flow's own
 * activation key takes them at their word, so a key pressed during the
 * momentum would do nothing there. A context menu lets go of the key, since the
 * browser's own menu can take the release.
 */
export function useZoomKeyHeld(platform: Platform): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    const keys = zoomKeysFor(platform);
    const read = (event: KeyboardEvent | PointerEvent): void => {
      setHeld(keys.some((key) => event.getModifierState(key)));
    };
    const release = (): void => {
      setHeld(false);
    };
    window.addEventListener('keydown', read, true);
    window.addEventListener('keyup', read, true);
    window.addEventListener('pointerdown', read, true);
    window.addEventListener('contextmenu', release);
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('keydown', read, true);
      window.removeEventListener('keyup', read, true);
      window.removeEventListener('pointerdown', read, true);
      window.removeEventListener('contextmenu', release);
      window.removeEventListener('blur', release);
    };
  }, [platform]);
  return held;
}
