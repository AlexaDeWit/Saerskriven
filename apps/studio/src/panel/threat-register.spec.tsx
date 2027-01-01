import type { Model, Threat } from '@saerskriven/model';
import {
  assumptionId,
  mitigationId,
  softHyphen,
  threatId,
} from '@saerskriven/model/fixtures';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  currentAnnouncement,
  resetAnnouncements,
} from '../canvas/announcements.js';
import { runRegistered } from '../commands/commands.fixtures.js';
import { severityMessages, statusMessages } from '../messages/enum-labels.js';
import { activeTranslator } from '../messages/locale.js';
import { Action } from '../store/actions.js';
import { activeDiagramId } from '../store/selectors.js';
import { initialState } from '../store/state.js';
import {
  firstThreat,
  otherElement,
  secondDiagram,
  storeElement,
  twoDiagramModel,
} from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import { numbersIn } from '../ui/ui.fixtures.js';
import { markedWithin } from './marked.js';
import {
  chooseThreatAction,
  editorTimeout,
  listedThreats,
  toggleAttachment,
} from './panel.fixtures.js';
import { ThreatOverlay } from './threat-overlay.js';
import panelStyles from './threat-panel.module.css';
import { resetThreatRegister } from './threat-register-state.js';
import { ThreatRegister } from './threat-register.js';
import registerStyles from './threat-register.module.css';

const looseThreat = threatId('threat-loose');

const mitigatedThreat = threatId('threat-mitigated');

const base = twoDiagramModel.threats[0];

const registerModel: Model = {
  ...twoDiagramModel,
  threats: [
    ...twoDiagramModel.threats,
    {
      ...base,
      id: looseThreat,
      number: 2,
      title: 'A substituted dependency reaches the build',
      severity: 'high',
      elements: [],
    },
    {
      ...base,
      id: mitigatedThreat,
      number: 3,
      title: 'A model file is read past its bounds',
      severity: 'critical',
      status: 'mitigated',
      elements: [storeElement, otherElement],
    },
  ],
  lastIssuedThreatNumber: 3,
};

const reviewed = [looseThreat, firstThreat, mitigatedThreat];

const modelOnlyThreat = threatId('threat-model-only');

const mixedModel: Model = {
  ...registerModel,
  threats: [
    ...registerModel.threats.map((threat) =>
      threat.id === mitigatedThreat
        ? {
            ...threat,
            appliesToModel: true,
            elements: [...base.elements, storeElement],
          }
        : threat,
    ),
    {
      ...base,
      id: modelOnlyThreat,
      number: 4,
      title: 'A model-wide trust assumption fails',
      severity: 'critical',
      elements: [],
      appliesToModel: true,
    },
  ],
  lastIssuedThreatNumber: 4,
};

const scopedCollectionModel: Model = {
  ...mixedModel,
  threats: mixedModel.threats.map((threat) =>
    threat.id === firstThreat ? { ...threat, appliesToModel: true } : threat,
  ),
};

const register = (): HTMLElement =>
  screen.getByRole('region', { name: 'Threat register' });

const registerShown = (): HTMLElement | null =>
  screen.queryByRole('region', { name: 'Threat register' });

const modelPanel = (): HTMLElement =>
  screen.getByRole('region', { name: 'Model' });

const rowOf = (id: Threat['id']): HTMLTableRowElement => {
  const row = markedWithin(register(), 'registerRow', id);
  if (!(row instanceof HTMLTableRowElement)) {
    throw new TypeError(`no row for ${id}`);
  }
  return row;
};

const chooser = (id: Threat['id']): HTMLElement =>
  within(rowOf(id)).getAllByRole('button')[0];

const listedRows = (): readonly (string | undefined)[] =>
  listedThreats(register(), 'registerRow');

const foundOn = (id: Threat['id']): string | undefined =>
  rowOf(id).querySelector('[data-found-record]')?.textContent;

const found = (): readonly (string | undefined)[] =>
  [...register().querySelectorAll<HTMLElement>('[data-found-record]')].map(
    (line) => line.dataset['foundRecord'],
  );

const search = (words: string): void => {
  fireEvent.change(within(register()).getByRole('textbox', { name: 'Find' }), {
    target: { value: words },
  });
};

const modelSummary = (title: RegExp): HTMLElement =>
  within(modelPanel()).getByRole('button', { name: title });

const absentSummary = (title: RegExp): HTMLElement | null =>
  within(modelPanel()).queryByRole('button', { name: title });

const registerLine = (): HTMLElement =>
  within(modelPanel()).getByRole('button', { name: /^Threat register \d/u });

const addThreat = (): HTMLElement =>
  within(modelPanel()).getByRole('button', { name: 'Add threat' });

const registeredCount = (): number => numbersIn(registerLine().textContent)[0];

const onWholeModel = (): readonly Threat['id'][] =>
  modelStore
    .getState()
    .present.threats.filter(({ appliesToModel }) => appliesToModel)
    .map(({ id }) => id);

const elementsUnder = (id: Threat['id']): HTMLElement => {
  const elements = rowOf(id).cells[1].querySelector<HTMLElement>(
    `.${registerStyles.elements}`,
  );
  if (elements === null) {
    throw new TypeError(`no elements under ${id}`);
  }
  return elements;
};

const firstOption = (filter: HTMLElement): string | null =>
  within(filter).getAllByRole('option')[0].textContent;

