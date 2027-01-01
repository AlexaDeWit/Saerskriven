import { softHyphen } from '@saerskriven/model/fixtures';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { recordDownloads } from '../files/files.fixtures.js';
import { focusThreatPanel } from '../panel/panel-focus.js';
import { Action } from '../store/actions.js';
import { isDirty } from '../store/selectors.js';
import { initialState } from '../store/state.js';
import {
  actorElement,
  present,
  processElement,
  sampleModel,
  undoable,
} from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import { button, detailsTab, textbox } from '../ui/ui.fixtures.js';
import { appTimeout } from './app.fixtures.js';
import { App } from './app.js';

const select = (elementId: typeof actorElement): void => {
  act(() => {
    dispatch(Action.Select({ elementIds: [elementId] }));
  });
};

const described = (): string | undefined =>
  present().elements.find(({ id }) => id === processElement)?.description;

const descriptionField = (): HTMLElement =>
  screen.getByRole('textbox', { name: /^Description of /u });

const asksBeforeClosing = (): boolean => {
  const closing = new Event('beforeunload', { cancelable: true });
  act(() => {
    globalThis.dispatchEvent(closing);
  });
  return closing.defaultPrevented;
};

const typing = async (text: string) => {
  const user = userEvent.setup();
  render(<App />);
  select(processElement);
  await user.click(detailsTab());
  await user.click(descriptionField());
  await user.keyboard(text);
  return user;
};

const threat = () => screen.getByRole('button', { name: /A reader edits/u });

