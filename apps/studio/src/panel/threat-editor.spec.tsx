import { chooseFrom } from './panel.fixtures.js';
import type { ElementId, Threat } from '@saerskriven/model';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  firstThreat,
  processElement,
  recordedModel,
  sampleThreat,
  secondThreat,
  storeElement,
} from '../store/store.fixtures.js';
import {
  attachments,
  chooseThreatAction,
  editorTimeout,
  recordedThreat,
  showThreatEditor,
} from './panel.fixtures.js';
import { initialState } from '../store/state.js';
import { modelStore } from '../store/store.js';
import type { RefusedField } from './refusals.js';
import { describedNumbers, numbersIn, textbox } from '../ui/ui.fixtures.js';
import { softHyphen } from '@saerskriven/model/fixtures';
import { activeTranslator } from '../messages/locale.js';

const commits = () => vi.fn<(patch: Partial<Threat>) => void>();

const disclosure = (): HTMLElement =>
  screen.getByRole('button', { name: /A reader edits/u });

const typeInto = async (field: string, text: string): Promise<void> => {
  const user = userEvent.setup();
  await user.click(textbox(field));
  await user.keyboard(text);
  await user.tab();
};

const groups = (): readonly (string | undefined)[] =>
  screen
    .queryAllByRole('group')
    .filter((group) => group.querySelector(':scope > legend') !== null)
    .map((group) => group.querySelector('legend')?.textContent.trim());

