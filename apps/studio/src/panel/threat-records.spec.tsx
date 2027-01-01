import { mitigationId, softHyphen } from '@saerskriven/model/fixtures';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Action } from '../store/actions.js';
import { initialState } from '../store/state.js';
import {
  firstAssumption,
  firstMitigation,
  firstThreat,
  processElement,
  recordedModel,
  secondThreat,
} from '../store/store.fixtures.js';
import {
  currentAnnouncement,
  recordQuoteLength,
  resetAnnouncements,
} from '../canvas/announcements.js';
import { activeTranslator } from '../messages/locale.js';
import { withLanguage } from '../messages/locale.fixtures.js';
import { inLocale } from '../messages/messages.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import { present, undoable } from '../store/store.fixtures.js';
import {
  chooseFrom,
  editorTimeout,
  foundRecords,
  linkRecord,
  recordedThreat,
  recordRow,
  showThreatEditor,
  writeRecord,
} from './panel.fixtures.js';
import { AddWords, useAddingWords } from './adding.js';
import { ElementAssumptions } from './element-assumptions.js';
import type { RecordFieldMessage } from './records.js';
import type { RefusedField } from './refusals.js';
import {
  button,
  describedNumbers,
  noop,
  numbersIn,
  textbox,
} from '../ui/ui.fixtures.js';

