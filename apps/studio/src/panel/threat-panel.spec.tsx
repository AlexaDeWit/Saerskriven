import {
  elementOf,
  renameElement,
  type ElementId,
  type Severity,
  type Threat,
  type ThreatStatus,
} from '@saerskriven/model';
import { Result } from 'effect';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  currentAnnouncement,
  resetAnnouncements,
} from '../canvas/announcements.js';
import { runRegistered } from '../commands/commands.fixtures.js';
import { Action } from '../store/actions.js';
import { FileLifecycle, initialState } from '../store/state.js';
import {
  actorElement,
  firstThreat,
  foreignSource,
  present,
  processElement,
  sampleElement,
  sampleModel,
  sampleThreat,
  undoable,
} from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import {
  addThreatWord,
  attachments,
  chooseThreatAction,
  editorTimeout,
  foundRecords,
  linkRecord,
  listedThreats,
  refusedDraft,
  refusedProse,
  toggleAttachment,
  typeRefusedProse,
  writeRecord,
} from './panel.fixtures.js';
import type { HeldDraft } from './threat-list.js';
import { ThreatPanel, type ThreatPanelProps } from './threat-panel.js';
import {
  button,
  describedNumbers,
  detailsTab,
  noop,
  numbersIn,
  textbox,
  threatsTab,
} from '../ui/ui.fixtures.js';
import {
  heldElement,
  redrawn,
  softHyphen,
  threatId,
} from '@saerskriven/model/fixtures';
import {
  boundaryElement,
  canvasModel,
  noteElement,
  requestFlow,
} from '../canvas/canvas.fixtures.js';
import { activeTranslator } from '../messages/locale.js';

const panelProps = (
  overrides: Partial<ThreatPanelProps> = {},
): ThreatPanelProps => ({
  drafts: new Map(),
  focusing: false,
  onClose: noop,
  wide: false,
  onToggleWidth: noop,
  onFocused: noop,
  subject: { kind: 'element', element: sampleModel.elements[0] },
  ...overrides,
});

const showPanel = (
  selection: ElementId,
  overrides: Partial<ThreatPanelProps> = {},
): void => {
  dispatch(Action.Select({ elementIds: [selection] }));
  render(
    <ThreatPanel
      {...panelProps({
        subject: {
          kind: 'element',
          element: elementOf(sampleElement(selection)),
        },
        ...overrides,
      })}
    />,
  );
};

const titleField = (): HTMLElement =>
  screen.getByRole('textbox', { name: 'Title' });

const readerThreat = (): HTMLElement =>
  screen.getByRole('button', { name: /A reader edits/u });

const severityOf = (): string =>
  screen.getByRole('combobox', { name: 'Severity' }).textContent ?? '';

const threatsInStore = (): number =>
  modelStore.getState().present.threats.length;

const shareThreat = (): void => {
  dispatch(
    Action.ReplaceThreat({
      threat: {
        ...modelStore.getState().present.threats[0],
        elements: [actorElement, processElement],
      },
    }),
  );
};

const reviewedThreats: readonly Threat[] = (
  [
    ['threat-mitigated-high', 'mitigated', 'high'],
    ['threat-open-low', 'open', 'low'],
    ['threat-accepted-critical', 'accepted-risk', 'critical'],
    ['threat-open-critical', 'open', 'critical'],
  ] as const satisfies readonly (readonly [string, ThreatStatus, Severity])[]
).map(([id, status, severity], index) => ({
  ...sampleThreat,
  id: threatId(id),
  number: index + 1,
  title: id,
  status,
  severity,
}));

const withReviewedThreats = (): void => {
  modelStore.setState(
    initialState({
      ...sampleModel,
      threats: [...reviewedThreats],
      lastIssuedThreatNumber: reviewedThreats.length,
    }),
    true,
  );
};

const listed = (): readonly (string | undefined)[] =>
  listedThreats(screen.getByTestId('threat-panel'));

const writtenTitle = 'A forged session token';

const addThreat = (): Promise<void> => writeRecord('threat', writtenTitle);

const threatFinder = (): HTMLElement => textbox('Find or write a threat');

const threatsPage = () =>
  within(screen.getByRole('tabpanel', { name: /^Threats/u }));

