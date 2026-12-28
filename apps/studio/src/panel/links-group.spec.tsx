import { elementOf, type ElementId, type Threat } from '@saerskriven/model';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  currentAnnouncement,
  resetAnnouncements,
} from '../canvas/announcements.js';
import { Action } from '../store/actions.js';
import { initialState } from '../store/state.js';
import {
  firstMitigation,
  firstThreat,
  present,
  processElement,
  recordedModel,
  sampleElement,
  undoable,
} from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import { button, noop, textbox } from '../ui/ui.fixtures.js';
import {
  editorTimeout,
  recordedThreat,
  showThreatEditor,
  writeRecord,
} from './panel.fixtures.js';
import { ThreatPanel } from './threat-panel.js';
import { threatCommitter } from './threats.js';

const design = {
  label: 'Design page',
  url: 'https://wiki.example.com/design#flows',
};

const showDetails = async (selection: ElementId): Promise<void> => {
  dispatch(Action.Select({ elementIds: [selection] }));
  render(
    <ThreatPanel
      drafts={new Map()}
      focusing={false}
      onClose={noop}
      onFocused={noop}
      onToggleWidth={noop}
      subject={{
        kind: 'element',
        element: elementOf(sampleElement(selection)),
      }}
      wide={false}
    />,
  );
  await userEvent.setup().click(screen.getByRole('tab', { name: /^Details/u }));
};

const linksGroup = (): HTMLElement => {
  const groups = screen.getAllByRole('group', { name: /^Links/u });
  return groups[groups.length - 1];
};

const typeLink = async (
  label: string,
  url: string,
  word = button('Add link'),
): Promise<void> => {
  const user = userEvent.setup();
  await user.click(word);
  await user.type(textbox('Label'), label);
  await user.type(textbox('Web address'), url);
  await user.click(button('Save link'));
};

const elementLinks = () =>
  present().elements.find(({ id }) => id === processElement)?.links;

const undo = (): void => {
  act(() => {
    dispatch(Action.Undo());
  });
};

const relink = (links: readonly (typeof design)[]): void => {
  act(() => {
    dispatch(
      Action.SetElementDetails({
        elementId: processElement,
        change: { links: [...links] },
      }),
    );
  });
};