describe(
  'text still being typed',
  () => {
    let downloads: readonly string[] = [];

    beforeEach(() => {
      downloads = recordDownloads();
      modelStore.setState(initialState(sampleModel), true);
    });

    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
      globalThis.localStorage.clear();
    });

    it('is in the file a save writes, as one undo step, with focus left in the field', async () => {
      const user = await typing('Holds the session.');
      expect(described()).toBe('');

      await user.keyboard('{Control>}s{/Control}');

      expect(described()).toBe('Holds the session.');
      expect(undoable()).toBe(1);
      expect(downloads).toHaveLength(1);
      expect(isDirty(modelStore.getState())).toBe(false);
      expect(document.activeElement).toBe(descriptionField());
      await user.keyboard('{Control>}z{/Control}');
      expect(described()).toBe('');
    });

    it('counts as unsaved work where Open is asked for from the field', async () => {
      const user = await typing('Holds the session.');

      await user.keyboard('{Control>}o{/Control}');

      expect(described()).toBe('Holds the session.');
      expect(
        await screen.findByRole('menuitem', {
          name: 'Discard changes and open',
        }),
      ).toBeDefined();
    });

    it.each([
      ['Open', 'Discard changes and open', '{Control>}o{/Control}'],
      [
        'New model',
        'Discard changes and create new model',
        '{Control>}{Shift>}x{/Shift}{/Control}',
      ],
    ])(
      'is asked about by %s where it was typed to be added and is not',
      async (_command, question, chord) => {
        const user = userEvent.setup();
        render(<App />);
        select(actorElement);
        await user.click(button('Add threat'));
        await user.keyboard('Half a thought');
        if (question.includes('create')) {
          button('Add threat').focus();
        }

        await user.keyboard(chord);
        expect(
          await screen.findByRole('menuitem', { name: question }),
        ).toBeDefined();
        await user.keyboard('{Escape}');
        expect(screen.getByDisplayValue('Half a thought')).toBeDefined();
      },
    );

    it('is asked about in the form of a link, which the menu and a save leave as it is', async () => {
      const user = userEvent.setup();
      render(<App />);
      select(processElement);
      await user.click(detailsTab());
      await user.click(button('Add link'));
      await user.click(screen.getByRole('button', { name: /^Menu/u }));
      await user.keyboard('{Escape}');
      const label = screen.getByRole('textbox', { name: 'Label' });
      await user.type(label, 'The ticket');

      await user.keyboard('{Control>}o{/Control}');

      expect(
        await screen.findByRole('menuitem', {
          name: 'Discard changes and open',
        }),
      ).toBeDefined();
      await user.keyboard('{Escape}');
      expect(screen.getByDisplayValue('The ticket')).toBeDefined();
    });

    it('is not asked about once the threat it was typed for is gone', async () => {
      const user = userEvent.setup();
      const opening = vi.fn<() => Promise<never>>(
        () => new Promise(() => undefined),
      );
      vi.stubGlobal('showOpenFilePicker', opening);
      render(<App />);
      select(actorElement);
      await user.click(threat());
      await user.click(button('Add mitigation'));
      await user.keyboard('Sign the fi');
      const [first] = present().threats;
      act(() => {
        dispatch(Action.RemoveThreat({ threatId: first.id }));
      });
      act(() => {
        modelStore.setState({ saved: modelStore.getState().present });
      });

      await user.keyboard('{Control>}o{/Control}');

      expect(opening).toHaveBeenCalledOnce();
    });

    it('is in a name on the canvas a save writes, with the field still open', async () => {
      const user = userEvent.setup();
      render(<App />);
      select(processElement);
      act(() => {
        dispatch(
          Action.InlineEditing({
            editor: { kind: 'name', elementId: processElement },
          }),
        );
      });
      await user.clear(screen.getByRole('textbox', { name: /^Name of /u }));
      await user.keyboard('Renamed{Control>}s{/Control}');

      expect(
        present().elements.find(({ id }) => id === processElement)?.name,
      ).toBe('Renamed');
      expect(downloads).toHaveLength(1);
      expect(document.activeElement).toBe(
        screen.getByRole('textbox', { name: 'Name of Renamed' }),
      );
    });

    it('stays in its field where the model refuses it, and the save goes on without it', async () => {
      const user = await typing(`Pasted${softHyphen}prose`);

      await user.keyboard('{Control>}s{/Control}');

      expect(described()).toBe('');
      expect(downloads).toHaveLength(1);
      expect(descriptionField()).toHaveProperty(
        'value',
        `Pasted${softHyphen}prose`,
      );
      expect(descriptionField().getAttribute('aria-invalid')).toBe('true');
    });

    it('is in the next save once the text a save refused is corrected', async () => {
      const user = await typing(`Pasted${softHyphen}prose`);
      await user.keyboard('{Control>}s{/Control}');

      await user.clear(descriptionField());
      await user.keyboard('Typed prose{Control>}s{/Control}');

      expect(described()).toBe('Typed prose');
      expect(downloads).toHaveLength(2);
      expect(isDirty(modelStore.getState())).toBe(false);
    });

    it.each([
      {
        where: 'the model panel',
        show: () => {
          dispatch(Action.ShowModelPanel());
        },
        fields: ['Model title', 'Model description'],
      },
      {
        where: 'a threat',
        show: () => {
          dispatch(Action.Select({ elementIds: [actorElement] }));
        },
        fields: ['Title', 'Description'],
      },
    ])(
      'leaves the text refused in another field of $where to come back, once a save corrects the first',
      async ({ show, fields: [first = '', second = ''] }) => {
        const user = userEvent.setup();
        render(<App />);
        act(show);
        if (first === 'Title') {
          await user.click(threat());
        }
        for (const field of [second, first]) {
          await user.clear(textbox(field));
          await user.type(textbox(field), `No${softHyphen}good{Tab}`);
        }

        await user.clear(textbox(first));
        await user.keyboard('Corrected{Control>}s{/Control}');
        select(processElement);
        act(show);

        expect(textbox(first)).toHaveProperty('value', 'Corrected');
        expect(textbox(second)).toHaveProperty('value', `No${softHyphen}good`);
      },
    );

    it('leaves the reason refused beside a description a save corrects', async () => {
      act(() => {
        dispatch(
          Action.SetElementDetails({
            elementId: processElement,
            change: { outOfScope: true },
          }),
        );
      });
      const user = await typing(`No${softHyphen}good`);
      await user.type(
        textbox('Reason out of scope'),
        `Not${softHyphen}ours{Tab}`,
      );
      await user.clear(descriptionField());
      await user.keyboard('Corrected{Control>}s{/Control}');
      select(actorElement);
      select(processElement);
      await user.click(detailsTab());

      expect(descriptionField()).toHaveProperty('value', 'Corrected');
      expect(textbox('Reason out of scope')).toHaveProperty(
        'value',
        `Not${softHyphen}ours`,
      );
    });

    it('keeps the line a save lands on between two contributors', async () => {
      const user = userEvent.setup();
      render(<App />);
      act(() => {
        dispatch(Action.ShowModelPanel());
      });
      await user.click(button('Add contributors'));
      await user.keyboard('Alice{Enter}{Control>}s{/Control}Bob');
      expect(textbox('Model contributors')).toHaveProperty(
        'value',
        'Alice\nBob',
      );

      await user.keyboard('{Enter}{Tab}');

      expect(present().metadata.contributors).toEqual(['Alice', 'Bob']);
      expect(textbox('Model contributors')).toHaveProperty(
        'value',
        'Alice\nBob',
      );
    });

    it('is in the stored session once the tab closes', async () => {
      await typing('Kept on closing.');

      expect(asksBeforeClosing()).toBe(false);

      expect(described()).toBe('Kept on closing.');
      expect(modelStore.getState().recoveryCurrent).toBe(true);
    });

    it('keeps undo to itself, and gives it back to the model once the field is left', async () => {
      const user = userEvent.setup();
      render(<App />);
      select(processElement);
      await user.click(button('Add threat'));
      await user.keyboard('Broken token{Enter}');
      const added = present().threats.length;
      await user.keyboard('Two sentences.');

      await user.keyboard('{Control>}z{/Control}');
      expect(present().threats).toHaveLength(added);

      await user.tab();
      await user.keyboard('{Control>}z{/Control}');
      expect(present().threats).toHaveLength(added);
      expect(present().threats.at(-1)?.description).toBe('');
      await user.keyboard('{Control>}z{/Control}');
      expect(present().threats).toHaveLength(added - 1);
    });

    it('leaves undo to the model in a field nothing is typed in', async () => {
      const user = userEvent.setup();
      render(<App />);
      select(processElement);
      await user.click(button('Add threat'));
      await user.keyboard('Broken token{Enter}');
      const added = present().threats.length;

      await user.keyboard('{Control>}z{/Control}');

      expect(present().threats).toHaveLength(added - 1);
    });
  },
  appTimeout,
);

