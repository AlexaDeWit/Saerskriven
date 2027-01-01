import { withLinks, type Link, type Model } from '@saerskriven/model';
import { assumptionId } from '@saerskriven/model/fixtures';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Action } from '../store/actions.js';
import { initialState } from '../store/state.js';
import {
  actorElement,
  firstAssumption,
  firstMitigation,
  firstThreat,
  present,
  processElement,
  recordedModel,
} from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import { holdsUnaddedText } from '../ui/typed-text.js';
import { button, textbox } from '../ui/ui.fixtures.js';
import { editorTimeout } from './panel.fixtures.js';
import { ThreatOverlay } from './threat-overlay.js';

const design: Link = {
  label: 'Design page',
  url: 'https://wiki.example.com/design',
};

const notes: Link = { label: 'Notes', url: 'https://wiki.example.com/n' };

const linked: Model = {
  ...recordedModel,
  elements: recordedModel.elements.map((element) =>
    element.id === actorElement ? withLinks(element, [design]) : element,
  ),
  threats: recordedModel.threats.map((threat) =>
    threat.id === firstThreat ? withLinks(threat, [design]) : threat,
  ),
  mitigations: recordedModel.mitigations.map((mitigation) =>
    withLinks(mitigation, [design]),
  ),
  assumptions: recordedModel.assumptions.map((assumption) =>
    assumption.id === firstAssumption
      ? {
          ...withLinks(assumption, [design]),
          elements: [actorElement],
          appliesToModel: true,
        }
      : assumption,
  ),
};

type User = ReturnType<typeof userEvent.setup>;

const select = (elementId = actorElement): void => {
  act(() => {
    dispatch(Action.Select({ elementIds: [elementId] }));
  });
};

const leaveAndReturn = (): void => {
  select(processElement);
  expect(screen.queryByRole('textbox', { name: 'Label' })).toBeNull();
  select();
};

const leaveModelAndReturn = (): void => {
  select(processElement);
  act(() => {
    dispatch(Action.ShowModelPanel());
  });
};

const threatToggle = (): HTMLElement =>
  screen.getByRole('button', { name: /A reader edits/u });

const recordToggle = (name: RegExp): HTMLElement =>
  screen.getByRole('button', { name });

const detailsTab = (): HTMLElement =>
  screen.getByRole('tab', { name: /^Details/u });

const linksOn = (toggle: HTMLElement): HTMLElement => {
  const row = toggle.closest<HTMLElement>('[data-record-row]');
  if (row === null) {
    throw new Error('The toggle is on no record.');
  }
  return within(row).getByRole('group', { name: /^Links/u });
};

const editLink = async (user: User, group: HTMLElement): Promise<void> => {
  await user.click(
    within(group).getByRole('button', { name: 'Edit link Design page' }),
  );
};

const places = [
  {
    place: 'an element',
    reach: async (user: User) => {
      select();
      await user.click(detailsTab());
      return screen.getByRole('group', { name: /^Links/u });
    },
    back: leaveAndReturn,
    links: () => present().elements.find(({ id }) => id === actorElement),
  },
  {
    place: 'an assumption on an element',
    reach: async (user: User) => {
      select();
      await user.click(detailsTab());
      await user.click(recordToggle(/^Assumption 1/u));
      return linksOn(recordToggle(/^Assumption 1/u));
    },
    back: leaveAndReturn,
    links: () => present().assumptions.find(({ id }) => id === firstAssumption),
  },
  {
    place: 'a threat',
    reach: async (user: User) => {
      select();
      await user.click(threatToggle());
      return screen.getByRole('group', { name: /^Links/u });
    },
    back: leaveAndReturn,
    links: () => present().threats.find(({ id }) => id === firstThreat),
  },
  {
    place: 'a mitigation on a threat',
    reach: async (user: User) => {
      select();
      await user.click(threatToggle());
      await user.click(recordToggle(/^Mitigation 1/u));
      return linksOn(recordToggle(/^Mitigation 1/u));
    },
    back: leaveAndReturn,
    links: () => present().mitigations.find(({ id }) => id === firstMitigation),
  },
  {
    place: 'an assumption of the model',
    reach: async (user: User) => {
      act(() => {
        dispatch(Action.ShowModelPanel());
      });
      await user.click(recordToggle(/^Assumption 1/u));
      return linksOn(recordToggle(/^Assumption 1/u));
    },
    back: leaveModelAndReturn,
    links: () => present().assumptions.find(({ id }) => id === firstAssumption),
  },
] as const;

const recordPlaces = places.filter(({ place }) => place.includes(' on a'));