const showInThreatDragon = (
  selection: ElementId,
  props: Partial<ThreatPanelProps> = {},
): void => {
  modelStore.setState(
    {
      ...initialState(canvasModel),
      file: FileLifecycle.Opened({ name: 'model.json', source: foreignSource }),
    },
    true,
  );
  showPanel(selection, {
    subject: { kind: 'element', element: heldElement(canvasModel, selection) },
    ...props,
  });
};

describe(
  'ThreatPanel',
  () => {
    beforeEach(() => {
      modelStore.setState(initialState(sampleModel), true);
      resetAnnouncements();
    });

    it('lists the names of every element sharing a threat', () => {
      shareThreat();
      showPanel(actorElement);
      act(() => {
        readerThreat().click();
      });
      expect(attachments().textContent).toContain(
        sampleElement(actorElement).name,
      );
      expect(attachments().textContent).toContain(
        sampleElement(processElement).name,
      );
    });

    it('puts a threat it finds on the element, as one undo step, open with focus on its disclosure', async () => {
      showPanel(processElement);

      await linkRecord('threat', sampleThreat.title);

      expect(present().threats[0].elements).toEqual([
        actorElement,
        processElement,
      ]);
      expect(threatsInStore()).toBe(1);
      expect(undoable()).toBe(1);
      expect(numbersIn(currentAnnouncement().message)).toEqual([1]);
      expect(
        screen.queryByRole('textbox', { name: 'Find or write a threat' }),
      ).toBeNull();
      expect(document.activeElement).toBe(readerThreat());
      expect(readerThreat().getAttribute('aria-expanded')).toBe('true');
    });

    it('offers a threat attached to nothing before the threats attached elsewhere, and none the element already holds', async () => {
      const user = userEvent.setup();
      const loose: Threat = {
        ...sampleThreat,
        id: threatId('threat-loose'),
        number: 2,
        title: 'A threat that arrived attached to nothing',
        elements: [],
      };
      const held: Threat = {
        ...sampleThreat,
        id: threatId('threat-held'),
        number: 3,
        title: 'A threat the element already holds',
        elements: [processElement],
      };
      modelStore.setState(
        initialState({
          ...sampleModel,
          threats: [...sampleModel.threats, held, loose],
          lastIssuedThreatNumber: 3,
        }),
        true,
      );
      showPanel(processElement);

      await user.click(addThreatWord());

      expect(document.activeElement).toBe(threatFinder());
      expect(
        within(foundRecords())
          .getAllByRole('button')
          .map((option) => option.textContent),
      ).toEqual([
        expect.stringContaining(loose.title),
        expect.stringContaining(sampleThreat.title),
      ]);
    });

    it('puts a threat on another element from its line, as one undo step', async () => {
      const user = userEvent.setup();
      showPanel(actorElement);
      await user.click(readerThreat());

      await toggleAttachment('Studio');

      expect(present().threats[0].elements).toEqual([
        actorElement,
        processElement,
      ]);
      expect(undoable()).toBe(1);
      expect(numbersIn(currentAnnouncement().message)).toEqual([1]);

      act(() => {
        dispatch(Action.Undo());
      });

      expect(present().threats[0].elements).toEqual([actorElement]);
    });

    it('takes a threat off another element, leaving it here with its list open', async () => {
      const user = userEvent.setup();
      shareThreat();
      showPanel(processElement);
      await user.click(readerThreat());

      await toggleAttachment('Reader');

      expect(present().threats[0].elements).toEqual([processElement]);
      expect(threatsInStore()).toBe(1);
      expect(numbersIn(currentAnnouncement().message)).toEqual([1]);
      expect(document.activeElement?.closest('[role="dialog"]')).not.toBeNull();
    });

    it('takes a threat off the list with Take off this element, keeping it on its other element, with focus on the Add threat word', async () => {
      const user = userEvent.setup();
      shareThreat();
      showPanel(actorElement);
      await user.click(readerThreat());

      await chooseThreatAction('Take off this element');

      expect(present().threats[0].elements).toEqual([processElement]);
      expect(listed()).toEqual([]);
      expect(document.activeElement).toBe(addThreatWord());
    });

    it('removes the threat when it comes off its last element, and one undo brings it back', async () => {
      const user = userEvent.setup();
      showPanel(actorElement);
      await user.click(readerThreat());

      await toggleAttachment('Reader');

      expect(threatsInStore()).toBe(0);
      expect(undoable()).toBe(1);
      expect(numbersIn(currentAnnouncement().message)).toEqual([1]);
      expect(document.activeElement).toBe(addThreatWord());

      act(() => {
        dispatch(Action.Undo());
      });

      expect(present().threats[0].elements).toEqual([actorElement]);
    });

    it('names the selected element and lists what is recorded against it', () => {
      showPanel(actorElement);

      expect(screen.getByRole('heading', { name: 'Reader' })).toBeDefined();
      expect(readerThreat()).toBeDefined();
    });

    it('opens on a Threats tab carrying the threat count, beside a Details tab', () => {
      showPanel(actorElement);

      expect(threatsTab().getAttribute('aria-selected')).toBe('true');
      expect(detailsTab().getAttribute('aria-selected')).toBe('false');
      expect(addThreatWord()).toBeDefined();
      expect(
        screen.queryByRole('textbox', { name: 'Description of Reader' }),
      ).toBeNull();
    });

    it('holds the element description on Details, and offers its scope and its properties to record there', async () => {
      const user = userEvent.setup();
      showPanel(actorElement);

      await user.click(detailsTab());

      expect(textbox('Description of Reader')).toBeDefined();
      expect(screen.queryByRole('button', { name: 'Add threat' })).toBeNull();
      expect(
        screen.queryByRole('button', { name: /A reader edits/u }),
      ).toBeNull();

      await user.click(button('Add property'));

      expect(
        within(screen.getByRole('list', { name: 'Properties to add' }))
          .getAllByRole('button')
          .map((option) => option.textContent),
      ).toEqual(['Provides authentication', 'Out of scope']);
    });

    it('moves between its tabs from the keyboard as a tab list does, then on to the threats and the word that adds one', async () => {
      const user = userEvent.setup();
      showPanel(actorElement);
      act(() => {
        threatsTab().focus();
      });

      await user.keyboard('{ArrowRight}');
      expect(document.activeElement).toBe(detailsTab());
      expect(detailsTab().getAttribute('aria-selected')).toBe('true');
      await user.keyboard('{Home}');
      expect(document.activeElement).toBe(threatsTab());
      expect(threatsTab().getAttribute('aria-selected')).toBe('true');
      await user.keyboard('{Tab}');
      expect(document.activeElement).toBe(readerThreat());
      await user.keyboard('{Tab}');

      expect(document.activeElement).toBe(addThreatWord());
    });

    it('keeps an open threat open through a visit to Details', async () => {
      const user = userEvent.setup();
      showPanel(actorElement);
      await user.click(readerThreat());

      await user.click(detailsTab());
      await user.click(threatsTab());

      expect(titleField()).toBeDefined();
    });

    it('counts the threats on its Threats tab as one is added', async () => {
      showPanel(processElement);
      expect(numbersIn(threatsTab().textContent)).toEqual([0]);

      await addThreat();

      expect(numbersIn(threatsTab().textContent)).toEqual([1]);
    });

    it('names a flow left unlabelled from its ends in its heading', () => {
      const unlabelled = Result.getOrThrow(
        renameElement(canvasModel, requestFlow, ''),
      );
      modelStore.setState(
        { ...initialState(unlabelled), selection: [requestFlow] },
        true,
      );
      render(
        <ThreatPanel
          {...panelProps({
            subject: {
              kind: 'element',
              element: heldElement(unlabelled, requestFlow),
            },
          })}
        />,
      );

      expect(
        screen.getByRole('heading', { name: 'Flow from Reader to Studio' }),
      ).toBeDefined();
    });

    it('heads an element called nothing by its kind, opening with a capital', () => {
      const nameless = {
        ...elementOf(sampleElement(processElement)),
        name: '',
      };
      modelStore.setState(
        {
          ...initialState(
            redrawn(sampleModel, (element) =>
              element.id === processElement
                ? { ...element, name: '' }
                : element,
            ),
          ),
          selection: [processElement],
        },
        true,
      );
      render(
        <ThreatPanel
          {...panelProps({ subject: { kind: 'element', element: nameless } })}
        />,
      );

      expect(
        screen.getByRole('heading', { name: 'The process' }),
      ).toBeDefined();
    });

    it('lists the threats still open first, each status from the highest severity down', () => {
      withReviewedThreats();
      showPanel(actorElement);

      expect(listed()).toEqual([
        'threat-open-critical',
        'threat-open-low',
        'threat-accepted-critical',
        'threat-mitigated-high',
      ]);
    });

    it('holds its order while it is open, and sorts again when it opens next', async () => {
      withReviewedThreats();
      showPanel(actorElement);
      const shown = listed();

      act(() => {
        dispatch(
          Action.ReplaceThreat({
            threat: { ...reviewedThreats[0], status: 'open' },
          }),
        );
      });
      await addThreat();

      expect(listed()).toEqual([...shown, present().threats.at(-1)?.id]);
      cleanup();
      showPanel(actorElement);
      expect(listed().slice(0, 2)).toEqual([
        'threat-open-critical',
        'threat-mitigated-high',
      ]);
    });

    it('moves focus to the threat listed after a deleted one', async () => {
      const user = userEvent.setup();
      withReviewedThreats();
      showPanel(actorElement);
      await user.click(
        screen.getByRole('button', { name: /threat-open-critical/u }),
      );

      await chooseThreatAction('Delete threat 4');

      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: /threat-open-low/u }),
      );
    });

    it('lists nothing for an element no threat names, and still offers an add', () => {
      showPanel(processElement);

      expect(screen.queryByText(sampleModel.threats[0].title)).toBeNull();
      expect(
        screen.getByText('No threats are recorded against this element.'),
      ).toBeDefined();
      expect(addThreatWord()).toBeDefined();
    });

    it('writes a threat on the selected element with Enter, as one undo step, focused on its description without a duplicate message', async () => {
      showPanel(processElement);

      await addThreat();

      expect(threatsInStore()).toBe(2);
      expect(present().threats.at(-1)).toMatchObject({
        title: writtenTitle,
        elements: [processElement],
        appliesToModel: false,
      });
      expect(undoable()).toBe(1);
      expect(titleField()).toHaveProperty('value', writtenTitle);
      expect(document.activeElement).toBe(textbox('Description'));
      expect(currentAnnouncement().message).toBe('');
    });

    it('deletes a threat, moving focus to the one that takes its place', async () => {
      showPanel(actorElement);
      await addThreat();

      await chooseThreatAction('Delete threat 2');

      expect(threatsInStore()).toBe(1);
      expect(document.activeElement).toBe(readerThreat());
      expect(numbersIn(currentAnnouncement().message)).toEqual([2]);
    });

    it('deletes the last threat of an element, moving focus to the Add threat word', async () => {
      showPanel(processElement);
      await addThreat();

      await chooseThreatAction('Delete threat 2');

      expect(threatsInStore()).toBe(1);
      expect(document.activeElement).toBe(addThreatWord());
    });

    it('hands focus to the Add threat word when an undo takes away the threat holding it, and back to its title on redo', async () => {
      showPanel(processElement);
      await addThreat();

      runRegistered('undo');

      expect(threatsInStore()).toBe(1);
      expect(document.activeElement).toBe(addThreatWord());

      runRegistered('redo');

      expect(threatsInStore()).toBe(2);
      expect(document.activeElement).toBe(titleField());
    });

    it('leaves focus in another threat when an undo or redo takes away the threat just added', async () => {
      const user = userEvent.setup();
      showPanel(actorElement);
      await addThreat();
      await user.click(readerThreat());
      const kept = titleField();
      await user.click(kept);

      runRegistered('undo');

      expect(threatsInStore()).toBe(1);
      expect(document.activeElement).toBe(kept);

      runRegistered('redo');

      expect(threatsInStore()).toBe(2);
      expect(document.activeElement).toBe(kept);
    });

    it('leaves focus outside the panel where an undo or redo moves a threat', async () => {
      const user = userEvent.setup();
      render(<button type="button">Canvas</button>);
      const canvas = screen.getByRole('button', { name: 'Canvas' });
      showPanel(processElement);
      await addThreat();
      act(() => {
        canvas.focus();
      });

      runRegistered('undo');
      expect(document.activeElement).toBe(canvas);
      runRegistered('redo');
      expect(document.activeElement).toBe(canvas);

      await user.click(titleField());
      runRegistered('undo');
      expect(document.activeElement).toBe(addThreatWord());
      act(() => {
        canvas.focus();
      });
      runRegistered('redo');

      expect(threatsInStore()).toBe(2);
      expect(document.activeElement).toBe(canvas);
    });

    it('forgets an undone threat that came back while focus was elsewhere', async () => {
      render(<button type="button">Canvas</button>);
      const canvas = screen.getByRole('button', { name: 'Canvas' });
      showPanel(processElement);
      await addThreat();
      runRegistered('undo');
      act(() => {
        canvas.focus();
      });
      runRegistered('redo');
      await chooseThreatAction('Delete threat 2');
      expect(document.activeElement).toBe(addThreatWord());

      runRegistered('undo');

      expect(threatsInStore()).toBe(2);
      expect(document.activeElement).toBe(addThreatWord());
    });

    it('commits a severity change as one undoable step', async () => {
      const user = userEvent.setup();
      showPanel(actorElement);
      await user.click(readerThreat());

      await user.click(screen.getByRole('combobox', { name: 'Severity' }));
      await user.click(screen.getByRole('option', { name: 'Critical' }));
      expect(severityOf()).toContain('Critical');

      act(() => {
        dispatch(Action.Undo());
      });

      expect(severityOf()).toContain('Medium');
    });

    it('keeps a refused draft on screen where the threat would collapse, and says so', async () => {
      const user = userEvent.setup();
      showPanel(actorElement);
      await user.click(readerThreat());

      await typeRefusedProse(user);
      await user.click(readerThreat());

      expect(refusedDraft()).toBeDefined();
      expect(describedNumbers(textbox('Description'))).toEqual([7]);
      expect(currentAnnouncement().message.trim()).not.toBe('');
      expect(modelStore.getState().present.threats[0].description).toBe('');

      await user.click(textbox('Description'));
      await user.keyboard('x');

      expect(currentAnnouncement().message).toBe('');
      expect(textbox('Description').getAttribute('aria-invalid')).toBe('true');
    });

    it('puts no threat it finds on the element while another holds a refused draft, moves focus to the field holding it, and puts it on once the text is cleared', async () => {
      const user = userEvent.setup();
      showPanel(processElement);
      await addThreat();
      await typeRefusedProse(user);
      await user.tab();
      resetAnnouncements();
      const before = present();

      await linkRecord('threat', sampleThreat.title);

      expect(present()).toBe(before);
      expect(refusedDraft().getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(refusedDraft());
      expect(currentAnnouncement().message).toBe('');

      await user.clear(refusedDraft());
      await user.click(within(foundRecords()).getByRole('button'));

      expect(present().threats[0].elements).toEqual([
        actorElement,
        processElement,
      ]);
      expect(document.activeElement).toBe(readerThreat());
      expect(readerThreat().getAttribute('aria-expanded')).toBe('true');
    });

    it('keeps a refused draft on screen where a redo brings another threat back, with focus left on the Add threat word', async () => {
      const user = userEvent.setup();
      showPanel(actorElement);
      await addThreat();
      await user.click(readerThreat());
      await typeRefusedProse(user);
      await user.click(
        screen.getByRole('button', { name: new RegExp(writtenTitle, 'u') }),
      );
      runRegistered('undo');
      expect(threatsInStore()).toBe(1);
      expect(document.activeElement).toBe(addThreatWord());

      runRegistered('redo');

      expect(threatsInStore()).toBe(2);
      expect(
        screen
          .getByRole('button', { name: new RegExp(writtenTitle, 'u') })
          .getAttribute('aria-expanded'),
      ).toBe('false');
      expect(refusedDraft().getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(addThreatWord());
    });

    it('adds nothing while another threat holds a refused draft, moves focus to the field holding it and says nothing more, and adds again once the text is cleared', async () => {
      const user = userEvent.setup();
      const drafts = new Map<ElementId, HeldDraft>();
      showPanel(actorElement, { drafts });
      await user.click(readerThreat());
      await typeRefusedProse(user);
      await user.tab();
      resetAnnouncements();
      const before = present();

      await addThreat();

      expect(present()).toBe(before);
      expect(refusedDraft().getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(refusedDraft());
      expect(drafts.get(actorElement)).toMatchObject({
        threatId: firstThreat,
        text: refusedProse,
      });
      expect(currentAnnouncement().message).toBe('');

      await user.clear(refusedDraft());
      expect(threatFinder()).toHaveProperty('value', writtenTitle);
      await user.click(threatFinder());
      await user.keyboard('{Enter}');

      expect(threatsInStore()).toBe(2);
      expect(readerThreat().getAttribute('aria-expanded')).toBe('false');
      expect(titleField()).toHaveProperty('value', writtenTitle);
      expect(document.activeElement).toBe(textbox('Description'));
    });

    it('hands a refused draft to the map it was given, keyed by the threat it was typed on', async () => {
      const user = userEvent.setup();
      const drafts = new Map<ElementId, HeldDraft>();
      showPanel(actorElement, { drafts });
      await user.click(readerThreat());

      await typeRefusedProse(user);
      await user.click(readerThreat());

      expect(drafts.get(actorElement)).toMatchObject({
        threatId: firstThreat,
        field: 'Description',
        text: refusedProse,
      });
      expect(
        drafts.get(actorElement)?.said(activeTranslator().t).trim(),
      ).not.toBe('');
    });

    it('opens on the draft it was given without repeating its past refusal', () => {
      const drafts = new Map<ElementId, HeldDraft>([
        [
          actorElement,
          {
            threatId: firstThreat,
            field: 'Description',
            text: refusedProse,
            said: () => 'A refusal',
          },
        ],
      ]);
      showPanel(actorElement, { drafts });

      expect(refusedDraft()).toBeDefined();
      expect(currentAnnouncement().message).toBe('');
    });

    it('drops a refusal an undo settled, and lets the threat collapse again', async () => {
      const user = userEvent.setup();
      showPanel(actorElement);
      await user.click(readerThreat());
      await user.click(textbox('Description'));
      await user.keyboard('Prose the model takes');
      await user.tab();

      await user.click(textbox('Description'));
      await user.keyboard(softHyphen);
      await user.click(readerThreat());
      expect(currentAnnouncement().message.trim()).not.toBe('');

      act(() => {
        dispatch(Action.Undo());
      });

      expect(currentAnnouncement().message).toBe('');

      await user.click(readerThreat());

      expect(screen.queryByRole('textbox', { name: 'Description' })).toBeNull();
    });

    it('lets the threat collapse once the refused text is corrected', async () => {
      const user = userEvent.setup();
      showPanel(actorElement);
      await user.click(readerThreat());
      await typeRefusedProse(user);
      await user.click(readerThreat());

      await user.clear(textbox('Description'));
      await user.keyboard('Pasted prose');
      await user.click(readerThreat());

      expect(screen.queryByRole('textbox', { name: 'Description' })).toBeNull();
      expect(modelStore.getState().present.threats[0].description).toBe(
        'Pasted prose',
      );
    });

    it('lets the threat collapse once refused text typed in a record is corrected in place', async () => {
      const user = userEvent.setup();
      showPanel(actorElement);
      await user.click(readerThreat());
      await writeRecord('assumption', 'Assumed');
      await user.click(textbox('Assumption 1'));
      await user.paste(softHyphen);
      await user.click(readerThreat());
      expect(textbox('Assumption 1').getAttribute('aria-invalid')).toBe('true');

      await user.clear(textbox('Assumption 1'));
      await user.keyboard('Assumed prose');
      await user.click(readerThreat());

      expect(present().assumptions).toMatchObject([{ prose: 'Assumed prose' }]);
      expect(readerThreat().getAttribute('aria-expanded')).toBe('false');
    });

    it('shows Threats again when focus is asked for while Details shows', async () => {
      const user = userEvent.setup();
      const props = panelProps({
        subject: {
          kind: 'element',
          element: elementOf(sampleElement(actorElement)),
        },
      });
      dispatch(Action.Select({ elementIds: [actorElement] }));
      const { rerender } = render(<ThreatPanel {...props} />);
      await user.click(detailsTab());

      rerender(<ThreatPanel {...props} focusing />);

      expect(threatsTab().getAttribute('aria-selected')).toBe('true');
      expect(document.activeElement).toBe(addThreatWord());
    });

    it('moves focus to the Add threat word when it is asked for, and not before', () => {
      const focused = vi.fn<() => void>();
      const props = panelProps({
        onFocused: focused,
        subject: {
          kind: 'element',
          element: elementOf(sampleElement(processElement)),
        },
      });
      dispatch(Action.Select({ elementIds: [processElement] }));
      const { rerender } = render(<ThreatPanel {...props} />);
      expect(document.activeElement).toBe(document.body);

      rerender(<ThreatPanel {...props} focusing />);

      expect(document.activeElement).toBe(addThreatWord());
      expect(focused).toHaveBeenCalled();
    });

    it('closes on Escape, and leaves an open listbox its own', async () => {
      const user = userEvent.setup();
      const onClose = vi.fn<() => void>();
      showPanel(actorElement, { onClose });
      await user.click(readerThreat());

      await user.click(screen.getByRole('combobox', { name: 'Severity' }));
      await user.keyboard('{Escape}');
      expect(onClose).not.toHaveBeenCalled();

      await user.click(screen.getByRole('textbox', { name: 'Title' }));
      await user.keyboard('{Escape}');

      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['trust boundary', boundaryElement],
      ['note', noteElement],
    ])(
      'stands the line saying what is not kept in place of the Add threat word on a %s of a Threat Dragon file',
      (_, selection) => {
        showInThreatDragon(selection);

        expect(screen.queryByRole('button', { name: 'Add threat' })).toBeNull();
        expect(threatsPage().getByTestId('not-kept').textContent).toContain(
          activeTranslator().t('enums.feature-threats-on-boundaries-and-notes'),
        );
      },
    );

    it('takes the focus asked for on the row itself where a Threat Dragon file leaves the word off it', () => {
      showInThreatDragon(boundaryElement, { focusing: true });

      expect(
        within(screen.getByRole('group', { name: /^Add to / })).getByTestId(
          'not-kept',
        ),
      ).toBeDefined();
      expect(document.activeElement).toBe(
        screen.getByRole('group', { name: /^Add to / }),
      );
    });

    it('offers the Add threat word on a node of a Threat Dragon file, and on a trust boundary of any other', () => {
      showInThreatDragon(actorElement);
      expect(addThreatWord()).toBeDefined();
      expect(threatsPage().queryByTestId('not-kept')).toBeNull();

      cleanup();
      modelStore.setState(initialState(canvasModel), true);
      showPanel(boundaryElement, {
        subject: {
          kind: 'element',
          element: heldElement(canvasModel, boundaryElement),
        },
      });
      expect(addThreatWord()).toBeDefined();
      expect(threatsPage().queryByTestId('not-kept')).toBeNull();
    });

    it('folds into a bar naming the element, its threats and how many are open, and unfolds from it', async () => {
      const user = userEvent.setup();
      withReviewedThreats();
      showPanel(actorElement);
      const bar = button('Reader 4 threats, 2 open Expand pane');
      expect(bar.getAttribute('aria-expanded')).toBe('false');

      await user.click(bar);

      expect(button('Collapse pane').getAttribute('aria-expanded')).toBe(
        'true',
      );
      expect(screen.queryByRole('button', { name: /Expand pane/u })).toBeNull();

      await user.click(button('Collapse pane'));

      expect(button('Reader 4 threats, 2 open Expand pane')).toBeDefined();
    });

    it('leaves the open count off its bar while no threat is open, and follows the threats as they change', () => {
      showPanel(actorElement);
      expect(button('Reader 1 threat, 1 open Expand pane')).toBeDefined();

      act(() => {
        dispatch(
          Action.ReplaceThreat({
            threat: { ...sampleThreat, status: 'mitigated' },
          }),
        );
      });
      expect(button('Reader 1 threat Expand pane')).toBeDefined();

      act(() => {
        dispatch(Action.RemoveThreat({ threatId: firstThreat }));
      });
      expect(button('Reader 0 threats Expand pane')).toBeDefined();
    });

    it.each([
      ['threat', 'Find or write a threat'],
      ['mitigation', 'Find or write a mitigation'],
      ['link', 'Label'],
      ['tag', 'New tag'],
    ])(
      'leaves Escape to the field that adds a %s, which it puts away',
      async (what, name) => {
        const user = userEvent.setup();
        const onClose = vi.fn<() => void>();
        showPanel(actorElement, { onClose });
        await user.click(readerThreat());
        await user.click(button(`Add ${what}`));
        const field = document.activeElement;
        expect(
          field instanceof HTMLInputElement && field.labels?.[0]?.textContent,
        ).toBe(name);

        await user.keyboard('{Escape}');

        expect(field?.isConnected).toBe(false);
        expect(document.activeElement).toBe(button(`Add ${what}`));
        expect(onClose).not.toHaveBeenCalled();
      },
    );
  },
  editorTimeout,
);
