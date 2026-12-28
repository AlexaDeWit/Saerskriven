import {
  drawnFixture,
  drawnOnto,
  elementId,
  redrawn,
  softHyphen,
  validModelFixture,
} from '@saerskriven/model/fixtures';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  announce,
  currentAnnouncement,
  resetAnnouncements,
} from '../canvas/announcements.js';
import { inLocale } from '../messages/messages.fixtures.js';
import { Action } from '../store/actions.js';
import { elementById } from '../store/selectors.js';
import { initialState } from '../store/state.js';
import {
  namedElements,
  namelessElements,
  newNote,
} from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import { button } from '../ui/ui.fixtures.js';
import { descriptionLabel } from './element-facts.js';
import {
  ElementPropertiesEditor,
  type ElementPropertyDrafts,
} from './element-properties.js';
import { chooseFrom, editorTimeout } from './panel.fixtures.js';

const base = drawnFixture(validModelFixture);
const note = { ...newNote('note-plan', 'Rollout plan'), name: '' };
const withNote = drawnOnto(base, [note]);
const api = 'Description of Order API';
const reason = 'Reason out of scope';
const outOfScope = 'Out of scope';
const current = (id: string) =>
  elementById(modelStore.getState(), elementId(id));
const undoable = () => modelStore.getState().past.length;
const field = (name: string) => screen.getByRole('textbox', { name });
const reasonShown = () => screen.queryByRole('textbox', { name: reason });
const scopeFlag = () => screen.queryByRole('combobox', { name: outOfScope });
const takeOutOfScope = async () => {
  const user = userEvent.setup();
  await user.click(button('Add property'));
  await user.click(
    within(screen.getByRole('list', { name: 'Properties to add' })).getByRole(
      'button',
      { name: outOfScope },
    ),
  );
};
const show = (id: string, drafts?: ElementPropertyDrafts) =>
  render(<ElementPropertiesEditor drafts={drafts} elementId={elementId(id)} />);

beforeEach(() => {
  modelStore.setState(initialState(withNote), true);
  resetAnnouncements();
});

