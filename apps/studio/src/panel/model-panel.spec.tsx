import type { Model, Threat, ThreatId } from '@saerskriven/model';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  currentAnnouncement,
  recordQuoteLength,
  resetAnnouncements,
} from '../canvas/announcements.js';
import { Action } from '../store/actions.js';
import { FileLifecycle, initialState } from '../store/state.js';
import {
  firstAssumption,
  firstThreat,
  foreignSource,
  present,
  processElement,
  recordedModel,
  secondThreat,
  storeElement,
  undoable,
} from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import { runRegistered } from '../commands/commands.fixtures.js';
import { activeTranslator } from '../messages/locale.js';
import { ModelPanel } from './model-panel.js';
import { openInModelPanel, toggleModelPanel } from './panel-focus.js';
import {
  attachments,
  chooseFrom,
  chooseThreatAction,
  editorTimeout,
  foundRecords,
  listedThreats,
  refusedDraft,
  refusedProse,
  toggleAttachment,
  typeRefusedProse,
  writeRecord,
} from './panel.fixtures.js';
import type { RefusedField } from './refusals.js';
import type { HeldDrafts } from './threat-list.js';
import { freshThreat } from './threats.js';
import {
  button,
  describedNumbers,
  noop,
  numbersIn,
  textbox,
} from '../ui/ui.fixtures.js';
import { softHyphen, threatId } from '@saerskriven/model/fixtures';

const showPanel = ({
  held,
  onHeld = noop,
  onClose = noop,
  drafts = new Map(),
  threatId: chosenThreat,
}: {
  readonly held?: RefusedField;
  readonly onHeld?: (draft: RefusedField | undefined) => void;
  readonly onClose?: () => void;
  readonly drafts?: HeldDrafts;
  readonly threatId?: ThreatId;
} = {}): void => {
  modelStore.setState({ modelPanel: true });
  if (chosenThreat !== undefined) {
    openInModelPanel({ threatId: chosenThreat, opened: noop });
  }
  render(
    <ModelPanel
      drafts={drafts}
      held={held}
      onClose={onClose}
      onHeld={onHeld}
      onToggleWidth={noop}
      wide={false}
    />,
  );
};

const undo = (): void => {
  act(() => {
    dispatch(Action.Undo());
  });
};

const applyToModel = (): void => {
  act(() => {
    dispatch(Action.LinkAssumptionToModel({ assumptionId: firstAssumption }));
  });
};

const registerLine = (): HTMLElement =>
  screen.getByRole('button', { name: /^Threat register \d/u });

const addThreat = (): HTMLElement => button('Add threat');

const finder = (): HTMLElement => textbox('Find or write a threat');

const absentFinder = (): HTMLElement | null =>
  screen.queryByRole('textbox', { name: 'Find or write a threat' });

const modelThreatsHeading = (): HTMLElement | null =>
  screen.queryByRole('heading', { name: 'Threats on the whole model' });

const showRefusedDraftOnFirstThreat = async (
  user: ReturnType<typeof userEvent.setup>,
  drafts: HeldDrafts = new Map(),
): Promise<void> => {
  showPanel({ drafts, threatId: firstThreat });
  await typeRefusedProse(user);
  await user.click(addThreat());
  expect(refusedDraft().getAttribute('aria-invalid')).toBe('true');
};

const foldedAssumption = (): HTMLElement =>
  screen.getByRole('button', {
    name: `Assumption 1, ${recordedModel.assumptions[0].prose}`,
    expanded: false,
  });

