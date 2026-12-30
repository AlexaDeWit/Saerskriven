import { diagramsOf, type ElementId } from '@saerskriven/model';
import {
  copiesModel,
  diagramId,
  elementId,
  sharedModel,
} from '@saerskriven/model/fixtures';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactFlowProvider } from '@xyflow/react';
import {
  CommandSurfaceProvider,
  unmountedSurface,
} from '../commands/binding.js';
import { Action } from '../store/actions.js';
import { initialState } from '../store/state.js';
import { dispatch, modelStore } from '../store/store.js';
import {
  addExisting,
  closeAddExisting,
  openAddExisting,
} from './add-existing.js';
import { AddExistingPicker } from './add-existing-picker.js';
import { openMergeInto } from './merge-into.js';
import { currentTool, resetTools } from './tools.js';
import { referencedBy } from '../ui/ui.fixtures.js';

const overview = diagramId('overview');
const cardVault = elementId('card-vault');
const fraudCheck = elementId('fraud-check');
const score = elementId('score');

const placedOn = (id: ElementId): string[] =>
  diagramsOf(modelStore.getState().present, id).map(({ id: on }) => on);

const describedBy = (control: HTMLElement): string =>
  referencedBy(control, 'aria-describedby')?.textContent ?? '';

const namesIn = (group: HTMLElement, role: 'button' | 'radio'): string[] =>
  within(group)
    .getAllByRole(role)
    .map((box) => referencedBy(box, 'aria-labelledby')?.textContent ?? '');

const picker = () =>
  screen.queryByRole('region', { name: 'Add existing element' });

const entryBox = (name: string): HTMLElement =>
  screen.getByRole('button', { name });

const filterField = (): HTMLInputElement =>
  screen.getByRole<HTMLInputElement>('textbox', { name: 'Filter' });

const flowsBox = () =>
  screen.queryByRole('button', { name: /connecting flow/u });

const entries = (): HTMLElement =>
  screen.getByRole('group', { name: 'Add existing element' });

const carriesCheck = (control: HTMLElement): boolean =>
  (control.closest('label') ?? control).querySelector(
    'svg[aria-hidden="true"]',
  ) !== null;

const mounted = () =>
  render(
    <ReactFlowProvider>
      <CommandSurfaceProvider surface={unmountedSurface}>
        <button type="button">Before</button>
        <AddExistingPicker />
      </CommandSurfaceProvider>
    </ReactFlowProvider>,
  );

