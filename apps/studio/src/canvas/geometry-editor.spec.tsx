import { render, screen } from '@testing-library/react';
import { withLanguage } from '../messages/locale.fixtures.js';
import { actorElement } from '../store/store.fixtures.js';
import { modelStore } from '../store/store.js';
import { noop } from '../ui/ui.fixtures.js';
import { openCanvas } from './canvas.fixtures.js';
import { GeometryEditor } from './geometry-editor.js';

describe.each([
  ['en-CA', ['X', 'Y', 'Width', 'Height']],
  ['fr-CA', ['X', 'Y', 'Largeur', 'Hauteur']],
  ['sv', ['X', 'Y', 'Bredd', 'Höjd']],
] as const)('GeometryEditor in %s', (locale, names) => {
  withLanguage(locale);

  it('names each number by the word drawn in its box', () => {
    openCanvas([actorElement]);
    render(<GeometryEditor state={modelStore.getState()} close={noop} />);

    expect(
      names.map(
        (name) =>
          screen.getByRole('spinbutton', { name }).previousSibling?.textContent,
      ),
    ).toEqual(names);
  });
});