const precedes = (first: Node, second: Node): boolean =>
  (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !==
  0;

const assumptionRows = (): readonly (string | undefined)[] =>
  [
    ...screen
      .getByRole('group', { name: /^Assumptions \d+$/u })
      .querySelectorAll<HTMLElement>('[data-record-row]'),
  ].map((row) => row.dataset['recordRow']);

const unfold = async (): Promise<void> => {
  const user = userEvent.setup();
  for (const toggle of screen.queryAllByRole('button', { expanded: false })) {
    await user.click(toggle);
  }
};

const showOpened = async (
  overrides: Parameters<typeof showThreatEditor>[0] = {},
): Promise<void> => {
  showThreatEditor({ threat: recordedThreat(firstThreat), ...overrides });
  await unfold();
};

type GroupProps = Pick<
  Parameters<typeof ElementAssumptions>[0],
  'held' | 'onHeld'
>;

function AssumptionsWithWord({ held, onHeld }: GroupProps) {
  const words = useAddingWords('spec');
  return (
    <>
      <ElementAssumptions
        adding={words.addingOf('assumption')}
        elementId={processElement}
        held={held}
        onHeld={onHeld}
      />
      <AddWords adds={['assumption']} label="Add to Service" words={words} />
    </>
  );
}

const showGroup = (
  held?: RefusedField,
  onHeld: GroupProps['onHeld'] = noop,
): void => {
  render(<AssumptionsWithWord held={held} onHeld={onHeld} />);
};

describe(
  'the records of a threat',
  () => {
    beforeEach(() => {
      modelStore.setState(initialState(recordedModel), true);
      resetAnnouncements();
    });

    it('opens one field with focus in it, listing the records of the model that are not on the threat, and leaves the model alone', async () => {
      const user = userEvent.setup();
      showThreatEditor({ threat: recordedThreat(secondThreat) });

      await user.click(button('Add mitigation'));

      expect(document.activeElement).toBe(
        textbox('Find or write a mitigation'),
      );
      expect(
        within(foundRecords())
          .getAllByRole('button')
          .map((option) => option.textContent),
      ).toEqual([expect.stringContaining('Read-only reader access')]);
      expect(present()).toBe(recordedModel);
    });

    it('keeps the field and what is typed in it when focus goes elsewhere, and says how many records match', async () => {
      const user = userEvent.setup();
      showThreatEditor({ threat: recordedThreat(secondThreat) });

      await user.click(button('Add mitigation'));
      await user.click(textbox('Description'));
      expect(document.activeElement).toBe(textbox('Description'));

      const field = textbox('Find or write a mitigation');
      await user.type(field, 'reader');
      expect(screen.getByTestId('record-matches').textContent).toBe('1 match.');
      await user.type(field, 'zzz');
      expect(screen.getByTestId('record-matches').textContent).toBe(
        'No match.',
      );
      await user.click(textbox('Description'));

      expect(field).toHaveProperty('value', 'readerzzz');
      expect(present()).toBe(recordedModel);
      expect(undoable()).toBe(0);
    });

    it('passes the records found and the new one in one Tab', async () => {
      const user = userEvent.setup();
      showThreatEditor({ threat: recordedThreat(secondThreat) });

      await user.click(button('Add mitigation'));
      await user.keyboard('reader');
      const finder = document.querySelector('[data-record-finder]');
      await user.tab();
      expect(foundRecords().contains(document.activeElement)).toBe(true);
      await user.tab();
      expect(finder?.contains(document.activeElement)).toBe(false);
    });

    it('leaves no record and no undo entry when the field is put away with Escape', async () => {
      const user = userEvent.setup();
      showThreatEditor({ threat: recordedThreat(secondThreat) });

      await user.click(button('Add mitigation'));
      await user.keyboard('Sign{Escape}');

      expect(
        screen.queryByRole('textbox', { name: 'Find or write a mitigation' }),
      ).toBeNull();
      expect(document.activeElement).toBe(button('Add mitigation'));
      expect(present()).toBe(recordedModel);
      expect(undoable()).toBe(0);
    });

    it('writes one proposed mitigation on the threat on Return, open on what it still lacks, which one undo takes back and one redo returns', async () => {
      showThreatEditor({ threat: recordedThreat(secondThreat) });

      await writeRecord('mitigation', 'Sign every session token');

      expect(present().mitigations).toHaveLength(2);
      expect(present().mitigations.at(-1)).toMatchObject({
        title: 'Sign every session token',
        status: 'proposed',
        threats: [secondThreat],
      });
      expect(document.activeElement).toBe(textbox('Mitigation 1 description'));
      expect(undoable()).toBe(1);

      act(() => {
        dispatch(Action.Undo());
      });
      expect(present()).toBe(recordedModel);
      expect(
        screen.queryByRole('textbox', { name: 'Mitigation 1 title' }),
      ).toBeNull();

      act(() => {
        dispatch(Action.Redo());
      });
      expect(screen.getByDisplayValue('Sign every session token')).toBe(
        textbox('Mitigation 1 title'),
      );
    });

    it('writes a new assumption unconfirmed, with focus on the row it makes', async () => {
      showThreatEditor({ threat: recordedThreat(secondThreat) });

      await writeRecord('assumption', 'Session tokens expire.');

      expect(present().assumptions.at(-1)).toMatchObject({
        prose: 'Session tokens expire.',
        status: 'unconfirmed',
        threats: [secondThreat],
      });
      expect(document.activeElement).toBe(
        button('Assumption 1, Session tokens expire.'),
      );
    });

    it('removes a record unlinked from its only threat, and one undo restores it with its link', async () => {
      const user = userEvent.setup();
      await showOpened();

      await user.click(button('Unlink mitigation 1'));

      expect(present().mitigations).toEqual([]);
      expect(document.activeElement).toBe(button('Add mitigation'));
      expect(currentAnnouncement().message).toContain(
        recordedModel.mitigations[0].title,
      );
      act(() => {
        dispatch(Action.Undo());
      });
      expect(present().mitigations).toEqual(recordedModel.mitigations);
    });

    it('announces a record kept on another threat differently from one the unlink removed', async () => {
      const user = userEvent.setup();
      act(() => {
        dispatch(
          Action.LinkMitigation({
            mitigationId: firstMitigation,
            threatId: secondThreat,
          }),
        );
      });
      await showOpened();

      await user.click(button('Unlink mitigation 1'));
      expect(present().mitigations).toHaveLength(1);
      const kept = currentAnnouncement().message;
      act(() => {
        dispatch(Action.Undo());
        dispatch(
          Action.UnlinkMitigation({
            mitigationId: firstMitigation,
            threatId: secondThreat,
          }),
        );
      });
      await user.click(button('Unlink mitigation 1'));
      expect(present().mitigations).toEqual([]);
      const removed = currentAnnouncement().message;

      expect(kept).toContain(recordedModel.mitigations[0].title);
      expect(removed).toContain(recordedModel.mitigations[0].title);
      expect(removed).not.toBe(kept);
    });

    it('names a record with a long first line by a bounded prefix when it is unlinked', async () => {
      const user = userEvent.setup();
      const long = `${'Every session token is signed and expires '.repeat(8)}soon.`;
      act(() => {
        dispatch(
          Action.ReplaceMitigation({
            mitigation: { ...recordedModel.mitigations[0], title: long },
          }),
        );
      });
      await showOpened();

      await user.click(button('Unlink mitigation 1'));

      const message = currentAnnouncement().message;
      expect(message).toContain(long.slice(0, recordQuoteLength / 2));
      expect(message).not.toContain(long);
      expect(message.length).toBeLessThan(long.length);
    });

    it('keeps a shared record on its other threats when it is unlinked here', async () => {
      const user = userEvent.setup();
      act(() => {
        dispatch(
          Action.LinkAssumption({
            assumptionId: firstAssumption,
            threatId: secondThreat,
          }),
        );
      });
      await showOpened();

      await user.click(button('Unlink assumption 1'));

      expect(present().assumptions).toMatchObject([
        { id: firstAssumption, threats: [secondThreat] },
      ]);
      expect(currentAnnouncement().message).toContain(
        recordedModel.assumptions[0].prose.slice(0, recordQuoteLength / 2),
      );
    });

    it('describes the unlink control of an assumption that also applies to the model, and keeps that assumption in the model when it leaves its only threat', async () => {
      const user = userEvent.setup();
      await showOpened();
      const unlink = button('Unlink assumption 1');
      expect(unlink.getAttribute('aria-describedby')).toBeNull();

      act(() => {
        dispatch(
          Action.LinkAssumptionToModel({ assumptionId: firstAssumption }),
        );
      });
      expect(
        document.getElementById(unlink.getAttribute('aria-describedby') ?? ''),
      ).not.toBeNull();

      await user.click(unlink);

      expect(present().assumptions).toMatchObject([
        { id: firstAssumption, threats: [], appliesToModel: true },
      ]);
      expect(currentAnnouncement().message).toContain(
        recordedModel.assumptions[0].prose.slice(0, recordQuoteLength / 2),
      );
    });

    it('finds a record by what is typed, puts it on the threat when picked, and names by number the other threats that hold it', async () => {
      const user = userEvent.setup();
      act(() => {
        dispatch(
          Action.AddMitigation({
            mitigation: {
              ...recordedModel.mitigations[0],
              id: mitigationId('mitigation-second'),
              title: 'Rotate session tokens',
            },
          }),
        );
      });
      showThreatEditor({ threat: recordedThreat(secondThreat) });

      await user.click(button('Add mitigation'));
      await user.keyboard('read');
      expect(
        within(foundRecords())
          .getAllByRole('button')
          .map((option) => option.textContent),
      ).toEqual([expect.stringContaining('Read-only reader access')]);
      await user.keyboard('{ArrowDown}{Enter}');

      expect(present().mitigations[0]).toMatchObject({
        id: firstMitigation,
        threats: [firstThreat, secondThreat],
      });
      expect(present().mitigations).toHaveLength(2);
      const linked = screen.getByRole('button', {
        name: 'Mitigation 1, Read-only reader access',
        expanded: false,
      });
      expect(document.activeElement).toBe(linked);
      expect(
        numbersIn(
          linked.closest('[data-record-row]')?.querySelector('p')?.textContent,
        ),
      ).toEqual([1]);
      await user.click(linked);
      expect(describedNumbers(button('Unlink mitigation 1'))).toEqual([1]);
    });

    it('offers what is typed as a new record under what it finds, and lists nothing where nothing matches', async () => {
      const user = userEvent.setup();
      showThreatEditor({ threat: recordedThreat(secondThreat) });
      await user.click(button('Add mitigation'));
      await user.keyboard('zzz');

      expect(
        screen.queryByRole('list', { name: 'Already in this model' }),
      ).toBeNull();
      await user.click(button('New mitigation “zzz”'));

      expect(present().mitigations.at(-1)?.title).toBe('zzz');
    });

    it('links the record whose title is typed in full on Enter, whatever its case, and writes another from the last item', async () => {
      const user = userEvent.setup();
      const before = present().mitigations.length;
      showThreatEditor({ threat: recordedThreat(secondThreat) });
      await user.click(button('Add mitigation'));
      await user.keyboard('read-only READER access{Enter}');

      expect(present().mitigations).toHaveLength(before);
      expect(
        present().mitigations.filter(({ threats }) =>
          threats.includes(secondThreat),
        ),
      ).toHaveLength(1);
    });

    it('writes a record of a title another has from the last item', async () => {
      const user = userEvent.setup();
      const before = present().mitigations.length;
      showThreatEditor({ threat: recordedThreat(secondThreat) });
      await user.click(button('Add mitigation'));
      await user.keyboard('Read-only reader access');
      await user.click(button('New mitigation “Read-only reader access”'));

      expect(present().mitigations).toHaveLength(before + 1);
    });

    it('keeps text the model refuses in the field, with the reason under it', async () => {
      const user = userEvent.setup();
      showThreatEditor({ threat: recordedThreat(secondThreat) });
      await user.click(button('Add assumption'));
      await user.paste(`Pasted${softHyphen}prose`);
      await user.keyboard('{Enter}');

      const field = textbox('Find or write an assumption');
      expect(field.getAttribute('aria-invalid')).toBe('true');
      expect(numbersIn(currentAnnouncement().message)).toEqual([7]);
      expect(describedNumbers(field)).toEqual([7]);
      expect(present()).toBe(recordedModel);

      await user.clear(field);
      await user.keyboard('Pasted prose{Enter}');

      expect(present().assumptions.at(-1)?.prose).toBe('Pasted prose');
    });

    it('heads each group with the count of the records it holds, and leaves it off with the last', async () => {
      const user = userEvent.setup();
      await showOpened();
      expect(
        screen.getByRole('group', { name: 'Mitigations 1' }),
      ).toBeDefined();
      expect(
        screen.getByRole('group', { name: 'Assumptions 1' }),
      ).toBeDefined();

      await user.click(button('Unlink mitigation 1'));

      expect(screen.queryByRole('group', { name: /^Mitigations/u })).toBeNull();
      expect(
        screen.getByRole('group', { name: 'Assumptions 1' }),
      ).toBeDefined();
    });

    it('puts a record status and Unlink in its name row, above fields that show no label of their own', async () => {
      await showOpened();
      const record = recordRow('Mitigation 1, Read-only reader access');
      const status = within(record).getByRole('combobox', {
        name: 'Mitigation 1 status',
      });
      const unlink = within(record).getByRole('button', {
        name: 'Unlink mitigation 1',
      });
      const title = within(record).getByRole('textbox', {
        name: 'Mitigation 1 title',
      });

      expect(precedes(status, unlink)).toBe(true);
      expect(precedes(unlink, title)).toBe(true);
      expect(record.querySelector('label')).toBeNull();
      expect(title.getAttribute('placeholder')).toBe(
        activeTranslator().t('fields.title'),
      );
    });

    it('draws each record card as a group holding its controls, and keeps their names', async () => {
      await showOpened();

      expect(
        within(recordRow('Mitigation 1, Read-only reader access')).getByRole(
          'combobox',
          { name: 'Mitigation 1 status' },
        ),
      ).toBeDefined();
      expect(
        within(recordRow('Assumption 1, Every editor is signed in.')).getByRole(
          'textbox',
          { name: 'Assumption 1' },
        ),
      ).toBeDefined();
    });

    describe('in French', () => {
      const french = inLocale('fr-CA');
      const card = (
        kind: 'enums.mitigation' | 'enums.assumption',
        headline: string,
      ) =>
        within(
          recordRow(
            french('fields.record-toggle', {
              name: french('fields.record-name', {
                kind: french(kind),
                number: 1,
              }),
              headline,
            }),
          ),
        );
      const first = (field: RecordFieldMessage): string =>
        french(field, { number: 1 });

      withLanguage('fr-CA');

      it('names each field after its kind of record and the record\'s number, so no "de" lands before the record\'s name', async () => {
        await showOpened();
        const mitigation = card('enums.mitigation', 'Read-only reader access');
        const assumption = card(
          'enums.assumption',
          'Every editor is signed in.',
        );

        expect(
          mitigation.getByRole('textbox', {
            name: first('fields.mitigation-title-field'),
          }),
        ).toHaveProperty('value', 'Read-only reader access');
        expect(
          mitigation.getByRole('textbox', {
            name: first('fields.mitigation-prose-field'),
          }),
        ).toHaveProperty('value', '');
        expect(
          mitigation.getByRole('combobox', {
            name: first('fields.mitigation-status-field'),
          }),
        ).toBeDefined();
        expect(
          assumption.getByRole('textbox', {
            name: first('fields.assumption-prose-field'),
          }),
        ).toHaveProperty('value', 'Every editor is signed in.');
        expect(
          assumption.getByRole('combobox', {
            name: first('fields.assumption-status-field'),
          }),
        ).toBeDefined();
      });

      it('names Unlink after the record with the article its kind takes', async () => {
        await showOpened();

        expect(button('Délier la mesure 1')).toBeDefined();
        expect(button('Délier l’hypothèse 1')).toBeDefined();
      });
    });

    describe('in Swedish', () => {
      withLanguage('sv');

      it("names each field of a record with the record's kind in lower case", async () => {
        await showOpened();

        expect(textbox('Titel på åtgärd 1')).toBeDefined();
        expect(textbox('Beskrivning av åtgärd 1')).toBeDefined();
        expect(
          screen.getByRole('combobox', { name: 'Status för åtgärd 1' }),
        ).toBeDefined();
        expect(
          screen.getByRole('combobox', { name: 'Status för antagande 1' }),
        ).toBeDefined();
      });
    });

    it('changes a status in place as one undo step that moves no threat status', async () => {
      showThreatEditor({ threat: recordedThreat(firstThreat) });

      await chooseFrom('Mitigation 1 status', 'Verified');

      expect(present().mitigations[0].status).toBe('verified');
      expect(present().threats).toBe(recordedModel.threats);
      expect(undoable()).toBe(1);
    });

    it('drops a refusal whose row another edit took away', async () => {
      const user = userEvent.setup();
      const onRefusal = vi.fn<(refused: RefusedField | undefined) => void>();
      await showOpened({ onRefusal: onRefusal });

      await user.click(textbox('Mitigation 1 title'));
      await user.keyboard(`{End}${softHyphen}`);
      await user.tab();
      expect(onRefusal.mock.lastCall?.[0]).toBeDefined();

      act(() => {
        dispatch(
          Action.UnlinkMitigation({
            mitigationId: firstMitigation,
            threatId: firstThreat,
          }),
        );
      });

      expect(onRefusal).toHaveBeenLastCalledWith(undefined);
    });

    it('edits a mitigation title and description in place, each as one replace', async () => {
      const user = userEvent.setup();
      await showOpened();

      await user.click(textbox('Mitigation 1 title'));
      await user.keyboard(' for readers');
      await user.tab();
      await user.keyboard('Links carry a scope.');
      await user.tab();

      expect(present().mitigations).toMatchObject([
        {
          id: firstMitigation,
          title: 'Read-only reader access for readers',
          prose: 'Links carry a scope.',
          threats: [firstThreat],
        },
      ]);
      expect(undoable()).toBe(2);
      act(() => {
        dispatch(Action.Undo());
      });
      expect(present().mitigations[0]).toMatchObject({
        title: 'Read-only reader access for readers',
        prose: '',
      });
    });

    it('puts an existing assumption on the threat and changes its status in place', async () => {
      showThreatEditor({ threat: recordedThreat(secondThreat) });

      await linkRecord('assumption', 'Every editor is signed in.');
      expect(present().assumptions[0].threats).toEqual([
        firstThreat,
        secondThreat,
      ]);

      await chooseFrom('Assumption 1 status', 'Invalidated');

      expect(present().assumptions[0].status).toBe('invalidated');
      expect(present().threats).toBe(recordedModel.threats);
      expect(undoable()).toBe(2);
    });

    it('keeps shown rows in place while a record is added, linked, undone, redone or edited in another tab, and mounts again in model order', async () => {
      showThreatEditor({ threat: recordedThreat(secondThreat) });

      await writeRecord('assumption', 'Session tokens expire.');
      const added = present().assumptions.at(-1)?.id;
      await linkRecord('assumption', 'Every editor is signed in.');

      expect(assumptionRows()).toEqual([added, firstAssumption]);
      expect(document.activeElement).toBe(
        screen.getByRole('button', {
          name: 'Assumption 2, Every editor is signed in.',
        }),
      );

      act(() => {
        dispatch(Action.Undo());
      });
      expect(assumptionRows()).toEqual([added]);
      act(() => {
        dispatch(Action.Redo());
      });
      expect(assumptionRows()).toEqual([added, firstAssumption]);

      const { present: model, ...synced } = modelStore.getState();
      act(() => {
        dispatch(
          Action.Followed({
            state: {
              ...synced,
              opensAnother: false,
              saves: false,
              present: {
                ...model,
                assumptions: model.assumptions.map((assumption) =>
                  assumption.id === firstAssumption
                    ? { ...assumption, prose: 'Edited in another tab.' }
                    : assumption,
                ),
              },
            },
          }),
        );
      });
      expect(assumptionRows()).toEqual([added, firstAssumption]);

      cleanup();
      showThreatEditor({ threat: recordedThreat(secondThreat) });
      expect(assumptionRows()).toEqual([firstAssumption, added]);
    });

    it('gives a row brought back by undoing its unlink its old slot', async () => {
      const user = userEvent.setup();
      showThreatEditor({ threat: recordedThreat(secondThreat) });
      await linkRecord('assumption', 'Every editor is signed in.');
      await writeRecord('assumption', 'Session tokens expire.');
      const added = present().assumptions.at(-1)?.id;
      expect(assumptionRows()).toEqual([firstAssumption, added]);

      await unfold();
      await user.click(button('Unlink assumption 1'));
      expect(assumptionRows()).toEqual([added]);
      act(() => {
        dispatch(Action.Undo());
      });

      expect(assumptionRows()).toEqual([firstAssumption, added]);
    });

    it('gives a record linked again after its unlink its old slot', async () => {
      const user = userEvent.setup();
      showThreatEditor({ threat: recordedThreat(secondThreat) });
      await linkRecord('assumption', 'Every editor is signed in.');
      await writeRecord('assumption', 'Session tokens expire.');
      const added = present().assumptions.at(-1)?.id;

      await unfold();
      await user.click(button('Unlink assumption 1'));
      await linkRecord('assumption', 'Every editor is signed in.');

      expect(assumptionRows()).toEqual([firstAssumption, added]);
      expect(document.activeElement).toBe(
        screen.getByRole('button', {
          name: 'Assumption 1, Every editor is signed in.',
          expanded: true,
        }),
      );
    });

    it('drops a held draft for a record no longer on the threat, rather than reopening it', () => {
      const onRefusal = vi.fn<(refused: RefusedField | undefined) => void>();
      showThreatEditor({
        threat: recordedThreat(secondThreat),
        held: {
          field: 'mitigation/title/mitigation-culled',
          text: `Pasted${softHyphen}title`,
          said: () => 'A refusal',
        },
        onRefusal: onRefusal,
      });

      expect(
        screen.queryByRole('textbox', { name: 'Mitigation 1 title' }),
      ).toBeNull();
      expect(onRefusal).toHaveBeenLastCalledWith(undefined);
    });

    it('puts focus on the word that adds one when an undo takes the focused row away', async () => {
      showThreatEditor({ threat: recordedThreat(secondThreat) });
      await writeRecord('mitigation', 'Sign every session token');
      expect(document.activeElement).toBe(textbox('Mitigation 1 description'));

      act(() => {
        dispatch(Action.Undo());
      });

      expect(document.activeElement).toBe(button('Add mitigation'));
    });
  },
  editorTimeout,
);

describe(
  'the assumptions of an element, over the word that adds one',
  () => {
    beforeEach(() => {
      modelStore.setState(initialState(recordedModel), true);
      resetAnnouncements();
    });

    it('opens its one field on the word, writes nothing from an empty one, and is left off once the field is put away', async () => {
      const user = userEvent.setup();
      showGroup();
      expect(screen.queryByRole('group', { name: /^Assumptions/u })).toBeNull();

      await user.click(button('Add assumption'));
      expect(document.activeElement).toBe(
        textbox('Find or write an assumption'),
      );
      await user.keyboard('{Enter}');
      expect(present()).toBe(recordedModel);
      await user.keyboard('{Escape}');

      expect(screen.queryByRole('group', { name: /^Assumptions/u })).toBeNull();
      expect(document.activeElement).toBe(button('Add assumption'));
      expect(present()).toBe(recordedModel);
      expect(undoable()).toBe(0);
    });

    it('reports a refused draft typed in the row it wrote by its field, and puts it back in that row', async () => {
      const user = userEvent.setup();
      const onHeld = vi.fn<(refused: RefusedField | undefined) => void>();
      showGroup(undefined, onHeld);
      await writeRecord('assumption', 'Session tokens expire.');
      const written = present();
      const { id } = written.assumptions[1];

      await user.clear(textbox('Assumption 1'));
      await user.keyboard(`Pasted${softHyphen}prose`);
      await user.tab();

      expect(present()).toBe(written);
      expect(textbox('Assumption 1').getAttribute('aria-invalid')).toBe('true');
      const reported = onHeld.mock.lastCall?.[0];
      expect(reported).toMatchObject({
        field: `assumption/prose/${id}`,
        text: `Pasted${softHyphen}prose`,
      });

      cleanup();
      showGroup(reported);

      expect(screen.getByDisplayValue(`Pasted${softHyphen}prose`)).toBe(
        textbox('Assumption 1'),
      );
    });

    it('settles a refused draft once it is corrected, which keeps the record', async () => {
      const user = userEvent.setup();
      const onHeld = vi.fn<(refused: RefusedField | undefined) => void>();
      showGroup(undefined, onHeld);
      await writeRecord('assumption', 'Session tokens expire.');
      await user.clear(textbox('Assumption 1'));
      await user.keyboard(`Pasted${softHyphen}prose`);
      await user.tab();
      expect(onHeld.mock.lastCall?.[0]).toBeDefined();

      await user.clear(textbox('Assumption 1'));
      await user.keyboard('Pasted prose');
      await user.tab();

      expect(present().assumptions.at(-1)?.prose).toBe('Pasted prose');
      expect(onHeld).toHaveBeenLastCalledWith(undefined);
    });

    it('puts an assumption it finds on the element, with focus on its row', async () => {
      showGroup();

      await linkRecord('assumption', 'Every editor is signed in.');

      expect(present().assumptions).toHaveLength(1);
      expect(present().assumptions[0].elements).toEqual([processElement]);
      expect(document.activeElement).toBe(
        button('Assumption 1, Every editor is signed in.'),
      );
    });
  },
  editorTimeout,
);