describe(
  'ThreatEditor',
  () => {
    beforeEach(() => {
      modelStore.setState(initialState(recordedModel), true);
    });

    it('is named by its number and title while it is collapsed', () => {
      showThreatEditor({}, false);

      expect(disclosure().textContent).toContain('1');
      expect(screen.queryByRole('textbox', { name: 'Title' })).toBeNull();
    });

    it('shows every field of the threat once it is expanded', () => {
      showThreatEditor();

      for (const name of ['Title', 'Description']) {
        expect(textbox(name)).toBeDefined();
      }
      expect(screen.queryByRole('textbox', { name: 'Mitigation' })).toBeNull();
      for (const name of ['Category', 'Severity', 'Status']) {
        expect(screen.getByRole('combobox', { name })).toBeDefined();
      }
      expect(
        screen.getByRole('button', { name: 'Actions for threat 1' }),
      ).toBeDefined();
    });

    it('runs from the facts it is judged by down to the row that adds to it, each shown once', () => {
      showThreatEditor({ threat: recordedThreat(firstThreat) });

      const drawn = [
        disclosure(),
        textbox('Title'),
        screen.getByRole('combobox', { name: 'Severity' }),
        screen.getByRole('combobox', { name: 'Status' }),
        screen.getByRole('combobox', { name: 'Category' }),
        screen.getByRole('button', { name: 'Actions for threat 1' }),
        textbox('Description'),
        screen.getByRole('group', { name: 'Mitigations 1' }),
        screen.getByRole('group', { name: 'Assumptions 1' }),
        attachments(),
        ...['mitigation', 'assumption', 'link', 'tag'].map((what) =>
          screen.getByRole('button', { name: `Add ${what}` }),
        ),
      ];

      expect(
        drawn.every((control, index) =>
          index === 0
            ? true
            : (drawn[index - 1].compareDocumentPosition(control) &
                Node.DOCUMENT_POSITION_FOLLOWING) !==
              0,
        ),
      ).toBe(true);
    });

    it('shows a raised flag beside Status, and names its disclosure by it', () => {
      showThreatEditor({ threat: recordedThreat(firstThreat, 'mitigated') });

      const status = screen.getByRole('combobox', { name: 'Status' });
      const beside = status.closest('[data-pinned]');

      expect(
        beside?.querySelector(
          '[data-flag="mitigated-without-implemented-work"]',
        ),
      ).not.toBeNull();
      expect(
        disclosure().querySelector(
          '[data-flag="mitigated-without-implemented-work"]',
        ),
      ).not.toBeNull();
    });

    it('starts its description at two lines', () => {
      showThreatEditor();

      expect(textbox('Description').getAttribute('rows')).toBe('2');
    });

    it('commits a title left behind as a patch of that field alone', async () => {
      const user = userEvent.setup();
      const onCommit = commits();
      showThreatEditor({ onCommit });

      await user.clear(textbox('Title'));
      await user.keyboard('A reader edits a model{Enter}');

      expect(onCommit).toHaveBeenCalledWith({
        title: 'A reader edits a model',
      });
    });

    it('commits a description left behind as a patch of that field alone', async () => {
      const onCommit = commits();
      showThreatEditor({ onCommit });

      await typeInto(
        'Description',
        'The reader has a token they may only read with.',
      );

      expect(onCommit).toHaveBeenCalledTimes(1);
      expect(onCommit).toHaveBeenCalledWith({
        description: 'The reader has a token they may only read with.',
      });
    });

    it.each([
      ['Severity', 'Critical', { severity: 'critical' }],
      ['Status', 'Mitigated', { status: 'mitigated' }],
      [
        'Category',
        'Spoofing',
        { category: { methodology: 'STRIDE', category: 'spoofing' } },
      ],
    ] as const)(
      'commits a %s chosen as a patch of that field alone',
      async (field, option, patch) => {
        const onCommit = commits();
        showThreatEditor({ onCommit });

        await chooseFrom(field, option);

        expect(onCommit).toHaveBeenCalledWith(patch);
      },
    );

    it('reports a refused draft, and keeps reporting it while a clean field commits beside it', async () => {
      const onRefusal = vi.fn<(refused: RefusedField | undefined) => void>();
      showThreatEditor({ onRefusal });

      await typeInto('Description', `Pasted${softHyphen}prose`);
      const refusedDescription = onRefusal.mock.lastCall?.[0];
      expect(refusedDescription).toMatchObject({
        field: 'Description',
        text: `Pasted${softHyphen}prose`,
      });
      expect(numbersIn(refusedDescription?.said(activeTranslator().t))).toEqual(
        [7],
      );

      await typeInto('Title', ' by token');

      expect(onRefusal).toHaveBeenLastCalledWith(refusedDescription);
    });

    it('keeps no note of a refusal once its field is gone, so a refusal corrected after the threat was collapsed and expanded reports nothing held', async () => {
      const user = userEvent.setup();
      const onRefusal = vi.fn<(refused: RefusedField | undefined) => void>();
      showThreatEditor({ onRefusal });
      await typeInto('Description', `Pasted${softHyphen}prose`);
      await user.click(disclosure());
      expect(screen.queryByRole('textbox', { name: 'Description' })).toBeNull();
      await user.click(disclosure());

      await typeInto('Title', softHyphen);
      expect(onRefusal.mock.lastCall?.[0]).toMatchObject({ field: 'Title' });
      await user.clear(textbox('Title'));
      await user.tab();

      expect(onRefusal).toHaveBeenLastCalledWith(undefined);
    });

    it('opens the field a held draft was typed in on that draft, refusal and all', () => {
      showThreatEditor({
        held: {
          field: 'Description',
          text: `Pasted${softHyphen}prose`,
          said: () => 'A refusal',
        },
      });

      expect(
        screen.getByDisplayValue(`Pasted${softHyphen}prose`),
      ).toBeDefined();
      expect(
        screen
          .getByRole('textbox', { name: 'Description' })
          .getAttribute('aria-invalid'),
      ).toBe('true');
    });

    it('says that deleting a threat several elements name takes it off all of them', async () => {
      const user = userEvent.setup();
      showThreatEditor({
        threat: { ...sampleThreat, elements: [processElement, storeElement] },
      });

      await user.click(
        screen.getByRole('button', { name: 'Actions for threat 1' }),
      );

      expect(
        describedNumbers(
          screen.getByRole('menuitem', { name: 'Delete threat 1' }),
        ),
      ).toEqual([2]);
    });

    it('takes the threat off the element its list is for, and offers that nowhere else', async () => {
      const onDetach = vi.fn<(elementId: ElementId) => void>();
      showThreatEditor({ on: processElement, onDetach });
      await chooseThreatAction('Take off this element');
      expect(onDetach).toHaveBeenCalledExactlyOnceWith(processElement);

      cleanup();
      const user = userEvent.setup();
      showThreatEditor({ on: undefined });
      await user.click(
        screen.getByRole('button', { name: 'Actions for threat 1' }),
      );
      expect(
        screen.getAllByRole('menuitem').map(({ textContent }) => textContent),
      ).toEqual(['Delete threat 1']);
    });

    it('draws no group that holds nothing, and one at a time is opened to add to it', async () => {
      const user = userEvent.setup();
      showThreatEditor({ threat: recordedThreat(secondThreat) });
      const [on] = groups();
      expect(groups()).toEqual([on]);

      await user.click(screen.getByRole('button', { name: 'Add mitigation' }));
      expect(groups()).toEqual(['Mitigations 0', on]);
      await user.click(screen.getByRole('button', { name: 'Add tag' }));
      expect(groups()).toEqual(['Tags', on]);
      await user.keyboard('{Escape}');

      expect(groups()).toEqual([on]);
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Add tag', expanded: false }),
      );
    });

    it('keeps its title to one line: Return commits it, and a pasted line break is a space', async () => {
      const user = userEvent.setup();
      const onCommit = commits();
      showThreatEditor({ onCommit });

      await user.clear(textbox('Title'));
      await user.paste('A reader\nedits a model');
      await user.keyboard('{Enter}');

      expect(onCommit).toHaveBeenCalledExactlyOnceWith({
        title: 'A reader edits a model',
      });
    });

    it('takes the focus the panel sends into the title, and reports it', () => {
      const onFocused = vi.fn<() => void>();
      showThreatEditor({ focus: 'title', onFocused });

      expect(document.activeElement).toBe(textbox('Title'));
      expect(onFocused).toHaveBeenCalledTimes(1);
    });

    it('takes the focus the panel sends onto the control that expands it', () => {
      showThreatEditor({ focus: 'disclosure' }, false);

      expect(document.activeElement).toBe(disclosure());
    });
  },
  editorTimeout,
);