describe('the Add existing element picker', () => {
  beforeEach(() => {
    modelStore.setState(
      { ...initialState(sharedModel), activeDiagram: overview },
      true,
    );
  });

  afterEach(() => {
    act(closeAddExisting);
    resetTools();
  });

  it('lists the elements the diagram on screen does not place and no flow, each one box described by the diagrams it is on, in a group the heading names', () => {
    mounted();
    act(openAddExisting);

    const group = screen.getByRole('group', { name: 'Add existing element' });
    expect(namesIn(group, 'button')).toEqual(['Card vault', 'Fraud check']);
    expect(describedBy(entryBox('Card vault'))).toContain('Payments');
    expect(screen.queryByRole('button', { name: 'Score' })).toBeNull();
    expect(screen.queryAllByRole('checkbox')).toEqual([]);
    expect(screen.queryAllByRole('group')).toEqual([group]);
    expect(document.activeElement).toBe(entryBox('Card vault'));
  });

  it('picks a box and puts it back at a click anywhere on it, and at Space and Enter while it has focus', async () => {
    const user = userEvent.setup();
    mounted();
    act(openAddExisting);
    const vault = entryBox('Card vault');
    const detail = referencedBy(vault, 'aria-describedby');
    assert.isNotNull(detail);

    await user.click(detail);
    expect(vault.getAttribute('aria-pressed')).toBe('true');
    expect(carriesCheck(vault)).toBe(true);
    expect(carriesCheck(entryBox('Fraud check'))).toBe(false);
    expect(screen.getByRole('button', { name: 'Add 1' })).toBeDefined();
    await user.click(vault);
    expect(vault.getAttribute('aria-pressed')).toBe('false');
    expect(carriesCheck(vault)).toBe(false);

    expect(document.activeElement).toBe(vault);
    await user.keyboard(' ');
    expect(vault.getAttribute('aria-pressed')).toBe('true');
    await user.keyboard('{Enter}');
    expect(vault.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: 'Add' })).toBeDefined();
  });

  it('keeps page keys off the selection behind it while a box has focus', async () => {
    const user = userEvent.setup();
    const api = elementId('payments-api');
    modelStore.setState(
      {
        ...initialState(sharedModel),
        activeDiagram: overview,
        selection: [api],
      },
      true,
    );
    mounted();
    act(openAddExisting);
    expect(document.activeElement).toBe(entryBox('Card vault'));

    await user.keyboard('{Delete}{Shift>}{Delete}{/Shift}');

    expect(modelStore.getState().present).toBe(sharedModel);
    expect(modelStore.getState().selection).toEqual([api]);
    expect(document.activeElement).toBe(entryBox('Card vault'));

    await user.keyboard('p');

    expect(currentTool().active).toBe('select');
    expect(document.activeElement).toBe(filterField());
  });

  it('opens on the command key, picks by Space and adds the picks as one undo step', async () => {
    const user = userEvent.setup();
    mounted();

    await user.keyboard('e');
    expect(picker()).not.toBeNull();
    await user.keyboard(' {ArrowDown} ');
    await user.tab();
    expect(document.activeElement).toBe(flowsBox());
    await user.tab();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Add 2' }),
    );
    await user.keyboard('{Enter}');

    expect(picker()).toBeNull();
    expect(placedOn(cardVault)).toEqual(['overview', 'payments']);
    expect(placedOn(fraudCheck)).toEqual(['overview', 'payments']);
    expect(placedOn(score)).toEqual(['overview', 'payments']);
    expect(modelStore.getState().past).toHaveLength(1);
    expect(modelStore.getState().selection).toEqual([
      cardVault,
      fraudCheck,
      score,
    ]);
  });

  it('says how many flows connect what is picked, brings them unless told not to, and says nothing while there are none', async () => {
    const user = userEvent.setup();
    mounted();
    act(openAddExisting);
    expect(flowsBox()).toBeNull();
    await user.click(entryBox('Card vault'));
    expect(flowsBox()).toBeNull();
    await user.click(entryBox('Fraud check'));
    expect(flowsBox()?.textContent).toContain('1');
    expect(flowsBox()?.getAttribute('aria-pressed')).toBe('true');

    await user.click(entryBox('Bring 1 connecting flow'));
    expect(flowsBox()?.getAttribute('aria-pressed')).toBe('false');
    await user.click(screen.getByRole('button', { name: 'Add 2' }));
    expect(placedOn(fraudCheck)).toContain('overview');
    expect(placedOn(score)).toEqual(['payments']);

    act(() => {
      dispatch(Action.Undo());
    });
    act(openAddExisting);
    await user.click(entryBox('Fraud check'));
    await user.click(screen.getByRole('button', { name: 'Add 1' }));
    expect(placedOn(score)).toEqual(['overview', 'payments']);
  });

  it('lists a flow left out between two elements on the diagram after the elements, not picked, with its ends, and adds it by itself', async () => {
    const user = userEvent.setup();
    act(() => {
      addExisting([fraudCheck], { x: 0, y: 0 }, false);
    });
    mounted();
    act(openAddExisting);

    expect(namesIn(entries(), 'button')).toEqual(['Card vault', 'Score']);
    const flow = entryBox('Score');
    expect(flow.getAttribute('aria-pressed')).toBe('false');
    expect(describedBy(flow)).toBe(
      'from Fraud check to Payments API, on Payments',
    );
    await user.click(flow);
    expect(flowsBox()).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Add 1' }));

    expect(placedOn(score)).toEqual(['overview', 'payments']);
    expect(modelStore.getState().selection).toEqual([score]);
  });

  it('says the ends of a flow left unlabelled once, in its name', () => {
    modelStore.setState(
      {
        ...initialState({
          ...sharedModel,
          elements: sharedModel.elements.map((element) =>
            element.id === score ? { ...element, name: '' } : element,
          ),
        }),
        activeDiagram: overview,
      },
      true,
    );
    act(() => {
      addExisting([fraudCheck], { x: 0, y: 0 }, false);
    });
    mounted();
    act(openAddExisting);

    expect(describedBy(entryBox('Flow from Fraud check to Payments API'))).toBe(
      'flow, on Payments',
    );
  });

  it('is one Tab stop between the filter and Add, on the box the arrow keys, Home and End left it on', async () => {
    const user = userEvent.setup();
    mounted();
    act(openAddExisting);
    const [vault, fraud] = [entryBox('Card vault'), entryBox('Fraud check')];

    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(vault);
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(document.activeElement).toBe(fraud);
    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(vault);
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(fraud);

    await user.tab();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Add' }),
    );
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(fraud);
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(filterField());
  });

  it('takes text typed on a box into the filter, which lists what matches by name or detail, and ArrowDown goes back', async () => {
    const user = userEvent.setup();
    mounted();
    act(openAddExisting);

    await user.keyboard('frd');

    expect(document.activeElement).toBe(filterField());
    expect(filterField().value).toBe('frd');
    expect(namesIn(entries(), 'button')).toEqual(['Fraud check']);
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(entryBox('Fraud check'));
    await user.keyboard('{Backspace}');
    expect(document.activeElement).toBe(filterField());

    await user.clear(filterField());
    await user.keyboard('store');
    expect(namesIn(entries(), 'button')).toEqual(['Card vault']);
  });

  it('keeps what is picked in view and in Add while the filter changes, after what matches', async () => {
    const user = userEvent.setup();
    mounted();
    act(openAddExisting);

    await user.keyboard('vault{ArrowDown} ');
    await user.clear(filterField());
    await user.keyboard('fraud');

    expect(namesIn(entries(), 'button')).toEqual(['Fraud check', 'Card vault']);
    await user.click(entryBox('Card vault'));
    expect(document.activeElement).toBe(entryBox('Card vault'));
    await user.click(entryBox('Card vault'));
    await user.click(entryBox('Fraud check'));
    await user.click(screen.getByRole('button', { name: 'Add 2' }));

    expect(modelStore.getState().selection).toEqual([
      cardVault,
      fraudCheck,
      score,
    ]);
  });

  it('says so where nothing matches, and leaves the filter to be corrected', async () => {
    const user = userEvent.setup();
    mounted();
    act(openAddExisting);

    await user.keyboard('zzz');

    expect(screen.getByTestId('filter-matches').textContent).not.toBe('');
    expect(screen.queryByRole('button', { name: 'Card vault' })).toBeNull();
    await user.keyboard('{Backspace>3/}');
    expect(screen.getByTestId('filter-matches').textContent).toBe('');
    expect(namesIn(entries(), 'button')).toEqual(['Card vault', 'Fraud check']);
  });

  it('leaves an element alone when Delete follows the undo that took it off the diagram on screen', async () => {
    const user = userEvent.setup();
    mounted();
    act(openAddExisting);
    await user.click(entryBox('Card vault'));
    await user.click(screen.getByRole('button', { name: 'Add 1' }));
    expect(modelStore.getState().selection).toEqual([cardVault]);

    act(() => {
      dispatch(Action.Undo());
    });
    expect(modelStore.getState().selection).toEqual([]);
    document.body.focus();
    await user.keyboard('{Delete}');
    act(() => {
      dispatch(
        Action.DeleteFromDiagram({
          diagramId: overview,
          elementIds: [cardVault],
          decimals: 3,
        }),
      );
    });

    expect(modelStore.getState().present).toBe(sharedModel);
    expect(placedOn(cardVault)).toEqual(['payments']);
  });

  it('moves focus back into the open picker on the command key rather than opening a second', async () => {
    const user = userEvent.setup();
    mounted();
    act(openAddExisting);
    screen.getByRole('button', { name: 'Before' }).focus();

    await user.keyboard('e');

    expect(screen.getAllByRole('region')).toHaveLength(1);
    expect(document.activeElement).toBe(entryBox('Card vault'));
  });

  it('hands focus to the canvas on Escape where what opened the picker is gone', async () => {
    const user = userEvent.setup();
    mounted();
    const canvas = document.createElement('div');
    canvas.className = 'react-flow';
    canvas.tabIndex = -1;
    const opener = document.createElement('button');
    document.body.append(canvas, opener);
    opener.focus();
    act(openAddExisting);
    opener.remove();

    await user.keyboard('{Escape}');

    expect(picker()).toBeNull();
    expect(document.activeElement).toBe(canvas);
    canvas.remove();
  });

  it('adds nothing while nothing is picked, and keeps Add on the Tab path saying why', async () => {
    const user = userEvent.setup();
    mounted();
    act(openAddExisting);

    const add = screen.getByRole('button', { name: 'Add' });
    expect(add.getAttribute('aria-disabled')).toBe('true');
    expect(describedBy(add)).not.toBe('');
    await user.click(add);

    expect(picker()).not.toBeNull();
    expect(modelStore.getState().past).toEqual([]);
  });

  it('goes away when another diagram is shown, with nothing left picked', async () => {
    const user = userEvent.setup();
    mounted();
    act(openAddExisting);
    await user.click(entryBox('Card vault'));

    act(() => {
      dispatch(Action.SelectDiagram({ diagramId: diagramId('payments') }));
    });
    expect(picker()).toBeNull();
    act(() => {
      dispatch(Action.SelectDiagram({ diagramId: overview }));
    });
    act(openAddExisting);

    expect(entryBox('Card vault').getAttribute('aria-pressed')).toBe('false');
  });

  it('closes on Escape with nothing added and hands focus back to where it was', async () => {
    const user = userEvent.setup();
    mounted();
    screen.getByRole('button', { name: 'Before' }).focus();
    act(openAddExisting);
    await user.keyboard(' ');

    await user.keyboard('{Escape}');

    expect(picker()).toBeNull();
    expect(modelStore.getState().present).toBe(sharedModel);
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Before' }),
    );
  });
});