describe(
  'the links of an element and a record',
  () => {
    beforeEach(() => {
      modelStore.setState(initialState(recordedModel), true);
      resetAnnouncements();
    });

    afterEach(() => {
      cleanup();
    });

    it('adds a link on the Details tab as one undo step, opening in a new tab under its label and host', async () => {
      await showDetails(processElement);
      expect(screen.queryByRole('group', { name: /^Links/u })).toBeNull();
      await typeLink('Design page', design.url);

      expect(elementLinks()).toEqual([design]);
      expect(undoable()).toBe(1);
      const anchor = screen.getByRole('link', {
        name: 'Design page, wiki.example.com, opens in a new tab',
      });
      expect(anchor.getAttribute('href')).toBe(design.url);
      expect(anchor.getAttribute('target')).toBe('_blank');
      expect(anchor.getAttribute('rel')).toBe('noopener noreferrer');
      expect(document.activeElement).toBe(button('Add link'));
      undo();
      expect(present()).toBe(recordedModel);
    });

    describe('while the list changes around the link being edited', () => {
      const other = { label: 'Ticket', url: 'https://tracker.example.com/1' };
      it('saves onto that link at its new place, and leaves the others alone', async () => {
        const user = userEvent.setup();
        relink([other, design]);
        await showDetails(processElement);
        await user.click(button('Edit link Design page'));
        await user.type(textbox('Label'), ' two');

        relink([design, other]);
        await user.click(button('Save link'));

        expect(elementLinks()).toEqual([
          { ...design, label: 'Design page two' },
          other,
        ]);
      });

      it('puts the fields away once the link is gone, with focus on the word that adds one', async () => {
        const user = userEvent.setup();
        relink([other, design]);
        await showDetails(processElement);
        await user.click(button('Edit link Design page'));

        relink([other]);

        expect(screen.queryByRole('button', { name: 'Save link' })).toBeNull();
        expect(elementLinks()).toEqual([other]);
        expect(document.activeElement).toBe(button('Add link'));
      });
    });

    it.each([
      [
        'ftp://files.example.com/a',
        'Use an address that starts with http:// or https://, with no spaces.',
      ],
      [
        'javascript:alert(1)',
        'Use an address that starts with http:// or https://, with no spaces.',
      ],
      [
        'https://me:secret@example.com/',
        'Leave the user name and password out of the address.',
      ],
    ])(
      'refuses the address %s with the reason under it, and keeps the draft',
      async (url, reason) => {
        await showDetails(processElement);
        await typeLink('Source', url);

        expect(elementLinks()).toBeUndefined();
        expect(undoable()).toBe(0);
        const address = textbox('Web address');
        expect(address.getAttribute('aria-invalid')).toBe('true');
        expect(document.activeElement).toBe(address);
        expect(address instanceof HTMLInputElement ? address.value : '').toBe(
          url,
        );
        expect(screen.getByText(reason)).toBeDefined();
        expect(currentAnnouncement()?.message).toBe(reason);
      },
    );

    it('refuses an empty label at the label field', async () => {
      await showDetails(processElement);
      await typeLink('   ', design.url);

      expect(elementLinks()).toBeUndefined();
      expect(textbox('Label').getAttribute('aria-invalid')).toBe('true');
      expect(screen.getByText('Give the link a label.')).toBeDefined();
    });

    it('edits a link in place and removes it, each one undo step, and Escape leaves the list alone', async () => {
      const user = userEvent.setup();
      await showDetails(processElement);
      await typeLink('Design page', design.url);

      await user.click(button('Edit link Design page'));
      expect(document.activeElement).toBe(textbox('Label'));
      await user.clear(textbox('Label'));
      await user.type(textbox('Label'), 'Flows{Enter}');
      expect(elementLinks()).toEqual([{ ...design, label: 'Flows' }]);
      expect(undoable()).toBe(2);
      expect(document.activeElement).toBe(button('Edit link Flows'));

      await user.click(button('Edit link Flows'));
      await user.type(textbox('Label'), ' changed{Escape}');
      expect(elementLinks()).toEqual([{ ...design, label: 'Flows' }]);
      expect(undoable()).toBe(2);

      await user.click(button('Remove link Flows'));
      expect(elementLinks()).toBeUndefined();
      expect(undoable()).toBe(3);
      expect(currentAnnouncement()?.message).toBe('Link Flows removed.');
      expect(screen.queryByRole('group', { name: /^Links/u })).toBeNull();
      expect(document.activeElement).toBe(button('Add link'));
      undo();
      expect(elementLinks()).toEqual([{ ...design, label: 'Flows' }]);
    });

    it('shows a label written to look like markup as text', async () => {
      await showDetails(processElement);
      await typeLink('<img src=x onerror=alert(1)>', design.url);

      expect(
        screen.getByRole('link', {
          name: '<img src=x onerror=alert(1)>, wiki.example.com, opens in a new tab',
        }),
      ).toBeDefined();
      expect(linksGroup().querySelector('img')).toBeNull();
    });

    it('adds a link to a threat through the threat editor', async () => {
      const commit = threatCommitter(dispatch, recordedThreat(firstThreat));
      showThreatEditor({
        threat: recordedThreat(firstThreat),
        onCommit: commit,
      });
      const user = userEvent.setup();
      await user.click(button('Add link'));
      expect(document.activeElement).toBe(textbox('Label'));
      await user.keyboard('Ticket');
      await user.type(
        textbox('Web address'),
        'http://tracker.example.com/12{Enter}',
      );

      expect(
        present().threats.find(({ id }) => id === firstThreat)?.links,
      ).toEqual([{ label: 'Ticket', url: 'http://tracker.example.com/12' }]);
      expect(undoable()).toBe(1);
      expect(document.activeElement).toBe(button('Add link'));
    });

    it('keeps a mitigation being written when a link is removed, and a link being edited when another is added', async () => {
      const held = { ...recordedThreat(firstThreat), links: [design] };
      dispatch(Action.ReplaceThreat({ threat: held }));
      showThreatEditor({ threat: held });
      const user = userEvent.setup();

      await user.click(button('Edit link Design page'));
      await user.type(textbox('Label'), ' two');
      await user.click(button('Add link'));
      const [edited, added] = screen.getAllByRole('textbox', { name: 'Label' });
      expect(document.activeElement).toBe(added);
      await user.keyboard('Ticket{Escape}');
      expect(added.isConnected).toBe(false);
      expect(edited).toHaveProperty('value', 'Design page two');
      await user.type(edited, '{Escape}');

      await user.click(button('Add mitigation'));
      await user.keyboard('Sign every token');
      await user.click(button('Remove link Design page'));
      expect(textbox('Find or write a mitigation')).toHaveProperty(
        'value',
        'Sign every token',
      );
    });

    it('puts the fields of a new link away on Escape, with focus back on the word that opened them', async () => {
      const user = userEvent.setup();
      await showDetails(processElement);
      await user.click(button('Add link'));
      expect(document.activeElement).toBe(textbox('Label'));

      await user.keyboard('Design page{Escape}');

      expect(screen.queryByRole('group', { name: /^Links/u })).toBeNull();
      expect(document.activeElement).toBe(button('Add link'));
      expect(undoable()).toBe(0);
    });

    it('adds a link to an assumption just written on an element, in the row it opened', async () => {
      await showDetails(processElement);
      await writeRecord('assumption', 'The admin port is closed.');
      await typeLink(
        'Runbook',
        'https://wiki.example.com/run',
        within(linksGroup()).getByRole('button', { name: 'Add link' }),
      );

      expect(present().assumptions.at(-1)).toMatchObject({
        prose: 'The admin port is closed.',
        links: [{ label: 'Runbook', url: 'https://wiki.example.com/run' }],
      });
      expect(elementLinks()).toBeUndefined();
      expect(undoable()).toBe(2);
    });

    it('adds a link to a mitigation from its opened row', async () => {
      const user = userEvent.setup();
      const threat: Threat = recordedThreat(firstThreat);
      showThreatEditor({ threat });
      await user.click(
        screen.getByRole('button', { name: /^Mitigation 1/u, expanded: false }),
      );
      await typeLink(
        'Runbook',
        'https://wiki.example.com/run',
        within(linksGroup()).getByRole('button', { name: 'Add link' }),
      );

      expect(
        present().mitigations.find(({ id }) => id === firstMitigation)?.links,
      ).toEqual([{ label: 'Runbook', url: 'https://wiki.example.com/run' }]);
      expect(undoable()).toBe(1);
    });
  },
  editorTimeout,
);