describe(
  'text typed and not added',
  () => {
    beforeEach(() => {
      modelStore.setState(initialState(sampleModel), true);
    });

    it('is in its field again when the element is selected next, without taking focus', async () => {
      const user = userEvent.setup();
      render(<App />);
      select(processElement);
      await user.click(button('Add threat'));
      await user.keyboard('Half a tit');

      select(actorElement);
      expect(screen.queryByDisplayValue('Half a tit')).toBeNull();
      select(processElement);

      const field = screen.getByDisplayValue('Half a tit');
      expect(document.activeElement).not.toBe(field);
      await user.click(field);
      await user.keyboard('le{Enter}');
      expect(present().threats.at(-1)?.title).toBe('Half a title');
      select(actorElement);
      select(processElement);
      expect(
        screen.queryByRole('textbox', { name: 'Find or write a threat' }),
      ).toBeNull();
    });

    it.each([
      ['Add tag', 'New tag'],
      ['Add link', 'Label'],
      ['Add assumption', 'Find or write an assumption'],
    ])('opens Details on what %s held', async (word, field) => {
      const user = userEvent.setup();
      render(<App />);
      select(processElement);
      await user.click(detailsTab());
      await user.click(button(word));
      await user.type(textbox(field), 'v2');

      select(actorElement);
      select(processElement);

      expect(detailsTab().getAttribute('aria-selected')).toBe('true');
      expect(textbox(field)).toHaveProperty('value', 'v2');
      await user.click(textbox(field));
      await user.keyboard('{Escape}');
      select(actorElement);
      select(processElement);
      expect(detailsTab().getAttribute('aria-selected')).toBe('false');
    });

    it('opens the threat it was to go on, until that threat is folded', async () => {
      const user = userEvent.setup();
      render(<App />);
      select(actorElement);
      await user.click(threat());
      await user.click(button('Add mitigation'));
      await user.keyboard('Sign the fi');

      select(processElement);
      select(actorElement);
      expect(screen.getByDisplayValue('Sign the fi')).toBeDefined();

      await user.click(threat());
      select(processElement);
      select(actorElement);
      expect(threat().getAttribute('aria-expanded')).toBe('false');
    });

    it('stays with a threat while another is opened or written, until it is put away', async () => {
      const user = userEvent.setup();
      render(<App />);
      select(actorElement);
      await user.click(threat());
      await user.click(button('Add mitigation'));
      await user.keyboard('Sign the fi');

      await user.click(button('Add threat'));
      await user.keyboard('Another{Enter}');
      expect(screen.queryByDisplayValue('Sign the fi')).toBeNull();
      await user.click(threat());
      expect(screen.getByDisplayValue('Sign the fi')).toBeDefined();

      await user.click(threat());
      await user.click(threat());
      expect(screen.queryByDisplayValue('Sign the fi')).toBeNull();
    });

    it('outlives the first save of a new model, and not the next new model', async () => {
      recordDownloads();
      const user = userEvent.setup();
      render(<App />);
      select(processElement);
      await user.click(button('Add threat'));
      await user.keyboard('Half a tit{Control>}s{/Control}');
      select(actorElement);
      select(processElement);
      expect(screen.getByDisplayValue('Half a tit')).toBeDefined();

      act(() => {
        dispatch(Action.Closed({ locale: 'en-CA' }));
        dispatch(Action.ShowModelPanel());
      });
      await user.click(button('Add threat'));
      await user.keyboard('Of the old model');
      act(() => {
        dispatch(Action.Closed({ locale: 'en-CA' }));
      });
      act(() => {
        dispatch(Action.ShowModelPanel());
      });
      expect(screen.queryByDisplayValue('Of the old model')).toBeNull();
    });

    it('takes focus where Focus threats opens the panel on it', async () => {
      const user = userEvent.setup();
      render(<App />);
      select(processElement);
      await user.click(button('Add threat'));
      await user.keyboard('Half a tit');
      select(actorElement);
      select(processElement);

      act(() => {
        focusThreatPanel();
      });

      expect(document.activeElement).toBe(
        screen.getByDisplayValue('Half a tit'),
      );
    });

    it('takes focus in the threat field, past one open in a threat', async () => {
      const user = userEvent.setup();
      render(<App />);
      select(actorElement);
      await user.click(threat());
      await user.click(button('Add mitigation'));
      await user.keyboard('Sign the fi');
      await user.click(button('Add threat'));
      await user.keyboard('Half a tit');

      act(() => {
        focusThreatPanel();
      });

      expect(screen.getByDisplayValue('Sign the fi')).toBeDefined();
      expect(document.activeElement).toBe(
        screen.getByDisplayValue('Half a tit'),
      );
    });

    it('is not kept where nothing was typed', async () => {
      const user = userEvent.setup();
      render(<App />);
      select(processElement);
      await user.click(button('Add threat'));

      select(actorElement);
      select(processElement);

      expect(button('Add threat').getAttribute('aria-expanded')).toBe('false');
    });
  },
  appTimeout,
);

describe(
  'focus on a control that goes with a command',
  () => {
    beforeEach(() => {
      modelStore.setState(initialState(sampleModel), true);
    });

    it.each(['{Delete}', '{Shift>}{Delete}{/Shift}'])(
      'moves to the canvas after %s in the panel',
      async (keys) => {
        const user = userEvent.setup();
        render(<App />);
        select(processElement);
        act(() => {
          detailsTab().focus();
        });

        await user.keyboard(keys);

        await vi.waitFor(() => {
          expect(document.activeElement).toBe(
            document.querySelector('.react-flow'),
          );
        });
      },
    );
  },
  appTimeout,
);