const mergePicker = () => screen.queryByRole('region', { name: /^Merge/u });

const mergeChoices = (): HTMLElement =>
  screen.getByRole('group', { name: /^Merge into/u });

describe('the picker choosing the element to merge into the one selected', () => {
  const storefront = diagramId('storefront');
  const api = elementId('orders-api');

  beforeEach(() => {
    modelStore.setState(
      {
        ...initialState(copiesModel),
        activeDiagram: storefront,
        selection: [api],
      },
      true,
    );
  });

  afterEach(() => {
    act(closeAddExisting);
  });

  it('offers one choice among the other elements of its kind, each one box described by the diagrams it is on, in a group the heading names', () => {
    mounted();
    act(openMergeInto);

    expect(namesIn(mergeChoices(), 'radio')).toEqual([
      'Web shop',
      'Orders API',
    ]);
    expect(
      describedBy(screen.getByRole('radio', { name: 'Orders API' })),
    ).toContain('Fulfilment');
    expect(screen.queryAllByRole('checkbox')).toEqual([]);
    expect(document.activeElement).toBe(
      screen.getByRole('radio', { name: 'Web shop' }),
    );
  });

  it('takes one choice, at a click anywhere on its box or Enter, and merges it into the element selected as one undo step', async () => {
    const user = userEvent.setup();
    mounted();
    act(openMergeInto);
    const webShop = screen.getByRole('radio', { name: 'Web shop' });
    const copy = screen.getByRole('radio', { name: 'Orders API' });
    const detail = referencedBy(webShop, 'aria-describedby');
    assert.isNotNull(detail);

    await user.click(detail);
    expect(
      within(mergeChoices()).getAllByRole('radio', { checked: true }),
    ).toEqual([webShop]);
    expect([carriesCheck(webShop), carriesCheck(copy)]).toEqual([true, false]);
    copy.focus();
    await user.keyboard('{Enter}');
    expect(
      within(mergeChoices()).getAllByRole('radio', { checked: true }),
    ).toEqual([copy]);
    expect([carriesCheck(webShop), carriesCheck(copy)]).toEqual([false, true]);
    await user.click(screen.getByRole('button', { name: 'Merge' }));

    expect(mergePicker()).toBeNull();
    expect(placedOn(api)).toEqual(['storefront', 'fulfilment']);
    expect(placedOn(elementId('orders-api-copy'))).toEqual([]);
    expect(modelStore.getState().past).toHaveLength(1);
    expect(modelStore.getState().selection).toEqual([api]);
  });

  it('filters the choices by text typed on one, and keeps the one picked after what matches', async () => {
    const user = userEvent.setup();
    mounted();
    act(openMergeInto);
    await user.click(screen.getByRole('radio', { name: 'Orders API' }));

    await user.keyboard('web');

    expect(document.activeElement).toBe(filterField());
    expect(namesIn(mergeChoices(), 'radio')).toEqual([
      'Web shop',
      'Orders API',
    ]);
    await user.keyboard('{ArrowDown} ');
    await user.keyboard('s');
    expect(namesIn(mergeChoices(), 'radio')).toEqual(['Web shop']);
    expect(
      within(mergeChoices()).getByRole<HTMLInputElement>('radio').checked,
    ).toBe(true);
  });

  it('merges nothing while nothing is picked, and keeps Merge on the Tab path saying why', async () => {
    const user = userEvent.setup();
    mounted();
    act(openMergeInto);

    const merge = screen.getByRole('button', { name: 'Merge' });
    expect(merge.getAttribute('aria-disabled')).toBe('true');
    expect(describedBy(merge)).not.toBe('');
    await user.click(merge);

    expect(mergePicker()).not.toBeNull();
    expect(modelStore.getState().past).toEqual([]);
  });

  it('goes away when another diagram is shown', () => {
    mounted();
    act(openMergeInto);
    expect(mergePicker()).not.toBeNull();

    act(() => {
      dispatch(Action.SelectDiagram({ diagramId: diagramId('fulfilment') }));
    });

    expect(mergePicker()).toBeNull();
    expect(modelStore.getState().present).toBe(copiesModel);
  });

  it('closes on Escape with nothing merged', async () => {
    const user = userEvent.setup();
    mounted();
    act(openMergeInto);
    await user.keyboard(' ');

    await user.keyboard('{Escape}');

    expect(mergePicker()).toBeNull();
    expect(modelStore.getState().present).toBe(copiesModel);
  });
});
