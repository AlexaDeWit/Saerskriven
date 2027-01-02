import type { Model } from '@saerskriven/model';
import { softHyphen } from '@saerskriven/model/fixtures';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { losesWork } from '../files/unsaved.js';
import { Action } from '../store/actions.js';
import { initialState } from '../store/state.js';
import {
  actorElement,
  firstAssumption,
  processElement,
  recordedModel,
} from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import { commitTypedText } from '../ui/typed-text.js';
import { editorTimeout } from './panel.fixtures.js';
import { ThreatOverlay } from './threat-overlay.js';

const model: Model = {
  ...recordedModel,
  assumptions: recordedModel.assumptions.map((assumption) =>
    assumption.id === firstAssumption
      ? { ...assumption, elements: [actorElement] }
      : assumption,
  ),
};

type User = ReturnType<typeof userEvent.setup>;

const refused = `Kept${softHyphen}text`;

const select = (elementId = actorElement): void => {
  act(() => {
    dispatch(Action.Select({ elementIds: [elementId] }));
  });
};

const showModel = (): void => {
  act(() => {
    dispatch(Action.ShowModelPanel());
  });
};

const openDetails = async (user: User): Promise<void> => {
  await user.click(screen.getByRole('tab', { name: /^Details/u }));
};

const typeIn = async (user: User, name: string | RegExp): Promise<void> => {
  const field = screen.getByRole('textbox', { name });
  await user.clear(field);
  await user.type(field, refused);
};

const hold = (present: Model): void => {
  act(() => {
    modelStore.setState({ ...modelStore.getState(), present, saved: present });
  });
};

const places = [
  {
    place: 'an element',
    type: async (user: User) => {
      select();
      await openDetails(user);
      await typeIn(user, 'Description of Reader');
    },
    without: { ...model, elements: [] },
  },
  {
    place: 'an assumption on an element',
    type: async (user: User) => {
      select();
      await openDetails(user);
      await user.click(screen.getByRole('button', { name: /^Assumption 1/u }));
      await typeIn(user, /^Assumption 1/u);
    },
    without: { ...model, assumptions: [] },
  },
  {
    place: 'a threat',
    type: async (user: User) => {
      select();
      await user.click(screen.getByRole('button', { name: /A reader edits/u }));
      await typeIn(user, 'Description');
    },
    without: { ...model, threats: [], mitigations: [], assumptions: [] },
  },
  {
    place: 'a mitigation on a threat',
    type: async (user: User) => {
      select();
      await user.click(screen.getByRole('button', { name: /A reader edits/u }));
      await user.click(screen.getByRole('button', { name: /^Mitigation 1/u }));
      await typeIn(user, /^Mitigation 1 title/u);
    },
    without: { ...model, mitigations: [] },
  },
] satisfies readonly {
  readonly place: string;
  readonly type: (user: User) => Promise<void>;
  readonly without: Model;
}[];

describe(
  'text the model refuses',
  () => {
    beforeEach(() => {
      modelStore.setState(initialState(model), true);
      render(<ThreatOverlay />);
    });

    describe.each(places)('on $place', ({ type, without }) => {
      it('is work that Open and New model ask about, shown or not, until its field has gone', async () => {
        const user = userEvent.setup();
        expect(losesWork()).toBe(false);
        await type(user);
        act(commitTypedText);
        expect(losesWork()).toBe(true);
        await user.tab();
        expect(losesWork()).toBe(true);

        select(processElement);
        expect(screen.queryByDisplayValue(refused)).toBeNull();
        expect(modelStore.getState().present).toBe(modelStore.getState().saved);
        expect(losesWork()).toBe(true);

        hold(without);
        expect(losesWork()).toBe(false);
      });
    });

    it('on the model is asked about while an element is selected', async () => {
      const user = userEvent.setup();
      showModel();
      await typeIn(user, 'Model title');
      await user.tab();
      select(processElement);

      expect(screen.queryByDisplayValue(refused)).toBeNull();
      expect(losesWork()).toBe(true);
    });

    it('is asked about no more once its record has left what it was typed on', async () => {
      const user = userEvent.setup();
      await places[3].type(user);
      await user.tab();
      select(processElement);
      expect(losesWork()).toBe(true);
      hold({
        ...model,
        mitigations: model.mitigations.map((mitigation) => ({
          ...mitigation,
          threats: [],
        })),
      });

      expect(losesWork()).toBe(false);
    });

    it('is asked about no more once the field again holds what the model does, with focus still there', async () => {
      const user = userEvent.setup();
      select();
      await openDetails(user);
      await typeIn(user, 'Description of Reader');
      await user.tab();
      expect(losesWork()).toBe(true);
      await user.clear(
        screen.getByRole('textbox', { name: 'Description of Reader' }),
      );

      expect(modelStore.getState().present).toBe(modelStore.getState().saved);
      expect(losesWork()).toBe(false);
    });

    it('is asked about no more once it is corrected', async () => {
      const user = userEvent.setup();
      select();
      await openDetails(user);
      await typeIn(user, 'Description of Reader');
      await user.tab();
      const before = modelStore.getState().present;
      const field = screen.getByRole('textbox', {
        name: 'Description of Reader',
      });
      await user.clear(field);
      await user.tab();
      select(processElement);

      expect(modelStore.getState().present).toBe(before);
      expect(losesWork()).toBe(false);
    });
  },
  editorTimeout,
);