const hideModelPanel = (): void => {
  act(() => {
    dispatch(Action.HideModelPanel());
  });
};

const showStudio = (): void => {
  render(
    <>
      <button type="button">Opener</button>
      <ThreatRegister cover={0} />
      <ThreatOverlay />
    </>,
  );
};

const openRegister = (): void => {
  runRegistered('threat-register');
};

const hidePanesUnderTheRegister = (): (() => void) => {
  const drawn = `.${registerStyles.register}`;
  const sheet = document.createElement('style');
  sheet.textContent = `:root:has(${drawn}) [data-pane]:not(${drawn}) { visibility: hidden; }`;
  document.head.append(sheet);
  const showBoth = (): void => {
    sheet.remove();
  };
  onTestFinished(showBoth);
  return showBoth;
};

const refusedDescription = (): HTMLElement =>
  within(modelPanel()).getByDisplayValue(`Pasted${softHyphen}prose`);

const showStudioHoldingARefusedDraft = async (
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> => {
  showStudio();
  openRegister();
  await user.click(chooser(looseThreat));
  await user.click(
    within(modelPanel()).getByRole('textbox', { name: 'Description' }),
  );
  await user.keyboard(`Pasted${softHyphen}prose`);
  await user.click(screen.getByRole('button', { name: 'Opener' }));
  expect(refusedDescription().getAttribute('aria-invalid')).toBe('true');
  resetAnnouncements();
};

const landedAt = (): (() => readonly number[]) => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function drawn(this: Element) {
      const top =
        this instanceof HTMLElement &&
        this.dataset['threatItem'] === mitigatedThreat
          ? 300
          : this.classList.contains(panelStyles.body)
            ? 100
            : 0;
      return DOMRect.fromRect({ x: 0, y: top, width: 100, height: 20 });
    },
  );
  const scrolled = vi.spyOn(Element.prototype, 'scrollTop', 'set');
  return () =>
    scrolled.mock.calls
      .filter((_, call) => {
        const scroller: unknown = scrolled.mock.contexts[call];
        return (
          scroller instanceof Element &&
          scroller.classList.contains(panelStyles.body)
        );
      })
      .map(([value]) => value);
};

