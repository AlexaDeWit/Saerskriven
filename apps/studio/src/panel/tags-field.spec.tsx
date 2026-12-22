import { elementOf, type ElementId } from '@saerskriven/model';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  currentAnnouncement,
  resetAnnouncements,
} from '../canvas/announcements.js';
import { Action } from '../store/actions.js';
import { initialState } from '../store/state.js';
import {
  firstThreat,
  present,
  processElement,
  recordedModel,
  sampleElement,
  undoable,
} from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import { button, noop } from '../ui/ui.fixtures.js';
import {
  editorTimeout,
  recordedThreat,
  showThreatEditor,
} from './panel.fixtures.js';
import { ThreatPanel } from './threat-panel.js';
import { threatCommitter } from './threats.js';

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

const tagsGroup = (): HTMLElement => {
  const groups = screen.getAllByRole('group', { name: /^Tags/u });
  return groups[groups.length - 1];
};

const tagInput = (): HTMLElement =>
  within(tagsGroup()).getByLabelText('New tag');

const typeTag = async (tag: string): Promise<void> => {
  const user = userEvent.setup();
  await user.type(tagInput(), tag);
  await user.click(within(tagsGroup()).getByRole('button', { name: 'Add' }));
};

const addTag = async (tag: string): Promise<void> => {
  await userEvent.click(button('Add tag'));
  await typeTag(tag);
};

const elementTags = () =>
  present().elements.find(({ id }) => id === processElement)?.tags;

const tagged = {
  ...recordedModel,
  threats: recordedModel.threats.map((threat, index) =>
    index === 0 ? { ...threat, tags: ['release-2', 'Team A'] } : threat,
  ),
};

describe(
  'the tags of an element and a threat',
  () => {
    beforeEach(() => {
      modelStore.setState(initialState(tagged), true);
      resetAnnouncements();
    });

    afterEach(() => {
      cleanup();
    });

    it('adds a tag on the Details tab, trimmed, as one undo step, and keeps the field for the next', async () => {
      await showDetails(processElement);
      expect(screen.queryByRole('group', { name: /^Tags/u })).toBeNull();
      await addTag('  v2  ');

      expect(elementTags()).toEqual(['v2']);
      expect(undoable()).toBe(1);
      expect(within(tagsGroup()).getByText('v2')).toBeDefined();
      expect(currentAnnouncement()?.message).toBe('Tag v2 added.');
      const field = tagInput();
      expect(field instanceof HTMLInputElement ? field.value : 'x').toBe('');
      act(() => {
        dispatch(Action.Undo());
      });
      expect(present()).toBe(tagged);
    });

    it('suggests the tags the model uses that the element does not carry', async () => {
      await showDetails(processElement);
      await addTag('release-2');

      const options = [
        ...tagsGroup().querySelectorAll<HTMLOptionElement>('datalist option'),
      ].map(({ value }) => value);
      expect(options).toEqual(['Team A']);
    });

    it('adds a tag the element carries once, and refuses one of white space alone with the reason under it', async () => {
      await showDetails(processElement);
      await addTag('v2');
      await typeTag('v2 ');

      expect(elementTags()).toEqual(['v2']);
      expect(undoable()).toBe(1);
      expect(currentAnnouncement()?.message).toBe(
        'The tag v2 is already here.',
      );

      await typeTag('   ');
      expect(undoable()).toBe(1);
      expect(tagInput().getAttribute('aria-invalid')).toBe('true');
      expect(screen.getByText('Write the tag before adding it.')).toBeDefined();
    });

    it('refuses a tag past 64 characters', async () => {
      await showDetails(processElement);
      await addTag('a'.repeat(65));

      expect(elementTags()).toBeUndefined();
      expect(
        screen.getByText('Keep the tag to 64 characters or fewer.'),
      ).toBeDefined();
    });

    it('removes a tag as one undo step and shows markup as text', async () => {
      const user = userEvent.setup();
      await showDetails(processElement);
      await addTag('<img src=x onerror=alert(1)>');
      expect(tagsGroup().querySelector('img')).toBeNull();

      await user.click(button('Remove tag <img src=x onerror=alert(1)>'));
      expect(elementTags()).toBeUndefined();
      expect(undoable()).toBe(2);
      expect(currentAnnouncement()?.message).toBe(
        'Tag <img src=x onerror=alert(1)> removed.',
      );
      expect(document.activeElement).toBe(tagInput());
    });

    it('puts the group away once its last tag is removed, with focus on the word that adds one', async () => {
      const user = userEvent.setup();
      await showDetails(processElement);
      await user.click(button('Add tag'));
      await user.keyboard('v2{Enter}v3{Enter}{Escape}');
      expect(elementTags()).toEqual(['v2', 'v3']);
      expect(document.activeElement).toBe(button('Add tag'));

      await user.click(button('Remove tag v2'));
      expect(document.activeElement).toBe(button('Remove tag v3'));
      await user.click(button('Remove tag v3'));

      expect(elementTags()).toBeUndefined();
      expect(screen.queryByRole('group', { name: /^Tags/u })).toBeNull();
      expect(document.activeElement).toBe(button('Add tag'));
    });

    it('adds a tag to a threat through the threat editor, pressing Enter', async () => {
      const threat =
        tagged.threats.find(({ id }) => id === firstThreat) ??
        recordedThreat(firstThreat);
      showThreatEditor({ threat, onCommit: threatCommitter(dispatch, threat) });
      const user = userEvent.setup();
      await user.click(button('Add tag'));
      expect(document.activeElement).toBe(tagInput());
      await user.keyboard('payments{Enter}');

      expect(
        present().threats.find(({ id }) => id === firstThreat)?.tags,
      ).toEqual([...(threat.tags ?? []), 'payments']);
      expect(undoable()).toBe(1);
      expect(document.activeElement).toBe(tagInput());
      await user.keyboard('{Escape}');
      expect(screen.queryByLabelText('New tag')).toBeNull();
      expect(document.activeElement).toBe(button('Add tag'));
    });

    it('drops a tag typed but not added once another word is pressed', async () => {
      showThreatEditor({ threat: recordedThreat(firstThreat) });
      const user = userEvent.setup();
      await user.click(button('Add tag'));
      await user.keyboard(' {Enter}');
      expect(tagInput().getAttribute('aria-invalid')).toBe('true');
      await user.keyboard('release');
      await user.click(button('Add mitigation'));
      await user.click(button('Add tag'));

      expect(tagInput()).toHaveProperty('value', '');
      expect(tagInput().getAttribute('aria-invalid')).toBe('false');
    });
  },
  editorTimeout,
);