const openAssumption = async (
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> => {
  await user.click(foldedAssumption());
};

const summary = (title: RegExp): HTMLElement =>
  screen.getByRole('button', { name: title });

const listed = (): readonly (string | undefined)[] =>
  listedThreats(screen.getByRole('region', { name: 'Model' }));

const modelAssumptionGroups = (): readonly HTMLElement[] =>
  screen.queryAllByRole('group', {
    name: (name) =>
      name.startsWith(activeTranslator().t('terms.model-assumptions')),
  });

const scopedFallbackModel: Model = {
  ...recordedModel,
  threats: recordedModel.threats.map((threat) =>
    threat.id === secondThreat ? { ...threat, appliesToModel: true } : threat,
  ),
};

const wholeModel = 'The whole model';

const looseThreat = threatId('threat-loose');

const mitigatedThreat = threatId('threat-mitigated');

const withLooseThreat = (): void => {
  const base = recordedModel.threats[0];
  const added: readonly Threat[] = [
    {
      ...base,
      id: looseThreat,
      number: 3,
      title: 'A substituted dependency reaches the build',
      severity: 'high',
      elements: [],
    },
    {
      ...base,
      id: mitigatedThreat,
      number: 4,
      title: 'A model file is read past its bounds',
      severity: 'critical',
      status: 'mitigated',
      elements: [storeElement],
    },
  ];
  const model: Model = {
    ...recordedModel,
    threats: [...recordedModel.threats, ...added],
    lastIssuedThreatNumber: 4,
  };
  modelStore.setState(initialState(model), true);
};

const peopled = (owner: string, contributors: string[]): void => {
  modelStore.setState(
    initialState({
      ...recordedModel,
      metadata: { ...recordedModel.metadata, owner, contributors },
    }),
    true,
  );
  showPanel();
};

const owner = () => screen.queryByRole('textbox', { name: 'Model owner' });

const contributors = () =>
  screen.queryByRole('textbox', { name: 'Model contributors' });

describe(
  'the model panel',
  () => {
    beforeEach(() => {
      modelStore.setState(initialState(recordedModel), true);
      resetAnnouncements();
    });

    it('is a region named Model, one page without tabs, headed by the model title and its description as fields', () => {
      showPanel();

      expect(screen.getByRole('region', { name: 'Model' })).toBe(
        screen.getByRole('region'),
      );
      expect(textbox('Model title')).toHaveProperty(
        'value',
        recordedModel.metadata.title,
      );
      expect(textbox('Model description')).toHaveProperty(
        'value',
        recordedModel.metadata.description,
      );
      expect(
        screen.getByRole('heading', { name: recordedModel.metadata.title }),
      ).toBeDefined();
      expect(screen.queryByRole('tab')).toBeNull();
      expect(modelThreatsHeading()).toBeNull();
    });

    it('says which of two rows of words adds to the open threat and which to the model', () => {
      withLooseThreat();
      showPanel({ threatId: looseThreat });

      expect(
        ['Add to threat 3', `Add to ${recordedModel.metadata.title}`].map(
          (name) =>
            within(screen.getByRole('group', { name })).getAllByRole('button', {
              name: 'Add assumption',
            }).length,
        ),
      ).toEqual([1, 1]);
    });

    it('takes focus on the register line where its key or the menu opened it, and none where a threat did', () => {
      act(toggleModelPanel);
      showPanel();

      expect(document.activeElement).toBe(registerLine());
      cleanup();
      showPanel({ threatId: firstThreat });

      expect(document.activeElement).toBe(document.body);
    });

    it('counts every threat of the model on the register line, then by status with the live ones first, and leaves out a status no threat has', () => {
      withLooseThreat();
      showPanel();

      expect(registerLine().textContent).toContain('Open 3, Mitigated 1');
      expect(numbersIn(registerLine().textContent)).toEqual([4, 3, 1]);

      act(() => {
        dispatch(Action.RemoveThreat({ threatId: mitigatedThreat }));
      });

      expect(registerLine().textContent).toContain('Open 3');
      expect(numbersIn(registerLine().textContent)).toEqual([3, 3]);
    });

    it.each([
      ['no title', ''],
      ['a title of only spaces', '   '],
    ])('names itself Untitled while the model has %s', (_, title) => {
      const untitled = activeTranslator().t('defaults.untitled-model');
      modelStore.setState(
        initialState({
          ...recordedModel,
          metadata: { ...recordedModel.metadata, title },
        }),
        true,
      );
      showPanel({ threatId: firstThreat });

      expect(textbox('Model title').getAttribute('placeholder')).toBe(untitled);
      expect(button(`Actions for ${untitled}`)).toBeDefined();
    });

    it('shows only model-wide threats without a Register choice', () => {
      withLooseThreat();
      act(() => {
        dispatch(Action.LinkThreatToModel({ threatId: looseThreat }));
      });
      showPanel();

      expect(listed()).toEqual([looseThreat]);
      expect(modelThreatsHeading()).not.toBeNull();
    });

    it('shows a threat chosen in the register alone, not under the heading of the threats on the whole model', () => {
      withLooseThreat();
      act(() => {
        dispatch(Action.LinkThreatToModel({ threatId: looseThreat }));
      });
      showPanel({ threatId: firstThreat });

      expect(listed()).toEqual([firstThreat]);
      expect(modelThreatsHeading()).toBeNull();
    });

    it('names the elements each threat is on, and says where one is on none', () => {
      const { t } = activeTranslator();
      withLooseThreat();
      showPanel({ threatId: looseThreat });

      expect(
        summary(/A substituted dependency/u).textContent?.includes(
          t('panel.on-no-element'),
        ),
      ).toBe(true);
      act(() => {
        openInModelPanel({ threatId: firstThreat, opened: noop });
      });
      expect(
        summary(/A reader edits/u).textContent?.includes(
          t('panel.on-elements', { list: ['Reader'] }),
        ),
      ).toBe(true);
    });

    it('writes a threat that applies to the model and names no element, opened on its description, as one undo step', async () => {
      const user = userEvent.setup();
      const before = present();
      showPanel();

      await user.click(addThreat());
      expect(document.activeElement).toBe(finder());
      expect(addThreat().getAttribute('aria-expanded')).toBe('true');
      expect(present()).toBe(before);
      await user.keyboard('A build is replayed{Enter}');

      const added = present().threats.at(-1);
      expect(added).toMatchObject({
        number: before.lastIssuedThreatNumber + 1,
        title: 'A build is replayed',
        elements: [],
        appliesToModel: true,
      });
      expect(listed()).toEqual([added?.id]);
      expect(document.activeElement).toBe(textbox('Description'));
      expect(addThreat().getAttribute('aria-expanded')).toBe('false');
      expect(undoable()).toBe(1);
      undo();
      expect(present()).toBe(before);
    });

    it('finds a threat not yet on the model, which it then applies to as well as to its elements, as one undo step with focus on it', async () => {
      withLooseThreat();
      act(() => {
        dispatch(Action.LinkThreatToModel({ threatId: looseThreat }));
      });
      const user = userEvent.setup();
      const before = present();
      const steps = undoable();
      showPanel();

      await user.click(addThreat());
      expect(within(foundRecords()).getAllByRole('button')).toHaveLength(3);
      await user.keyboard('reader edits');
      const found = within(foundRecords()).getAllByRole('button');
      expect(found).toHaveLength(1);
      await user.click(found[0]);

      expect(present().threats).toEqual(
        before.threats.map((threat) =>
          threat.id === firstThreat
            ? { ...threat, appliesToModel: true }
            : threat,
        ),
      );
      expect(listed()).toEqual([looseThreat, firstThreat]);
      expect(absentFinder()).toBeNull();
      expect(document.activeElement).toBe(summary(/A reader edits/u));
      expect(undoable()).toBe(steps + 1);
      undo();
      expect(present()).toBe(before);
    });

    it('puts the field away on Escape with nothing added, the panel left open and focus on the word that opened it', async () => {
      const user = userEvent.setup();
      const onClose = vi.fn<() => void>();
      showPanel({ onClose });
      await user.click(addThreat());

      await user.keyboard('A build is replayed{Escape}');

      expect(absentFinder()).toBeNull();
      expect(document.activeElement).toBe(addThreat());
      expect(present()).toBe(recordedModel);
      expect(onClose).not.toHaveBeenCalled();
    });

    it('leaves the words off and names what they would add beside Convert while a Threat Dragon file is open', () => {
      const { t } = activeTranslator();
      modelStore.setState({
        file: FileLifecycle.Opened({
          name: 'model.json',
          source: foreignSource,
        }),
      });
      showPanel();

      expect(screen.queryByRole('button', { name: 'Add threat' })).toBeNull();
      expect(
        screen.queryByRole('button', { name: 'Add assumption' }),
      ).toBeNull();
      const line = screen.getByTestId('not-kept');
      expect(line.textContent).toContain(t('enums.feature-model-wide-threats'));
      expect(line.textContent).toContain(t('enums.feature-assumptions'));
      expect(
        within(line).getByRole('button', { name: t('commands.label-convert') }),
      ).toBeDefined();
      expect(numbersIn(registerLine().textContent)).toEqual([2, 2]);
    });

    it('applies a threat to the whole model from its attached elements, keeps it when its last element is detached and says why, and removes it when the model link goes too', async () => {
      modelStore.setState(initialState(scopedFallbackModel), true);
      const { t } = activeTranslator();
      showPanel({ threatId: firstThreat });

      await toggleAttachment(wholeModel);

      expect(present().threats[0]).toMatchObject({
        elements: recordedModel.threats[0].elements,
        appliesToModel: true,
      });
      expect(undoable()).toBe(1);

      await toggleAttachment('Reader');

      expect(present().threats[0]).toMatchObject({
        id: firstThreat,
        elements: [],
        appliesToModel: true,
      });
      expect(listed()).toEqual([firstThreat]);
      expect(currentAnnouncement().message).toContain(
        t('canvas.threat-stays-on-model'),
      );
      expect(attachments().textContent).toContain(wholeModel);
      const kept = present();

      await toggleAttachment(wholeModel);

      expect(present().threats.map(({ id }) => id)).toEqual([secondThreat]);
      expect(present().mitigations).toEqual([]);
      expect(listed()).toEqual([secondThreat]);
      expect(currentAnnouncement().message).toBe(
        t('canvas.threat-detach-removed', { number: 1 }),
      );
      expect(document.activeElement).toBe(summary(/A reader sees/u));
      expect(undoable()).toBe(3);
      undo();
      expect(present()).toBe(kept);
    });

    it('ends the key press that takes the threat off the model with the removal, leaving the next threat closed under focus and the notice standing', async () => {
      modelStore.setState(initialState(scopedFallbackModel), true);
      const user = userEvent.setup();
      const { t } = activeTranslator();
      act(() => {
        dispatch(Action.LinkThreatToModel({ threatId: firstThreat }));
        dispatch(
          Action.DetachThreat({
            threatId: firstThreat,
            elementId: recordedModel.threats[0].elements[0],
          }),
        );
      });
      showPanel({ threatId: firstThreat });
      resetAnnouncements();

      attachments().focus();
      await user.keyboard('{Enter}');
      await user.keyboard('model{ArrowDown}{Enter}');

      const next = summary(/A reader sees/u);
      expect(listed()).toEqual([secondThreat]);
      expect(document.activeElement).toBe(next);
      expect(next.getAttribute('aria-expanded')).toBe('false');
      expect(currentAnnouncement().message).toBe(
        t('canvas.threat-detach-removed', { number: 1 }),
      );
    });

    it('keeps a threat on its elements when its model link goes, and says nothing', async () => {
      act(() => {
        dispatch(Action.LinkThreatToModel({ threatId: firstThreat }));
      });
      showPanel({ threatId: firstThreat });

      await toggleAttachment(wholeModel);

      expect(present().threats[0]).toEqual(recordedModel.threats[0]);
      expect(listed()).toEqual([firstThreat]);
      expect(currentAnnouncement().message).toBe('');
    });

    it('counts none on the register line where the model holds no threat, and names no status', () => {
      modelStore.setState(
        initialState({ ...recordedModel, threats: [] }),
        true,
      );
      showPanel();

      expect(registerLine().textContent?.trim()).toBe('Threat register 0');
      expect(listed()).toEqual([]);
      expect(modelThreatsHeading()).toBeNull();
    });

    it('opens a threat on no element in place and commits an edit to it as one undo step', async () => {
      withLooseThreat();
      const before = present();
      showPanel({ threatId: looseThreat });

      expect(attachments().textContent).toContain('No element');
      await chooseFrom('Severity', 'Critical');

      expect(
        present().threats.find(({ id }) => id === looseThreat)?.severity,
      ).toBe('critical');
      expect(undoable()).toBe(1);
      undo();
      expect(present()).toBe(before);
    });

    it('attaches an element to a threat on no element, which stays in its place in the list', async () => {
      withLooseThreat();
      showPanel({ threatId: looseThreat });
      const shown = listed();

      await toggleAttachment('Studio');

      expect(
        present().threats.find(({ id }) => id === looseThreat)?.elements,
      ).toEqual([processElement]);
      expect(listed()).toEqual(shown);
      expect(numbersIn(currentAnnouncement().message)).toEqual([3]);
    });

    it('keeps a threat on its other element, with its list open for the next change', async () => {
      act(() => {
        dispatch(
          Action.AttachThreat({
            threatId: firstThreat,
            elementId: processElement,
          }),
        );
      });
      showPanel({ threatId: firstThreat });
      const shown = listed();

      await toggleAttachment('Reader');

      expect(present().threats[0].elements).toEqual([processElement]);
      expect(listed()).toEqual(shown);
      expect(document.activeElement?.closest('[role="dialog"]')).not.toBeNull();
    });

    it('removes a threat when the detach takes its last element, says so, and moves focus to the next threat', async () => {
      modelStore.setState(initialState(scopedFallbackModel), true);
      const before = present();
      showPanel({ threatId: firstThreat });

      await toggleAttachment('Reader');

      expect(present().threats.map(({ id }) => id)).toEqual([secondThreat]);
      expect(listed()).toEqual([secondThreat]);
      expect(numbersIn(currentAnnouncement().message)).toEqual([1]);
      expect(document.activeElement).toBe(summary(/A reader sees/u));
      expect(undoable()).toBe(1);
      undo();
      expect(present()).toBe(before);
    });

    it('hands focus to the word that adds a threat when the last one leaves the list', async () => {
      modelStore.setState(
        initialState({
          ...recordedModel,
          threats: [recordedModel.threats[0]],
          mitigations: [],
          assumptions: [],
        }),
        true,
      );
      showPanel({ threatId: firstThreat });

      await chooseThreatAction('Delete threat 1');

      expect(present().threats).toEqual([]);
      expect(document.activeElement).toBe(addThreat());
    });

    it('hands focus to the word that adds a threat when an undo takes away the threat holding it, and back to its title on redo', async () => {
      const user = userEvent.setup();
      act(() => {
        dispatch(
          Action.AddThreat({
            threat: freshThreat(3, storeElement, activeTranslator().t),
          }),
        );
      });
      showPanel({ threatId: present().threats.at(-1)?.id });
      await user.click(textbox('Title'));

      runRegistered('undo');

      expect(present().threats).toHaveLength(2);
      expect(document.activeElement).toBe(addThreat());

      runRegistered('redo');

      expect(present().threats).toHaveLength(3);
      expect(document.activeElement).toBe(textbox('Title'));
    });

    it('hands a refused draft in a threat to the drafts it was given under no element, and opens on it again', async () => {
      const user = userEvent.setup();
      const drafts: HeldDrafts = new Map();
      showPanel({ drafts, threatId: firstThreat });

      await typeRefusedProse(user);
      await user.click(summary(/A reader edits/u));

      expect(drafts.get(undefined)).toMatchObject({
        threatId: firstThreat,
        field: 'Description',
        text: refusedProse,
      });
      cleanup();
      showPanel({ drafts, threatId: firstThreat });

      expect(textbox('Description').getAttribute('aria-invalid')).toBe('true');
    });

    it('keeps a refused draft on screen where undo restores another threat', async () => {
      const user = userEvent.setup();
      act(() => {
        dispatch(Action.RemoveThreat({ threatId: secondThreat }));
        dispatch(Action.Undo());
      });
      showPanel({ threatId: firstThreat });
      await typeRefusedProse(user);
      act(() => {
        addThreat().focus();
      });
      expect(refusedDraft().getAttribute('aria-invalid')).toBe('true');
      act(() => {
        openInModelPanel({ threatId: secondThreat, opened: noop });
      });
      runRegistered('redo');
      expect(present().threats).toHaveLength(1);
      expect(document.activeElement).toBe(addThreat());

      runRegistered('undo');

      expect(present().threats).toHaveLength(2);
      expect(
        screen.queryByRole('button', { name: /A reader sees/u }),
      ).toBeNull();
      expect(refusedDraft().getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(addThreat());
    });

    it.each([
      [
        'writing one',
        async (user: ReturnType<typeof userEvent.setup>) => {
          await user.keyboard('A build is replayed{Enter}');
        },
      ],
      [
        'finding one',
        async (user: ReturnType<typeof userEvent.setup>) => {
          await user.keyboard('reader sees');
          await user.click(within(foundRecords()).getByRole('button'));
        },
      ],
    ])(
      'adds nothing on %s while another threat holds a refused draft, and moves focus back to the field holding it',
      async (_, add) => {
        const user = userEvent.setup();
        const drafts: HeldDrafts = new Map();
        await showRefusedDraftOnFirstThreat(user, drafts);
        const before = present();
        expect(document.activeElement).toBe(finder());

        await add(user);

        expect(present()).toBe(before);
        expect(listed()).toEqual([firstThreat]);
        expect(refusedDraft().getAttribute('aria-invalid')).toBe('true');
        expect(document.activeElement).toBe(refusedDraft());
        expect(drafts.get(undefined)).toMatchObject({
          threatId: firstThreat,
          text: refusedProse,
        });
      },
    );

    it('puts the threat holding the refused draft itself on the model, with the draft kept', async () => {
      const user = userEvent.setup();
      await showRefusedDraftOnFirstThreat(user);

      await user.keyboard('reader edits');
      await user.click(within(foundRecords()).getByRole('button'));

      expect(present().threats[0]).toMatchObject({
        id: firstThreat,
        appliesToModel: true,
      });
      expect(refusedDraft().getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(summary(/A reader edits/u));
    });

    it('leads Tab from the title and the pane controls through the description and the register line to the words that add', async () => {
      const user = userEvent.setup();
      showPanel();

      await user.click(textbox('Model title'));
      for (const next of [
        button(`Actions for ${recordedModel.metadata.title}`),
        button('Close model panel'),
        textbox('Model description'),
        textbox('Model owner'),
        registerLine(),
        addThreat(),
        button('Add assumption'),
        button('Add contributors'),
      ]) {
        await user.tab();
        expect(document.activeElement).toBe(next);
      }
    });

    it('groups the assumptions on the model under their own name, and draws no group while there is none', () => {
      showPanel();
      expect(modelAssumptionGroups()).toEqual([]);

      applyToModel();

      expect(modelAssumptionGroups()).toHaveLength(1);
      expect(modelAssumptionGroups()[0].contains(foldedAssumption())).toBe(
        true,
      );
    });

    it('commits the title and the description as one metadata edit each, and one undo restores each', async () => {
      const user = userEvent.setup();
      showPanel();
      const { title, description } = recordedModel.metadata;

      await user.clear(textbox('Model title'));
      await user.keyboard('Shared models{Enter}');
      expect(present().metadata.title).toBe('Shared models');
      await user.click(textbox('Model description'));
      await user.keyboard('Who may read what.');
      await user.tab();

      expect(present().metadata).toMatchObject({
        title: 'Shared models',
        description: `${description}Who may read what.`,
      });
      expect(button('Actions for Shared models')).toBeDefined();
      expect(undoable()).toBe(2);
      undo();
      expect(present().metadata.description).toBe(description);
      undo();
      expect(present().metadata.title).toBe(title);
      expect(textbox('Model title')).toHaveProperty('value', title);
    });

    describe('its owner and contributors', () => {
      it('shows neither while the model names none, only the words that add them', () => {
        peopled('', []);

        expect(owner()).toBeNull();
        expect(contributors()).toBeNull();
        expect(button('Add owner')).toBeDefined();
        expect(button('Add contributors')).toBeDefined();
      });

      it('adds an owner as one undo step, and takes the row away again once it is emptied', async () => {
        const user = userEvent.setup();
        peopled('', []);

        await user.click(button('Add owner'));
        expect(document.activeElement).toBe(owner());
        await user.keyboard('Robin{Enter}');
        expect(present().metadata.owner).toBe('Robin');
        expect(undoable()).toBe(1);
        expect(button('Add owner').getAttribute('aria-expanded')).toBe('true');

        await user.clear(textbox('Model owner'));
        await user.keyboard('{Enter}');
        expect(present().metadata.owner).toBe('');
        expect(owner()).toBeNull();
        expect(document.activeElement).toBe(button('Add owner'));
      });

      it('leaves a threat being written where it is when an unchanged field is left', async () => {
        const user = userEvent.setup();
        peopled('Robin', ['Sam']);

        await user.click(button('Add threat'));
        await user.keyboard('Half a tit');
        await user.click(textbox('Model owner'));
        await user.click(textbox('Model contributors'));
        await user.tab();

        expect(screen.getByDisplayValue('Half a tit')).toBeDefined();
        expect(undoable()).toBe(0);
      });

      it('takes the word of a filled field off the row once another is pressed', async () => {
        const user = userEvent.setup();
        peopled('', []);

        await user.click(button('Add owner'));
        await user.keyboard('Robin');
        await user.click(button('Add contributors'));

        expect(present().metadata.owner).toBe('Robin');
        expect(document.activeElement).toBe(contributors());
        expect(owner()).not.toBeNull();
        expect(screen.queryByRole('button', { name: 'Add owner' })).toBeNull();
      });

      it.each(['Escape', 'the word'])(
        'puts text the model refused away on %s',
        async (by) => {
          const user = userEvent.setup();
          peopled('', []);

          await user.click(button('Add owner'));
          await user.keyboard(`Ro${softHyphen}bin{Enter}`);
          expect(textbox('Model owner').getAttribute('aria-invalid')).toBe(
            'true',
          );
          if (by === 'Escape') {
            await user.keyboard('{Escape}');
          } else {
            await user.click(button('Add owner'));
          }

          expect(owner()).toBeNull();
          expect(present().metadata.owner).toBe('');
        },
      );

      it('keeps text the model refused while another word is pressed', async () => {
        const user = userEvent.setup();
        peopled('', []);

        await user.click(button('Add contributors'));
        await user.keyboard(`Ro${softHyphen}bin{Enter}Sam`);
        await user.click(button('Add owner'));

        expect(contributors()).toHaveProperty(
          'value',
          `Ro${softHyphen}bin\nSam`,
        );
        expect(document.activeElement).toBe(owner());
      });

      it.each([
        ['the owner', 'Add owner', 'Model owner'],
        ['the title', undefined, 'Model title'],
      ])(
        'keeps refused contributors beside %s refused too',
        async (_, word, field) => {
          const user = userEvent.setup();
          peopled('', []);

          await user.click(button('Add contributors'));
          await user.keyboard(`Ro${softHyphen}bin`);
          if (word !== undefined) {
            await user.click(button(word));
          }
          await user.type(textbox(field), `No${softHyphen}or{Enter}`);

          expect(textbox(field).getAttribute('aria-invalid')).toBe('true');
          expect(contributors()).toHaveProperty('value', `Ro${softHyphen}bin`);
        },
      );

      it('moves focus into a filled field once its word is pressed and goes', async () => {
        const user = userEvent.setup();
        peopled('', []);

        await user.click(button('Add owner'));
        await user.keyboard('Robin{Enter}');
        await user.click(button('Add owner'));

        expect(screen.queryByRole('button', { name: 'Add owner' })).toBeNull();
        expect(document.activeElement).toBe(owner());
      });

      it('closes an empty field on its word, pressed again', async () => {
        const user = userEvent.setup();
        peopled('', []);

        await user.click(button('Add owner'));
        await user.click(button('Add owner'));

        expect(owner()).toBeNull();
      });

      it('reads one contributor from each line that holds one', async () => {
        const user = userEvent.setup();
        peopled('', ['Robin']);

        await user.click(textbox('Model contributors'));
        await user.keyboard('{Enter} Sam {Enter}{Enter}Noor');
        await user.tab();

        expect(present().metadata.contributors).toEqual([
          'Robin',
          'Sam',
          'Noor',
        ]);
        expect(undoable()).toBe(1);
      });

      it('offers the word for contributors whose one name is empty, and writes over it', async () => {
        const user = userEvent.setup();
        peopled('', ['']);

        await user.click(button('Add contributors'));
        await user.keyboard('Robin');
        await user.tab();

        expect(present().metadata.contributors).toEqual(['Robin']);
      });

      it('puts an empty field away on Escape', async () => {
        const user = userEvent.setup();
        peopled('', []);

        await user.click(button('Add contributors'));
        await user.keyboard('No one{Escape}');

        expect(contributors()).toBeNull();
        expect(present().metadata.contributors).toEqual([]);
        expect(document.activeElement).toBe(button('Add contributors'));
      });

      it('keeps text the model refuses in its field', async () => {
        const user = userEvent.setup();
        const onHeld = vi.fn<(draft: RefusedField | undefined) => void>();
        modelStore.setState(initialState(recordedModel), true);
        showPanel({ onHeld });

        await user.clear(textbox('Model owner'));
        await user.keyboard(`Ro${softHyphen}bin{Enter}`);

        expect(textbox('Model owner').getAttribute('aria-invalid')).toBe(
          'true',
        );
        expect(present().metadata.owner).toBe(recordedModel.metadata.owner);
        expect(onHeld).toHaveBeenLastCalledWith(
          expect.objectContaining({ field: 'Owner' }),
        );
      });
    });

    it('dispatches nothing for a field left as it was', async () => {
      const user = userEvent.setup();
      showPanel();

      await user.click(textbox('Model title'));
      await user.tab();
      await user.click(textbox('Model description'));
      await user.tab();

      expect(present()).toBe(recordedModel);
    });

    it('opens a field on Add assumption with the model unchanged, and writing in it adds one unconfirmed assumption on the model alone, which one undo removes', async () => {
      const user = userEvent.setup();
      showPanel();

      await user.click(button('Add assumption'));
      expect(document.activeElement).toBe(
        textbox('Find or write an assumption'),
      );
      expect(present()).toBe(recordedModel);

      await user.keyboard('The model is kept by hand.{Enter}');

      expect(present().assumptions).toHaveLength(2);
      expect(present().assumptions.at(-1)).toMatchObject({
        prose: 'The model is kept by hand.',
        status: 'unconfirmed',
        threats: [],
        elements: [],
        appliesToModel: true,
      });
      expect(textbox('Assumption 1')).toHaveProperty(
        'value',
        'The model is kept by hand.',
      );
      expect(undoable()).toBe(1);
      undo();
      expect(present()).toBe(recordedModel);
    });

    it('holds one field open at a time, the last word pressed taking it', async () => {
      const user = userEvent.setup();
      showPanel();

      await user.click(addThreat());
      await user.click(button('Add assumption'));

      expect(absentFinder()).toBeNull();
      expect(document.activeElement).toBe(
        textbox('Find or write an assumption'),
      );
    });

    it('finds only assumptions that do not apply to the model, and applying one keeps its threat links and folds it', async () => {
      const user = userEvent.setup();
      showPanel();
      await writeRecord('assumption', 'The model is kept by hand.');

      await user.click(button('Add assumption'));
      const found = within(foundRecords()).getAllByRole('button');
      expect(found).toHaveLength(1);
      await user.click(found[0]);

      expect(present().assumptions[0]).toMatchObject({
        id: firstAssumption,
        threats: [firstThreat],
        appliesToModel: true,
      });
      const folded = screen.getByRole('button', {
        name: `Assumption 2, ${recordedModel.assumptions[0].prose}`,
        expanded: false,
      });
      expect(document.activeElement).toBe(folded);
      expect(describedNumbers(folded)).toEqual([1]);
      expect(screen.queryByRole('textbox', { name: 'Assumption 2' })).toBe(
        null,
      );

      await user.click(button('Add assumption'));

      expect(
        screen.queryByRole('list', { name: 'Already in this model' }),
      ).toBeNull();
    });

    it('keeps an assumption on its threat when its model link is removed', async () => {
      const user = userEvent.setup();
      applyToModel();
      showPanel();
      await openAssumption(user);

      await user.click(button('Unlink assumption 1'));

      expect(present().assumptions).toMatchObject([
        { id: firstAssumption, threats: [firstThreat], appliesToModel: false },
      ]);
      expect(document.activeElement).toBe(button('Add assumption'));
    });

    it('removes an assumption on no threat with its model link, names it, and one undo restores it', async () => {
      const user = userEvent.setup();
      applyToModel();
      act(() => {
        dispatch(
          Action.UnlinkAssumption({
            assumptionId: firstAssumption,
            threatId: firstThreat,
          }),
        );
      });
      const before = present();
      showPanel();
      await openAssumption(user);

      await user.click(button('Unlink assumption 1'));

      expect(present().assumptions).toEqual([]);
      expect(currentAnnouncement().message).toContain(
        recordedModel.assumptions[0].prose.slice(0, recordQuoteLength / 2),
      );
      undo();
      expect(present()).toBe(before);
    });

    it('edits the text and the status of an assumption that applies to the model in place as one undo step each, and it still applies to the model', async () => {
      const user = userEvent.setup();
      applyToModel();
      const before = present();
      showPanel();
      await openAssumption(user);

      await user.click(textbox('Assumption 1'));
      await user.keyboard('{End} Readers are too.');
      await user.tab();

      expect(present().assumptions).toEqual([
        {
          ...before.assumptions[0],
          prose: 'Every editor is signed in. Readers are too.',
        },
      ]);
      expect(undoable()).toBe(2);
      const edited = present();

      await chooseFrom('Assumption 1 status', 'Invalidated');

      expect(present().assumptions).toEqual([
        { ...edited.assumptions[0], status: 'invalidated' },
      ]);
      expect(present().threats).toBe(before.threats);
      expect(undoable()).toBe(3);
      undo();
      expect(present()).toBe(edited);
      undo();
      expect(present()).toBe(before);
    });

    it('holds a refused description in the draft it keeps, and puts it back when the panel opens again', async () => {
      const user = userEvent.setup();
      const onHeld = vi.fn<(draft: RefusedField | undefined) => void>();
      showPanel({ onHeld });

      await user.click(textbox('Model description'));
      await user.keyboard(refusedProse);
      await user.tab();

      const held = onHeld.mock.lastCall?.[0];
      expect(held).toMatchObject({
        field: 'Description',
        text: `${recordedModel.metadata.description}${refusedProse}`,
      });
      expect(present()).toBe(recordedModel);
      cleanup();
      showPanel({ held });

      expect(textbox('Model description').getAttribute('aria-invalid')).toBe(
        'true',
      );
    });

    it('closes on Escape and on its close control', async () => {
      const user = userEvent.setup();
      const onClose = vi.fn<() => void>();
      showPanel({ onClose });

      act(() => {
        registerLine().focus();
      });
      await user.keyboard('{Escape}');
      await user.click(button('Close model panel'));

      expect(onClose).toHaveBeenCalledTimes(2);
    });
  },
  editorTimeout,
);