describe(
  'element details',
  () => {
    it('edits a description as one undo step, and leaves the status alone for text it already holds', async () => {
      const user = userEvent.setup();
      show('element-api');
      expect(field(api)).toHaveProperty(
        'value',
        'Accepts and validates orders.',
      );
      announce(() => 'Moved.');
      await user.click(field(api));
      await user.tab();
      expect(currentAnnouncement().message).toBe('Moved.');
      expect(undoable()).toBe(0);
      await user.clear(field(api));
      await user.type(field(api), 'Takes orders.');
      await user.tab();
      expect(current('element-api')).toHaveProperty(
        'description',
        'Takes orders.',
      );
      expect(undoable()).toBe(1);
      act(() => {
        dispatch(Action.Undo());
      });
      expect(field(api)).toHaveProperty(
        'value',
        'Accepts and validates orders.',
      );
    });

    it('records out of scope from the list, offers Yes and No for it, and keeps the flag and the reason independent', async () => {
      const user = userEvent.setup();
      show('element-api');
      expect(scopeFlag()).toBeNull();
      expect(reasonShown()).toBeNull();
      await takeOutOfScope();
      expect(document.activeElement).toBe(scopeFlag());
      expect(current('element-api')).toMatchObject({
        outOfScope: true,
        reasonOutOfScope: '',
      });
      await user.type(field(reason), 'Hosted by a vendor.');
      await user.tab();
      await user.click(screen.getByRole('combobox', { name: outOfScope }));
      expect(
        screen.getAllByRole('option').map(({ textContent }) => textContent),
      ).toEqual([expect.stringContaining('Yes'), 'No']);
      await user.click(screen.getByRole('option', { name: 'No' }));
      expect(current('element-api')).toMatchObject({
        outOfScope: false,
        reasonOutOfScope: 'Hosted by a vendor.',
      });
      expect(scopeFlag()).toBeNull();
      expect(document.activeElement).toBe(button('Add property'));
      expect(field(reason)).toHaveProperty('value', 'Hosted by a vendor.');
      expect(undoable()).toBe(3);
      await user.clear(field(reason));
      await user.tab();
      expect(reasonShown()).toBeNull();
      expect(screen.queryByRole('group', { name: 'Properties' })).toBeNull();
      expect(current('element-api')).toMatchObject({
        outOfScope: false,
        reasonOutOfScope: '',
      });
    });

    it('shows a reason the element holds while it is in scope, and still offers out of scope', async () => {
      modelStore.setState(
        initialState(
          redrawn(withNote, (element) =>
            element.id === 'element-db'
              ? { ...element, outOfScope: false }
              : element,
          ),
        ),
        true,
      );
      show('element-db');
      expect(scopeFlag()).toBeNull();
      expect(field(reason)).toHaveProperty(
        'value',
        'Managed by the cloud provider.',
      );
      expect(screen.getByText(reason)).toBeDefined();

      await takeOutOfScope();

      expect(screen.queryByText(reason)).toBeNull();

      expect(current('element-db')).toMatchObject({
        outOfScope: true,
        reasonOutOfScope: 'Managed by the cloud provider.',
      });
      expect(undoable()).toBe(1);
    });

    it('shows and edits the details of a text note, whose only property is being out of scope', async () => {
      const user = userEvent.setup();
      show('note-plan');
      await user.type(field('Description of Rollout plan'), 'Draft only.');
      await user.tab();
      await takeOutOfScope();
      expect(screen.queryByRole('button', { name: 'Add property' })).toBeNull();
      await user.type(field(reason), 'Not shipped yet.');
      await user.tab();
      expect(current('note-plan')).toMatchObject({
        description: 'Draft only.',
        outOfScope: true,
        reasonOutOfScope: 'Not shipped yet.',
      });
      expect(undoable()).toBe(3);
      await chooseFrom(outOfScope, 'No');
      expect(document.activeElement).toBe(button('Add property'));
    });

    it('holds a refused character in the field, names it in the announcement, and keeps the draft through a remount', async () => {
      const drafts: ElementPropertyDrafts = new Map();
      const user = userEvent.setup();
      const shown = show('element-db', drafts);
      expect(field(reason)).toHaveProperty(
        'value',
        'Managed by the cloud provider.',
      );
      await user.type(field(reason), softHyphen);
      await user.tab();
      expect(field(reason).getAttribute('aria-invalid')).toBe('true');
      expect(currentAnnouncement().message).toContain(reason);
      expect(current('element-db')).toHaveProperty(
        'reasonOutOfScope',
        'Managed by the cloud provider.',
      );
      expect(undoable()).toBe(0);
      shown.unmount();
      show('element-db', drafts);
      expect(field(reason)).toHaveProperty(
        'value',
        `Managed by the cloud provider.${softHyphen}`,
      );
      expect(field(reason).getAttribute('aria-invalid')).toBe('true');
      await user.type(field(reason), '{Backspace}');
      await user.tab();
      expect(field(reason).getAttribute('aria-invalid')).toBe('false');
      expect(drafts.get(elementId('element-db'))?.size).toBe(0);
    });

    it('drops a refused reason when clearing the flag takes its field away', async () => {
      const drafts: ElementPropertyDrafts = new Map();
      const user = userEvent.setup();
      show('element-api', drafts);
      await takeOutOfScope();
      await user.type(field(reason), `Hosted${softHyphen}`);
      await user.tab();
      expect(drafts.get(elementId('element-api'))?.size).toBe(1);
      await chooseFrom(outOfScope, 'No');
      expect(reasonShown()).toBeNull();
      expect(drafts.get(elementId('element-api'))?.size).toBe(0);
      await takeOutOfScope();
      expect(field(reason)).toHaveProperty('value', '');
    });

    it('drops a refused reason when an undo hides its field, so a redo shows no refusal', async () => {
      const drafts: ElementPropertyDrafts = new Map();
      const user = userEvent.setup();
      show('element-api', drafts);
      await takeOutOfScope();
      await user.type(field(reason), `Hosted${softHyphen}`);
      await user.tab();
      expect(field(reason).getAttribute('aria-invalid')).toBe('true');
      act(() => {
        dispatch(Action.Undo());
      });
      expect(reasonShown()).toBeNull();
      expect(drafts.get(elementId('element-api'))?.size).toBe(0);
      act(() => {
        dispatch(Action.Redo());
      });
      expect(field(reason)).toHaveProperty('value', '');
      expect(field(reason).getAttribute('aria-invalid')).toBe('false');
    });
  },
  editorTimeout,
);

describe('descriptionLabel', () => {
  const french = inLocale('fr-CA');

  it.each(namelessElements)(
    'words the field of a %s in the message of its kind, which French contracts onto the article',
    (_, element) => {
      expect(descriptionLabel(element)(french)).toBe(
        french(`fields.description-of-${element.kind}`),
      );
    },
  );

  it.each(namedElements)(
    'words the field of a %s in the named message of its kind, so no "de" lands before the name',
    (_, element) => {
      expect(descriptionLabel(element)(french)).toBe(
        french(`fields.description-of-${element.kind}-named`, {
          name: element.name,
        }),
      );
    },
  );
});
