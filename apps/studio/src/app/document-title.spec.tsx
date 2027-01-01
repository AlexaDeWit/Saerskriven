import { act, render } from '@testing-library/react';
import { Action } from '../store/actions.js';
import { initialState } from '../store/state.js';
import { dispatch, modelStore } from '../store/store.js';
import { nativeSource, placeholderModel } from '../store/store.fixtures.js';
import { DocumentTitle } from './document-title.js';

describe('DocumentTitle', () => {
  beforeEach(() => {
    modelStore.setState(initialState(placeholderModel), true);
  });

  it('names the landing page before a model changes', () => {
    render(<DocumentTitle />);

    expect(document.title.trim()).not.toBe('');
  });

  it('follows the file the model is saved into', () => {
    render(<DocumentTitle />);
    const landingTitle = document.title;

    act(() => {
      dispatch(
        Action.Saved({
          model: modelStore.getState().present,
          name: 'model.yaml',
          source: nativeSource,
        }),
      );
    });

    expect(document.title).not.toBe(landingTitle);
    expect(document.title).toContain('model.yaml');
  });
});