describe(
  'the threat register',
  () => {
    beforeEach(() => {
      modelStore.setState(initialState(registerModel), true);
      resetThreatRegister();
      resetAnnouncements();
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it.each(['delete', 'unlink', 'detach'] as const)(
      'keeps the ordinary Model collection after %s and history',
      async (change) => {
        const user = userEvent.setup();
        modelStore.setState(initialState(scopedCollectionModel), true);
        showStudio();
        runRegistered('model-panel');
        const initial = [modelOnlyThreat, firstThreat, mitigatedThreat];
        expect(listedThreats(modelPanel())).toEqual(initial);
        expect(onWholeModel()).toHaveLength(3);
        expect(registeredCount()).toBe(4);
        const removed = change === 'unlink' ? modelOnlyThreat : firstThreat;
        const remaining = initial.filter((id) => id !== removed);
        await user.click(
          modelSummary(
            change === 'unlink'
              ? /A model-wide trust assumption/u
              : /A reader edits/u,
          ),
        );

        if (change === 'delete') {
          await chooseThreatAction('Delete threat 1');
        } else {
          await toggleAttachment('The whole model');
        }
        expect(listedThreats(modelPanel())).toEqual(
          change === 'detach' ? [...remaining, firstThreat] : remaining,
        );
        expect(onWholeModel()).toHaveLength(2);
        if (change === 'detach') {
          await toggleAttachment('Reader');
        }

        expect(listedThreats(modelPanel())).toEqual(remaining);
        expect(onWholeModel()).toHaveLength(2);
        expect(registeredCount()).toBe(3);
        expect(
          modelStore
            .getState()
            .present.threats.some(({ id }) => id === removed),
        ).toBe(false);
        const restored = change === 'detach' ? [remaining, initial] : [initial];
        for (const expected of restored) {
          runRegistered('undo');
          expect(listedThreats(modelPanel())).toEqual(expected);
          expect(registeredCount()).toBe(4);
          expect(onWholeModel()).toHaveLength(expected.length);
        }
        for (const _ of restored) {
          runRegistered('redo');
          expect(listedThreats(modelPanel())).toEqual(remaining);
          expect(onWholeModel()).toHaveLength(2);
        }
        expect(registeredCount()).toBe(3);
      },
    );

    it('shows the whole Model collection once a threat chosen in the Register is deleted', async () => {
      const user = userEvent.setup();
      modelStore.setState(initialState(scopedCollectionModel), true);
      showStudio();
      openRegister();
      await user.click(chooser(modelOnlyThreat));
      await user.click(
        screen.getByRole('button', { name: 'Close threat register' }),
      );
      await chooseThreatAction('Delete threat 4');

      expect(new Set(listedThreats(modelPanel()))).toEqual(
        new Set(onWholeModel()),
      );
      expect(onWholeModel()).toHaveLength(2);
      expect(document.activeElement).toBe(modelSummary(/A reader edits/u));
      runRegistered('undo');
      expect(new Set(listedThreats(modelPanel()))).toEqual(
        new Set(onWholeModel()),
      );
      expect(onWholeModel()).toHaveLength(3);
      runRegistered('redo');
      expect(new Set(listedThreats(modelPanel()))).toEqual(
        new Set(onWholeModel()),
      );
      expect(onWholeModel()).toHaveLength(2);
    });

    it('keeps Model, element and Register collections distinct, and opens excluded threats for editing', async () => {
      const user = userEvent.setup();
      modelStore.setState(initialState(mixedModel), true);
      showStudio();
      runRegistered('model-panel');

      expect(listedThreats(modelPanel())).toEqual([
        modelOnlyThreat,
        mitigatedThreat,
      ]);
      expect(onWholeModel()).toHaveLength(2);
      expect(document.activeElement).toBe(registerLine());

      act(() => {
        dispatch(Action.Select({ elementIds: base.elements }));
      });
      expect(
        listedThreats(screen.getByRole('region', { name: 'Threats' })),
      ).toEqual([firstThreat, mitigatedThreat]);
      openRegister();
      expect(listedRows()).toEqual([modelOnlyThreat, ...reviewed]);

      for (const selectedThreat of [firstThreat, looseThreat]) {
        await user.click(chooser(selectedThreat));
        expect(listedThreats(modelPanel())).toEqual([selectedThreat]);
        const before = modelStore.getState().present;
        const title = within(modelPanel()).getByRole('textbox', {
          name: 'Title',
        });
        await user.click(title);
        await user.keyboard('{End} edited');
        await user.click(screen.getByRole('button', { name: 'Opener' }));
        expect(
          modelStore
            .getState()
            .present.threats.find(({ id }) => id === selectedThreat)?.title,
        ).toBe(
          `${before.threats.find(({ id }) => id === selectedThreat)?.title} edited`,
        );
        runRegistered('undo');
        expect(modelStore.getState().present).toBe(before);
      }

      await user.click(
        screen.getByRole('button', { name: 'Close threat register' }),
      );
      runRegistered('model-panel');
      runRegistered('model-panel');
      expect(listedThreats(modelPanel())).toEqual([
        modelOnlyThreat,
        mitigatedThreat,
      ]);
      expect(onWholeModel()).toHaveLength(2);
    });

    it('holds an expanded editor and its refusal across leaving Model scope, reopening, and undo', async () => {
      const user = userEvent.setup();
      modelStore.setState(initialState(mixedModel), true);
      showStudio();
      runRegistered('model-panel');
      await user.click(modelSummary(/A model file is read past its bounds/u));
      const description = within(modelPanel()).getByRole('textbox', {
        name: 'Description',
      });
      await user.click(description);
      await user.keyboard(`Pasted${softHyphen}prose`);
      await user.click(screen.getByRole('button', { name: 'Opener' }));
      expect(refusedDescription().getAttribute('aria-invalid')).toBe('true');

      act(() => {
        dispatch(Action.UnlinkThreatFromModel({ threatId: mitigatedThreat }));
        dispatch(
          Action.DetachThreat({
            threatId: mitigatedThreat,
            elementId: storeElement,
          }),
        );
      });
      expect(listedThreats(modelPanel())).toEqual([
        modelOnlyThreat,
        mitigatedThreat,
      ]);
      expect(onWholeModel()).toHaveLength(1);
      expect(refusedDescription().getAttribute('aria-invalid')).toBe('true');
      runRegistered('model-panel');
      runRegistered('model-panel');
      expect(listedThreats(modelPanel())).toEqual([mitigatedThreat]);
      expect(refusedDescription().getAttribute('aria-invalid')).toBe('true');
      openRegister();
      await user.click(chooser(looseThreat));
      expect(listedThreats(modelPanel())).toEqual([mitigatedThreat]);
      await user.click(
        screen.getByRole('button', { name: 'Close threat register' }),
      );
      await user.click(addThreat());
      await user.keyboard('A build is replayed{Enter}');
      expect(document.activeElement).toBe(refusedDescription());
      expect(modelStore.getState().present.threats).toHaveLength(4);
      runRegistered('undo');
      runRegistered('undo');
      expect(onWholeModel()).toHaveLength(2);
      expect(refusedDescription().getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(refusedDescription());
    });

    it('keeps a focused excluded threat in history, returning focus after undo and redo', async () => {
      const user = userEvent.setup();
      showStudio();
      const threat = {
        ...registerModel.threats[1],
        id: modelOnlyThreat,
        number: 4,
      };
      act(() => {
        dispatch(Action.AddThreat({ threat }));
      });
      openRegister();
      await user.click(chooser(modelOnlyThreat));
      await user.click(
        screen.getByRole('button', { name: 'Close threat register' }),
      );
      await user.click(
        within(modelPanel()).getByRole('textbox', { name: 'Title' }),
      );
      expect(onWholeModel()).toHaveLength(0);
      runRegistered('undo');
      expect(listedThreats(modelPanel())).toEqual([]);
      expect(document.activeElement).toBe(addThreat());
      runRegistered('redo');
      expect(listedThreats(modelPanel())).toEqual([modelOnlyThreat]);
      expect(document.activeElement).toBe(
        within(modelPanel()).getByRole('textbox', { name: 'Title' }),
      );
    });

    it('opens on R with focus on its first row, opening no panel and leaving the model alone', () => {
      showStudio();
      const before = modelStore.getState();

      openRegister();

      expect(register()).toBeDefined();
      expect(document.activeElement).toBe(chooser(looseThreat));
      expect(modelStore.getState()).toBe(before);
    });

    it('is a table of every threat in review order, under number, title, severity and status', () => {
      showStudio();
      openRegister();

      const table = within(register()).getByRole('table', {
        name: /^Threat register \d+$/u,
      });
      expect(within(table).getAllByRole('columnheader')).toEqual(
        ['Number', 'Title', 'Severity', 'Status'].map((name) =>
          within(table).getByRole('columnheader', { name }),
        ),
      );
      expect(listedRows()).toEqual(reviewed);
      expect(numbersIn(rowOf(mitigatedThreat).cells[0].textContent)).toEqual([
        3,
      ]);
      expect(
        within(rowOf(mitigatedThreat)).getByRole('button', {
          name: 'A model file is read past its bounds',
        }),
      ).toBe(chooser(mitigatedThreat));
    });

    it('reads No element under the title of a threat on no element, and names the elements of every other under its own', () => {
      const { t } = activeTranslator();
      showStudio();
      openRegister();

      expect(elementsUnder(looseThreat).textContent).toBe(
        t('panel.no-element'),
      );
      expect(within(rowOf(looseThreat)).getAllByRole('button')).toHaveLength(1);
      expect(
        within(elementsUnder(mitigatedThreat))
          .getAllByRole('button')
          .map((link) => link.textContent),
      ).toEqual(['Models', 'Other reader']);
    });

    it('leads the elements of a threat that applies to the model with the whole model, which is no control, and reads it alone where the threat names none', () => {
      const { t } = activeTranslator();
      act(() => {
        dispatch(Action.LinkThreatToModel({ threatId: looseThreat }));
        dispatch(Action.LinkThreatToModel({ threatId: mitigatedThreat }));
      });
      showStudio();
      openRegister();

      expect(elementsUnder(looseThreat).textContent).toBe(
        t('panel.whole-model'),
      );
      expect(within(rowOf(looseThreat)).getAllByRole('button')).toHaveLength(1);
      expect(
        elementsUnder(mitigatedThreat).textContent?.indexOf(
          t('panel.whole-model'),
        ),
      ).toBe(0);
      expect(
        within(elementsUnder(mitigatedThreat))
          .getAllByRole('button')
          .map((link) => link.textContent),
      ).toEqual(['Models', 'Other reader']);
    });

    it("opens a chosen row's threat in the model panel, landed at the top, and marks the row with focus left on it", async () => {
      const user = userEvent.setup();
      const landed = landedAt();
      showStudio();
      openRegister();

      await user.click(chooser(mitigatedThreat));

      expect(
        modelSummary(/A model file is read past its bounds/u).getAttribute(
          'aria-expanded',
        ),
      ).toBe('true');
      await waitFor(() => {
        expect(landed()).toContain(200);
      });
      expect(register()).toBeDefined();
      expect(chooser(mitigatedThreat).getAttribute('aria-current')).toBe(
        'true',
      );
      expect(chooser(looseThreat).getAttribute('aria-current')).toBeNull();
      expect(document.activeElement).toBe(chooser(mitigatedThreat));
      expect(numbersIn(currentAnnouncement().message)).toEqual([3]);
    });

    it('moves the open model panel from one open threat to the chosen one, landed at the top', async () => {
      const user = userEvent.setup();
      const landed = landedAt();
      showStudio();
      openRegister();
      await user.click(chooser(looseThreat));
      const body = modelPanel().querySelector(`.${panelStyles.body}`);
      if (body !== null) {
        body.scrollTop = 0;
      }

      await user.click(chooser(mitigatedThreat));

      expect(absentSummary(/A substituted dependency/u)).toBeNull();
      await waitFor(() => {
        expect(landed().at(-1)).toBe(200);
      });
      expect(
        modelSummary(/A model file is read past its bounds/u).getAttribute(
          'aria-expanded',
        ),
      ).toBe('true');
      expect(chooser(mitigatedThreat).getAttribute('aria-current')).toBe(
        'true',
      );
      expect(chooser(looseThreat).getAttribute('aria-current')).toBeNull();
    });

    it.each([
      ['beside it', false],
      ['over it', true],
    ])(
      'opens on its first row from the register line of the model panel it is drawn %s, without changing the model',
      async (_, over) => {
        const user = userEvent.setup();
        if (over) {
          hidePanesUnderTheRegister();
        }
        showStudio();
        const before = modelStore.getState().present;
        runRegistered('model-panel');

        await user.click(registerLine());

        expect(document.activeElement).toBe(chooser(looseThreat));
        expect(modelStore.getState().modelPanel).toBe(true);
        expect(modelStore.getState().present).toBe(before);
        expect(
          within(register()).queryByRole('button', { name: 'Details' }),
        ).toBeNull();
      },
    );

    it('selects an element on another diagram from its name under a title, closing the register', async () => {
      const user = userEvent.setup();
      showStudio();
      openRegister();

      await user.click(
        within(elementsUnder(mitigatedThreat)).getByRole('button', {
          name: 'Other reader',
        }),
      );

      expect(registerShown()).toBeNull();
      expect(modelStore.getState().selection).toEqual([otherElement]);
      expect(activeDiagramId(modelStore.getState())).toBe(secondDiagram);
      expect(
        screen.getByRole('heading', { name: 'Other reader' }),
      ).toBeDefined();
    });

    it('closes on Escape and leaves the model panel open, with focus on the threat it opened', async () => {
      const user = userEvent.setup();
      showStudio();
      openRegister();
      await user.click(chooser(mitigatedThreat));

      await user.keyboard('{Escape}');

      expect(registerShown()).toBeNull();
      expect(modelStore.getState().modelPanel).toBe(true);
      expect(document.activeElement).toBe(
        modelSummary(/A model file is read past its bounds/u),
      );
    });

    it('closes on Escape onto the line that opened it where the model panel has no threat open', async () => {
      const user = userEvent.setup();
      showStudio();
      runRegistered('model-panel');
      await user.click(registerLine());
      expect(registerShown()).not.toBeNull();

      await user.keyboard('{Escape}');

      expect(registerShown()).toBeNull();
      expect(document.activeElement).toBe(registerLine());
    });

    it('closes on Close, and hands focus back to where it was where no model panel shows', async () => {
      const user = userEvent.setup();
      showStudio();
      screen.getByRole('button', { name: 'Opener' }).focus();
      openRegister();

      await user.click(
        within(register()).getByRole('button', {
          name: 'Close threat register',
        }),
      );

      expect(registerShown()).toBeNull();
      expect(modelStore.getState().modelPanel).toBe(false);
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Opener' }),
      );
    });

    it('takes focus back to the chosen row on R while it is open', async () => {
      const user = userEvent.setup();
      showStudio();
      openRegister();
      await user.click(chooser(looseThreat));
      screen.getByRole('button', { name: 'Opener' }).focus();

      openRegister();

      expect(document.activeElement).toBe(chooser(looseThreat));
    });

    it('holds its rows where they opened while the model changes, and takes a new threat at the end', () => {
      showStudio();
      openRegister();

      act(() => {
        dispatch(
          Action.ReplaceThreat({
            threat: { ...registerModel.threats[2], status: 'open' },
          }),
        );
        dispatch(
          Action.AddThreat({
            threat: {
              ...base,
              id: threatId('threat-added'),
              number: 4,
              title: 'An added threat',
              severity: 'critical',
            },
          }),
        );
      });

      expect(listedRows()).toEqual([...reviewed, 'threat-added']);
      expect(
        rowOf(mitigatedThreat)
          .querySelector('[data-status]')
          ?.getAttribute('data-status'),
      ).toBe('open');
      expect(
        numbersIn(within(register()).getByRole('heading').textContent),
      ).toEqual([4]);
    });

    it('takes focus to a chosen row on a click, which Safari and Firefox leave unfocused', () => {
      showStudio();
      openRegister();

      fireEvent.click(chooser(mitigatedThreat));

      expect(document.activeElement).toBe(chooser(mitigatedThreat));
    });

    it('reads a severity and a status as their values alone, under the headers that name them', () => {
      const { t } = activeTranslator();
      showStudio();
      openRegister();

      const { cells } = rowOf(looseThreat);
      expect(cells[2].textContent).toBe(t(severityMessages.high));
      expect(cells[3].textContent).toBe(t(statusMessages.open));
    });

    it.each([
      ['no title', ''],
      ['a title of only spaces', '   '],
    ])('names the row of a threat with %s by its number', (_, title) => {
      modelStore.setState(
        initialState({
          ...registerModel,
          threats: [
            ...registerModel.threats,
            {
              ...base,
              id: threatId('threat-untitled'),
              number: 4,
              title,
            },
          ],
          lastIssuedThreatNumber: 4,
        }),
        true,
      );
      showStudio();
      openRegister();

      expect(within(register()).getByRole('button', { name: 'Threat 4' })).toBe(
        chooser(threatId('threat-untitled')),
      );
    });

    it('leaves a threat holding a refused draft open in the model panel, and the row chosen meanwhile unmarked and unannounced', async () => {
      const user = userEvent.setup();
      await showStudioHoldingARefusedDraft(user);

      await user.click(chooser(mitigatedThreat));

      expect(
        modelSummary(/A substituted dependency/u).getAttribute('aria-expanded'),
      ).toBe('true');
      expect(absentSummary(/A model file is read past its bounds/u)).toBeNull();
      expect(chooser(mitigatedThreat).getAttribute('aria-current')).toBeNull();
      expect(currentAnnouncement().message).toBe('');
    });

    it("opens the model panel on a retained refused draft rather than a row chosen while it was hidden, and on the draft's own threat where that is the row", async () => {
      const user = userEvent.setup();
      await showStudioHoldingARefusedDraft(user);
      hideModelPanel();

      await user.click(chooser(mitigatedThreat));

      expect(
        modelSummary(/A substituted dependency/u).getAttribute('aria-expanded'),
      ).toBe('true');
      expect(absentSummary(/A model file is read past its bounds/u)).toBeNull();
      expect(chooser(mitigatedThreat).getAttribute('aria-current')).toBeNull();
      expect(currentAnnouncement().message).toBe('');

      hideModelPanel();
      await user.click(chooser(looseThreat));

      expect(refusedDescription().getAttribute('aria-invalid')).toBe('true');
      expect(numbersIn(currentAnnouncement().message)).toEqual([2]);
    });

    it('closes on a chosen row where it hides the model panel under it, with focus on that threat there, and marks the row as it opens again', async () => {
      const user = userEvent.setup();
      hidePanesUnderTheRegister();
      showStudio();
      openRegister();

      await user.click(chooser(mitigatedThreat));

      expect(registerShown()).toBeNull();
      const opened = modelSummary(/A model file is read past its bounds/u);
      expect(opened.getAttribute('aria-expanded')).toBe('true');
      expect(document.activeElement).toBe(opened);
      expect(numbersIn(currentAnnouncement().message)).toEqual([3]);

      openRegister();

      expect(chooser(mitigatedThreat).getAttribute('aria-current')).toBe(
        'true',
      );
      expect(document.activeElement).toBe(chooser(mitigatedThreat));

      await user.click(chooser(looseThreat));

      expect(registerShown()).toBeNull();
      expect(document.activeElement).toBe(
        modelSummary(/A substituted dependency/u),
      );

      openRegister();

      expect(chooser(looseThreat).getAttribute('aria-current')).toBe('true');
      expect(chooser(mitigatedThreat).getAttribute('aria-current')).toBeNull();
    });

    it('forgets the row a choice closed it on once it has opened and closed another way', async () => {
      const user = userEvent.setup();
      hidePanesUnderTheRegister();
      showStudio();
      openRegister();
      await user.click(chooser(mitigatedThreat));
      openRegister();

      await user.keyboard('{Escape}');
      openRegister();

      expect(chooser(mitigatedThreat).getAttribute('aria-current')).toBeNull();
      expect(document.activeElement).toBe(chooser(looseThreat));
    });

    it('closes on a row a hidden model panel refuses, with focus on the field holding the refused text, and marks no row as it opens again', async () => {
      const user = userEvent.setup();
      hidePanesUnderTheRegister();
      await showStudioHoldingARefusedDraft(user);
      openRegister();

      await user.click(chooser(mitigatedThreat));

      expect(registerShown()).toBeNull();
      expect(document.activeElement).toBe(refusedDescription());
      expect(refusedDescription().getAttribute('aria-invalid')).toBe('true');
      expect(absentSummary(/A model file is read past its bounds/u)).toBeNull();
      expect(currentAnnouncement().message).toBe('');

      openRegister();

      expect(chooser(mitigatedThreat).getAttribute('aria-current')).toBeNull();
      expect(chooser(looseThreat).getAttribute('aria-current')).toBeNull();
    });

    it.each([
      ['is closed', hideModelPanel],
      [
        "has given way to an element's panel",
        () => {
          act(() => {
            dispatch(Action.Select({ elementIds: [storeElement] }));
          });
          expect(screen.getByRole('region', { name: 'Threats' })).toBeDefined();
        },
      ],
    ])(
      'closes onto the refused text where the model panel it hides %s',
      async (_, leaveTheList) => {
        const user = userEvent.setup();
        hidePanesUnderTheRegister();
        await showStudioHoldingARefusedDraft(user);
        leaveTheList();
        openRegister();

        await user.click(chooser(mitigatedThreat));

        expect(registerShown()).toBeNull();
        expect(document.activeElement).toBe(refusedDescription());
        expect(refusedDescription().getAttribute('aria-invalid')).toBe('true');
      },
    );

    it('closes onto a refused record field as onto any other, and onto the first refused field where a threat holds several', async () => {
      const user = userEvent.setup();
      hidePanesUnderTheRegister();
      showStudio();
      openRegister();
      await user.click(chooser(looseThreat));
      const opened = markedWithin(modelPanel(), 'threatItem', looseThreat);
      assert.isDefined(opened);
      await user.click(
        within(opened).getByRole('button', { name: 'Add assumption' }),
      );
      await user.keyboard('Assumed{Enter}');
      const assumed = within(modelPanel()).getByRole('textbox', {
        name: 'Assumption 1',
      });
      await user.click(assumed);
      await user.paste(softHyphen);
      await user.click(screen.getByRole('button', { name: 'Opener' }));
      expect(assumed.getAttribute('aria-invalid')).toBe('true');
      openRegister();

      await user.click(chooser(mitigatedThreat));

      expect(registerShown()).toBeNull();
      expect(document.activeElement).toBe(assumed);

      const description = within(modelPanel()).getByRole('textbox', {
        name: 'Description',
      });
      await user.click(description);
      await user.keyboard(`Pasted${softHyphen}prose`);
      await user.click(screen.getByRole('button', { name: 'Opener' }));
      openRegister();

      await user.click(chooser(mitigatedThreat));

      expect(registerShown()).toBeNull();
      expect(assumed.getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(description);
    });

    it("closes onto the refused text after a redo brought another threat back to the model's list", async () => {
      const user = userEvent.setup();
      hidePanesUnderTheRegister();
      act(() => {
        dispatch(
          Action.AddThreat({
            threat: {
              ...base,
              id: threatId('threat-added'),
              number: 4,
              title: 'An added threat',
            },
          }),
        );
      });
      await showStudioHoldingARefusedDraft(user);
      addThreat().focus();
      runRegistered('undo');
      runRegistered('redo');
      expect(absentSummary(/An added threat/u)).toBeNull();
      openRegister();

      await user.click(chooser(mitigatedThreat));

      expect(registerShown()).toBeNull();
      expect(document.activeElement).toBe(refusedDescription());
    });

    it('closes on the row of the threat holding the refused text as on any other, with focus on its summary and the row marked as it opens again', async () => {
      const user = userEvent.setup();
      hidePanesUnderTheRegister();
      await showStudioHoldingARefusedDraft(user);
      openRegister();

      await user.click(chooser(looseThreat));

      expect(registerShown()).toBeNull();
      expect(document.activeElement).toBe(
        modelSummary(/A substituted dependency/u),
      );
      expect(refusedDescription().getAttribute('aria-invalid')).toBe('true');
      expect(numbersIn(currentAnnouncement().message)).toEqual([2]);

      openRegister();

      expect(chooser(looseThreat).getAttribute('aria-current')).toBe('true');
    });

    it('stays open beside a model panel that refuses the chosen row, on the threat it showed, and keeps the row an earlier choice marked', async () => {
      const user = userEvent.setup();
      const showBoth = hidePanesUnderTheRegister();
      await showStudioHoldingARefusedDraft(user);
      showBoth();
      openRegister();

      await user.click(chooser(mitigatedThreat));

      expect(register()).toBeDefined();
      expect(listedThreats(modelPanel())).toEqual([looseThreat]);
      expect(refusedDescription().getAttribute('aria-invalid')).toBe('true');
      expect(chooser(looseThreat).getAttribute('aria-current')).toBe('true');
      expect(chooser(mitigatedThreat).getAttribute('aria-current')).toBeNull();
      expect(document.activeElement).toBe(chooser(mitigatedThreat));
      expect(currentAnnouncement().message).toBe('');
    });

    it('says so where the model holds no threat, with focus on Close', () => {
      modelStore.setState(
        initialState({ ...registerModel, threats: [] }),
        true,
      );
      showStudio();

      openRegister();

      expect(within(register()).queryByRole('table')).toBeNull();
      expect(
        within(register()).getByText(
          activeTranslator().t('panel.no-model-threats'),
        ),
      ).toBeDefined();
      expect(document.activeElement).toBe(
        within(register()).getByRole('button', {
          name: 'Close threat register',
        }),
      );
    });

    it('keeps the threats a chosen tag names, by their own tags or an element carrying it, and says how many', async () => {
      const user = userEvent.setup();
      modelStore.setState(
        initialState({
          ...registerModel,
          elements: registerModel.elements.map((element) =>
            element.id === storeElement
              ? { ...element, tags: ['release-2'] }
              : element,
          ),
          threats: registerModel.threats.map((threat) =>
            threat.id === looseThreat
              ? { ...threat, tags: ['release-2', 'Team A'] }
              : threat,
          ),
        }),
        true,
      );
      showStudio();
      openRegister();
      const filter = within(register()).getByRole('combobox', { name: 'Tag' });
      expect(
        within(filter)
          .getAllByRole('option')
          .map((option) => option.textContent),
      ).toEqual(['Tag', 'Team A', 'release-2']);

      await user.selectOptions(filter, 'release-2');
      expect(listedRows()).toEqual([looseThreat, mitigatedThreat]);
      expect(within(register()).getByRole('heading').textContent).toContain(
        '2 of 3',
      );
      expect(currentAnnouncement()?.message).toBe('2 threats shown.');

      await user.selectOptions(filter, 'Team A');
      expect(listedRows()).toEqual([looseThreat]);

      await user.selectOptions(filter, 'All');
      expect(listedRows()).toEqual(reviewed);
    });

    it('reads each filter as its own name until it is set, then offers All as the way back', async () => {
      const user = userEvent.setup();
      modelStore.setState(
        initialState({
          ...registerModel,
          threats: registerModel.threats.map((threat) =>
            threat.id === mitigatedThreat
              ? { ...threat, tags: ['Team A'] }
              : threat,
          ),
        }),
        true,
      );
      showStudio();
      openRegister();
      const filters = within(register()).getAllByRole('combobox');
      expect(filters.map(firstOption)).toEqual(['Severity', 'Status', 'Tag']);

      for (const [name, set] of [
        ['Severity', 'Critical'],
        ['Status', 'Mitigated'],
        ['Tag', 'Team A'],
      ]) {
        const filter = within(register()).getByRole('combobox', { name });
        await user.selectOptions(filter, set);
        expect(filter).toHaveProperty('selectedOptions.0.textContent', set);
        expect(firstOption(filter)).toBe('All');
        expect(listedRows()).toEqual([mitigatedThreat]);

        await user.selectOptions(filter, 'All');
        expect(firstOption(filter)).toBe(name);
        expect(listedRows()).toEqual(reviewed);
      }
    });

    it('moves between its titles on Up, Down, Home and End, and to the first from Find', async () => {
      const user = userEvent.setup();
      showStudio();
      openRegister();
      await user.click(
        within(register()).getByRole('textbox', { name: 'Find' }),
      );

      for (const [key, id] of [
        ['ArrowDown', reviewed[0]],
        ['ArrowDown', reviewed[1]],
        ['End', reviewed[2]],
        ['ArrowDown', reviewed[2]],
        ['ArrowUp', reviewed[1]],
        ['Home', reviewed[0]],
      ] as const) {
        await user.keyboard(`{${key}}`);
        expect(document.activeElement).toBe(chooser(id));
      }
    });

    it('finds threats by what a row shows, in the register order, and combines Find with Status and Severity', async () => {
      const user = userEvent.setup();
      showStudio();
      openRegister();
      const shows = (control: string): HTMLElement =>
        within(register()).getByRole('combobox', { name: control });
      const find = within(register()).getByRole('textbox', { name: 'Find' });
      const mitigated = registerModel.threats.find(
        ({ id }) => id === mitigatedThreat,
      );
      assert.isDefined(mitigated);

      await user.type(find, mitigated.title.slice(0, 6).toUpperCase());
      expect(listedRows()).toContain(mitigatedThreat);
      await user.clear(find);
      await user.type(find, String(mitigated.number));
      expect(listedRows()).toEqual([mitigatedThreat]);
      expect(currentAnnouncement()?.message).toBe('1 threat shown.');
      await user.clear(find);
      expect(listedRows()).toEqual(reviewed);

      await user.selectOptions(shows('Status'), 'Mitigated');
      expect(listedRows()).toEqual([mitigatedThreat]);
      await user.selectOptions(
        shows('Severity'),
        mitigated.severity === 'low' ? 'High' : 'Low',
      );
      expect(listedRows()).toEqual([]);

      await user.click(
        within(register()).getByRole('button', { name: 'Clear the filters' }),
      );
      expect(listedRows()).toEqual(reviewed);
      expect(document.activeElement).toBe(find);
    });

    describe('where Find reaches mitigations and assumptions', () => {
      const recorded: Model = {
        ...registerModel,
        mitigations: [
          {
            id: mitigationId('mitigation-pinned'),
            title: 'Pinned toolchain',
            prose: 'Nothing else is resolved at install time.',
            status: 'proposed',
            threats: [looseThreat, mitigatedThreat],
          },
          {
            id: mitigationId('mitigation-quarantine'),
            title: '',
            prose: 'A release waits 7 days.\nThen it is taken.',
            status: 'proposed',
            threats: [looseThreat],
          },
        ],
        assumptions: [
          {
            id: assumptionId('assumption-trusted'),
            prose: 'The registry is trusted.',
            status: 'invalidated',
            threats: [firstThreat],
            elements: [],
            appliesToModel: false,
          },
        ],
      };

      beforeEach(() => {
        modelStore.setState(initialState(recorded), true);
        showStudio();
        openRegister();
      });

      it('keeps the threats a record is on by its status or its words, in the register order, and names the record on each row', () => {
        expect(found()).toEqual([]);

        search('proposed');
        expect(listedRows()).toEqual([looseThreat, mitigatedThreat]);
        expect(foundOn(looseThreat)).toBe(
          'Proposed mitigation: Pinned toolchain and 1 more',
        );
        expect(found()).toEqual(['mitigation-pinned', 'mitigation-pinned']);
        expect(currentAnnouncement()?.message).toBe('2 threats shown.');

        search('release waits');
        expect(listedRows()).toEqual([looseThreat]);
        expect(found()).toEqual(['mitigation-quarantine']);

        for (const kind of ['assumption', 'Assumptions', 'invalidated']) {
          search(kind);
          expect(listedRows()).toEqual([firstThreat]);
          expect(found()).toEqual(['assumption-trusted']);
        }
      });

      it('splits the words between a row and one of its records, never between two records', () => {
        search('dependency toolchain');
        expect(listedRows()).toEqual([looseThreat]);
        expect(found()).toEqual(['mitigation-pinned']);

        search('toolchain release');
        expect(listedRows()).toEqual([]);
      });

      it('names no record where the row holds every word itself', () => {
        search('substituted');
        expect(listedRows()).toEqual([looseThreat]);
        expect(found()).toEqual([]);
      });

      it('reads the rows alone for a number, and records for a number beside a word', () => {
        search('7');
        expect(listedRows()).toEqual([]);

        search('waits 7');
        expect(listedRows()).toEqual([looseThreat]);
      });

      it('does not take an invalidated assumption for a valid one, nor read past the first line of a record', () => {
        search('valid');
        expect(listedRows()).toEqual([]);

        search('taken');
        expect(listedRows()).toEqual([]);
      });

      it('names a record that holds no text by its kind and status, and never by its id', () => {
        act(() => {
          dispatch(
            Action.ReplaceMitigation({
              mitigation: {
                ...recorded.mitigations[0],
                title: '',
                prose: '',
                status: 'verified',
              },
            }),
          );
        });

        search('verified');
        expect(foundOn(mitigatedThreat)).toBe('Verified mitigation');
        search('pinned');
        expect(listedRows()).toEqual([]);
      });

      it('opens the threat from a row found through its record', async () => {
        const user = userEvent.setup();
        search('pinned');
        await user.click(chooser(looseThreat));

        expect(
          modelSummary(/A substituted dependency reaches the build/u),
        ).toBeDefined();
      });
    });

    it('says the model has no threat, not that none matches, where the last one goes while a filter is set', async () => {
      const user = userEvent.setup();
      showStudio();
      openRegister();
      await user.selectOptions(
        within(register()).getByRole('combobox', { name: 'Status' }),
        'Mitigated',
      );

      act(() => {
        modelStore.setState(
          initialState({ ...registerModel, threats: [] }),
          true,
        );
      });

      expect(
        within(register()).getByText(
          activeTranslator().t('panel.no-model-threats'),
        ),
      ).toBeDefined();
      expect(
        within(register()).queryByRole('button', { name: 'Clear the filters' }),
      ).toBeNull();
    });

    it('offers no tag filter where the model uses no tag', () => {
      showStudio();
      openRegister();
      expect(
        within(register()).queryByRole('combobox', { name: 'Tag' }),
      ).toBeNull();
    });
  },
  editorTimeout,
);