describe(
  'a link left unsaved',
  () => {
    beforeEach(() => {
      modelStore.setState(initialState(linked), true);
      render(<ThreatOverlay />);
    });

    describe.each(places)('on $place', ({ reach, back, links }) => {
      it('is there again with what was typed over a link, and Save link ends it', async () => {
        const user = userEvent.setup();
        await editLink(user, await reach(user));
        await user.type(textbox('Label'), ' two');
        await user.type(textbox('Web address'), '#flows');

        back();

        expect(textbox('Label')).toHaveProperty('value', 'Design page two');
        expect(textbox('Web address')).toHaveProperty(
          'value',
          `${design.url}#flows`,
        );
        expect(document.activeElement).toBe(document.body);
        expect(holdsUnaddedText()).toBe(true);
        await user.click(button('Save link'));
        expect(links()?.links).toEqual([
          { label: 'Design page two', url: `${design.url}#flows` },
        ]);

        back();

        expect(screen.queryByRole('textbox', { name: 'Label' })).toBeNull();
        expect(holdsUnaddedText()).toBe(false);
      });

      it('ends on Cancel', async () => {
        const user = userEvent.setup();
        await editLink(user, await reach(user));
        await user.type(textbox('Label'), ' two');
        back();
        await user.click(button('Cancel'));
        back();
        expect(screen.queryByRole('textbox', { name: 'Label' })).toBeNull();
      });

      it('opens nothing later where the edit changed nothing, or was typed back to what it was', async () => {
        const user = userEvent.setup();
        await editLink(user, await reach(user));
        await user.type(textbox('Label'), 's');
        await user.type(textbox('Label'), '{Backspace}');

        back();

        expect(screen.queryByRole('textbox', { name: 'Label' })).toBeNull();
        expect(holdsUnaddedText()).toBe(false);
      });
    });

    it.each(recordPlaces)(
      'keeps a new link on $place, its row folded in between, and opens that row with it',
      async ({ place, reach, back, links }) => {
        const user = userEvent.setup();
        const group = await reach(user);
        const name = place.startsWith('a mitigation')
          ? /^Mitigation 1/u
          : /^Assumption 1/u;
        await user.click(
          within(group).getByRole('button', { name: 'Add link' }),
        );
        await user.type(textbox('Label'), 'Runbook');
        await user.type(textbox('Web address'), 'https://wiki.example.com/run');
        await user.click(recordToggle(name));
        expect(screen.queryByRole('textbox', { name: 'Label' })).toBeNull();
        expect(holdsUnaddedText()).toBe(true);

        back();

        expect(textbox('Label')).toHaveProperty('value', 'Runbook');
        await user.click(button('Save link'));
        expect(links()?.links).toEqual([
          design,
          { label: 'Runbook', url: 'https://wiki.example.com/run' },
        ]);
        back();
        expect(screen.queryByRole('textbox', { name: 'Label' })).toBeNull();
      },
    );

    it('opens nothing for a link that went while another element was selected, and holds no text for it', async () => {
      const user = userEvent.setup();
      select();
      await user.click(detailsTab());
      await editLink(user, screen.getByRole('group', { name: /^Links/u }));
      await user.type(textbox('Label'), ' two');
      select(processElement);
      act(() => {
        modelStore.setState(
          {
            ...modelStore.getState(),
            present: {
              ...linked,
              elements: linked.elements.map((element) =>
                withLinks(element, []),
              ),
            },
          },
          true,
        );
      });

      expect(holdsUnaddedText()).toBe(false);
      select();

      expect(
        screen.getByRole('tab', { name: /^Threats/u, selected: true }),
      ).toBeDefined();
    });

    it('stays with its own record where one of the other kind has the same id', async () => {
      const user = userEvent.setup();
      modelStore.setState(
        initialState({
          ...linked,
          assumptions: linked.assumptions.map((assumption) => ({
            ...assumption,
            id: assumptionId(firstMitigation),
          })),
        }),
        true,
      );
      select();
      await user.click(threatToggle());
      await user.click(recordToggle(/^Mitigation 1/u));
      await editLink(user, linksOn(recordToggle(/^Mitigation 1/u)));
      await user.type(textbox('Label'), ' two');
      await user.click(recordToggle(/^Assumption 1/u));

      expect(screen.getAllByRole('textbox', { name: 'Label' })).toHaveLength(1);
      leaveAndReturn();
      expect(recordToggle(/^Assumption 1/u).ariaExpanded).toBe('false');
      expect(textbox('Label')).toHaveProperty('value', 'Design page two');
    });

    it('ends where another link of its group is removed', async () => {
      const user = userEvent.setup();
      modelStore.setState(
        initialState({
          ...linked,
          elements: linked.elements.map((element) =>
            element.id === actorElement
              ? withLinks(element, [design, notes])
              : element,
          ),
        }),
        true,
      );
      select();
      await user.click(detailsTab());
      await editLink(user, screen.getByRole('group', { name: /^Links/u }));
      await user.type(textbox('Label'), ' two');
      await user.click(button('Remove link Notes'));
      leaveAndReturn();

      expect(holdsUnaddedText()).toBe(false);
    });

    it('goes with the threat it is under once that is folded', async () => {
      const user = userEvent.setup();
      select();
      await user.click(threatToggle());
      await user.click(recordToggle(/^Mitigation 1/u));
      await editLink(user, linksOn(recordToggle(/^Mitigation 1/u)));
      await user.type(textbox('Label'), ' two');
      await user.click(threatToggle());

      expect(holdsUnaddedText()).toBe(false);
      await user.click(threatToggle());
      expect(screen.queryByRole('textbox', { name: 'Label' })).toBeNull();
    });
  },
  editorTimeout,
);

describe('two links in one group', () => {
  it('opens each on what it holds, where the other was being edited', async () => {
    const user = userEvent.setup();
    modelStore.setState(
      initialState({
        ...linked,
        elements: linked.elements.map((element) =>
          element.id === actorElement
            ? withLinks(element, [design, notes])
            : element,
        ),
      }),
      true,
    );
    render(<ThreatOverlay />);
    select();
    await user.click(detailsTab());
    await editLink(user, screen.getByRole('group', { name: /^Links/u }));
    await user.type(textbox('Label'), ' two');
    await user.click(button('Edit link Notes'));

    expect(textbox('Label')).toHaveProperty('value', 'Notes');
    expect(textbox('Web address')).toHaveProperty('value', notes.url);
  });
});
