import { saerskrivenYamlCodec } from '@saerskriven/formats';
import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type { ReactElement } from 'react';
import type { Element } from '@saerskriven/model';
import {
  copiesModel,
  copiesModelInput,
  diagramId,
  elementId,
  parsedFixture,
} from '@saerskriven/model/fixtures';
import userEvent from '@testing-library/user-event';
import { Result } from 'effect';
import {
  currentAnnouncement,
  resetAnnouncements,
} from '../canvas/announcements.js';
import { createDiagram } from '../canvas/diagrams.js';
import { placeElement } from '../canvas/edits.js';
import { freshElement } from '../canvas/elements.js';
import { mergeEntries, mergeInto } from '../canvas/merge-into.js';
import { recordedThreat, showThreatEditor } from '../panel/panel.fixtures.js';
import { activeTranslator } from '../messages/locale.js';
import { ElementDetails } from '../panel/element-details.js';
import { RelationshipProperty } from '../panel/element-property-fields.js';
import { Action } from '../store/actions.js';
import { activeDiagram, isDirty } from '../store/selectors.js';
import { FileLifecycle, initialState } from '../store/state.js';
import { dispatch, modelStore } from '../store/store.js';
import {
  firstThreat,
  foreignSource,
  nativeSource,
  processElement,
  recordedModel,
  sampleModel,
  secondThreat,
} from '../store/store.fixtures.js';
import { button } from '../ui/ui.fixtures.js';
import {
  convertible,
  featuresMadeBy,
  keeps,
  notKeptIn,
} from './capabilities.js';
import { SaveOutcome } from './bridge.js';
import { useFileSession } from './file-commands.js';
import { chosenFile, specBridge } from './files.fixtures.js';
import { choose, mounted } from './menu.fixtures.js';
import { NotKept } from './not-kept.js';

const opened = (
  source = foreignSource,
  name = 'model.json',
  model = sampleModel,
) => {
  modelStore.setState(
    {
      ...initialState(model),
      file: FileLifecycle.Opened({ name, source }),
    },
    true,
  );
};

const storefront = diagramId('storefront');
const ordersApi = elementId('orders-api');
const webShop = elementId('web-shop');
const ordersApiCopy = elementId('orders-api-copy');

const threatDragonText = (): string => JSON.stringify(foreignSource.document);

const group = (marker: string): HTMLElement =>
  document.querySelector<HTMLElement>(marker) ?? document.body;

beforeEach(() => {
  modelStore.setState(initialState(sampleModel), true);
});

describe('what the open file keeps', () => {
  it('leaves nothing off with no file or a Saerskriven YAML file', () => {
    expect(notKeptIn(FileLifecycle.NoFile()).size).toBe(0);
    opened(nativeSource, 'model.yaml');
    expect(convertible(modelStore.getState())).toBe(false);
    expect(keeps(modelStore.getState(), 'links')).toBe(true);
  });

  it('leaves off what a Threat Dragon file does not keep, and keeps positions', () => {
    opened();
    const state = modelStore.getState();
    expect(convertible(state)).toBe(true);
    expect(keeps(state, 'links')).toBe(false);
    expect(keeps(state, 'assumptions')).toBe(false);
    expect(keeps(state, 'positions')).toBe(true);
  });

  it('names what is left off beside Convert, and nothing where everything is kept', () => {
    opened();
    const { unmount } = render(<NotKept features={['links', 'positions']} />);
    expect(screen.getByTestId('not-kept').textContent).toContain(
      activeTranslator().t('enums.feature-links'),
    );
    expect(
      screen.getByRole('button', {
        name: activeTranslator().t('commands.label-convert'),
      }),
    ).toBeTruthy();
    unmount();
    opened(nativeSource, 'model.yaml');
    render(<NotKept features={['links']} />);
    expect(screen.queryByTestId('not-kept')).toBeNull();
  });

  it('leaves the links and tags controls off for a Threat Dragon file', () => {
    opened();
    const element = sampleModel.elements.find(
      ({ id }) => id === processElement,
    );
    if (element === undefined) {
      throw new Error('The sample model lost its process.');
    }
    const t = activeTranslator().t;
    const details = (
      <ElementDetails
        element={element}
        held={() => undefined}
        onCommit={() => undefined}
        onRefused={() => () => undefined}
      />
    );
    const addLink = () =>
      screen.queryByRole('button', { name: t('panel.add-link') });
    const { unmount } = render(details);
    expect(addLink()).toBeNull();
    unmount();
    opened(nativeSource, 'model.yaml');
    render(details);
    expect(addLink()).not.toBeNull();
  });

  it('removes the links and tags an element holds in a Threat Dragon file, and adds none, saying why in each group', async () => {
    opened();
    const user = userEvent.setup();
    const process = sampleModel.elements.find(
      ({ id }) => id === processElement,
    );
    if (process === undefined) {
      throw new Error('The sample model lost its process.');
    }
    const t = activeTranslator().t;
    const holding = (element: Element): ReactElement => (
      <ElementDetails
        element={element}
        held={() => undefined}
        onCommit={(change) => {
          rerender(holding({ ...element, ...change }));
        }}
        onRefused={() => () => undefined}
      />
    );
    const { container, rerender } = render(
      holding({
        ...process,
        links: [
          { label: 'Ticket', url: 'https://tickets.test/1' },
          { label: 'Runbook', url: 'https://docs.test/2' },
        ],
        tags: ['pci', 'edge'],
      }),
    );
    const links = (): HTMLElement =>
      container.querySelector<HTMLElement>('[data-links-group]') ??
      document.body;
    const tags = (): HTMLElement =>
      container.querySelector<HTMLElement>('[data-tags-group]') ??
      document.body;

    expect(
      screen.queryByRole('button', { name: t('panel.add-link') }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', {
        name: t('panel.edit-link', { label: 'Ticket' }),
      }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: t('panel.add-tag') }),
    ).toBeNull();
    expect(
      screen.queryByRole('textbox', { name: t('panel.new-tag') }),
    ).toBeNull();
    expect(within(links()).getByTestId('not-kept').textContent).toContain(
      'links',
    );
    expect(within(tags()).getByTestId('not-kept').textContent).toContain(
      'tags',
    );

    await user.click(
      screen.getByRole('button', {
        name: t('panel.remove-link', { label: 'Ticket' }),
      }),
    );
    expect(document.activeElement).toBe(
      screen.getByRole('button', {
        name: t('panel.remove-link', { label: 'Runbook' }),
      }),
    );
    await user.click(
      screen.getByRole('button', {
        name: t('panel.remove-link', { label: 'Runbook' }),
      }),
    );
    expect(links()).not.toBe(document.body);
    expect(document.activeElement).toBe(
      within(links()).getByRole('button', {
        name: 'Convert to a Saerskriven model',
      }),
    );

    await user.click(
      screen.getByRole('button', {
        name: t('panel.remove-tag', { tag: 'pci' }),
      }),
    );
    expect(document.activeElement).toBe(
      screen.getByRole('button', {
        name: t('panel.remove-tag', { tag: 'edge' }),
      }),
    );
    await user.click(
      screen.getByRole('button', {
        name: t('panel.remove-tag', { tag: 'edge' }),
      }),
    );
    expect(document.activeElement).toBe(
      within(tags()).getByRole('button', {
        name: 'Convert to a Saerskriven model',
      }),
    );
    expect(
      screen.queryByRole('textbox', { name: t('panel.new-tag') }),
    ).toBeNull();
  });

  it('removes the links and tags a threat holds in a Threat Dragon file, naming them in their own groups and not above', () => {
    opened();
    const t = activeTranslator().t;
    showThreatEditor({
      threat: {
        ...recordedThreat(firstThreat),
        links: [{ label: 'Ticket', url: 'https://tickets.test/1' }],
        tags: ['pci'],
      },
    });

    expect(
      screen.queryByRole('button', { name: t('panel.add-link') }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: t('panel.add-tag') }),
    ).toBeNull();
    expect(
      screen.getByRole('button', {
        name: t('panel.remove-link', { label: 'Ticket' }),
      }),
    ).toBeDefined();
    expect(
      screen.getByRole('button', {
        name: t('panel.remove-tag', { tag: 'pci' }),
      }),
    ).toBeDefined();
    const [threatLine] = screen.getAllByTestId('not-kept');
    expect(threatLine?.textContent).not.toContain('links');
    expect(threatLine?.textContent).not.toContain('tags');
    expect(
      within(group('[data-links-group]')).getByTestId('not-kept').textContent,
    ).toContain('links');
    expect(
      within(group('[data-tags-group]')).getByTestId('not-kept').textContent,
    ).toContain('tags');
  });

  it('shows a relationship to an element of another diagram under its name, offering it and the diagram on screen alone', async () => {
    const user = userEvent.setup();
    const t = activeTranslator().t;
    const [held, onScreen] = sampleModel.elements.filter(
      ({ kind }) => kind !== 'flow',
    );
    if (held === undefined || onScreen === undefined) {
      throw new Error('The sample model lost its elements.');
    }
    render(
      <RelationshipProperty
        choices={[onScreen]}
        elements={sampleModel.elements}
        elsewhere={new Map()}
        onCommit={() => undefined}
        relationship="contained-elements"
        value={[held.id]}
      />,
    );
    const row = screen.getByRole('combobox', {
      name: t('fields.item-of-contained-elements', { number: 1 }),
    });
    expect(row.textContent).toContain(held.name);

    await user.click(row);
    const offered = screen
      .getAllByRole('option')
      .map(({ textContent }) => textContent ?? '');
    expect(offered).toHaveLength(2);
    expect(offered[0]).toContain(held.name);
    expect(offered[1]).toContain(onScreen.name);
  });

  it('offers to merge only an element on the diagrams of the one kept, and refuses one that would share it', () => {
    opened(foreignSource, 'model.json', copiesModel);
    modelStore.setState({ activeDiagram: storefront, selection: [ordersApi] });
    resetAnnouncements();
    expect(
      mergeEntries(copiesModel, ordersApi, false).map(
        ({ element }) => element.id,
      ),
    ).toEqual([webShop]);
    expect(
      mergeEntries(copiesModel, ordersApi).map(({ element }) => element.id),
    ).toEqual([webShop, ordersApiCopy]);

    expect(mergeInto(ordersApiCopy, ordersApi)).toBe(false);

    expect(modelStore.getState().present).toBe(copiesModel);
    expect(currentAnnouncement().message).toContain(
      activeTranslator().t('enums.feature-shared-elements'),
    );
  });

  it('refuses a merge that shares the element kept, though the merge only takes from that element itself', () => {
    const backend = elementId('backend');
    const nested = parsedFixture({
      ...copiesModelInput,
      elements: copiesModelInput.elements.map((element) => {
        if (element.kind !== 'trust-boundary') {
          return element;
        }
        return element.id === 'backend'
          ? {
              ...element,
              outOfScope: true,
              reasonOutOfScope: 'Run by the warehouse.',
              containedElements: ['orders-api', 'stock', 'backend-copy'],
            }
          : { ...element, containedElements: [] };
      }),
    });
    opened(foreignSource, 'model.json', nested);
    modelStore.setState({ activeDiagram: storefront, selection: [backend] });
    resetAnnouncements();
    expect(
      mergeEntries(nested, backend, false).map(({ element }) => element.id),
    ).toEqual([]);

    expect(mergeInto(elementId('backend-copy'), backend)).toBe(false);

    expect(modelStore.getState().present).toBe(nested);
    expect(currentAnnouncement().message).toContain(
      activeTranslator().t('enums.feature-shared-elements'),
    );
  });

  it('adds a note with no name while the file keeps none, so its save loses nothing', () => {
    opened();
    const before = modelStore.getState().present;
    expect(
      placeElement(freshElement('note', { x: 0, y: 400 }), 'keyboard'),
    ).toBe(true);
    const state = modelStore.getState();
    const note = state.present.elements.find(({ kind }) => kind === 'text');
    expect(note?.name).toBe('');
    expect(featuresMadeBy(state, before, state.present)).toEqual([]);

    opened(nativeSource, 'model.yaml');
    expect(
      placeElement(freshElement('note', { x: 0, y: 400 }), 'keyboard'),
    ).toBe(true);
    expect(
      modelStore.getState().present.elements.find(({ kind }) => kind === 'text')
        ?.name,
    ).toBe(activeTranslator().t('defaults.new-note'));
  });

  it('starts a mitigation on a mitigated threat implemented, as the file reads it back', async () => {
    const user = userEvent.setup();
    const mitigated = {
      ...recordedModel,
      threats: recordedModel.threats.map((threat) =>
        threat.id === secondThreat
          ? { ...threat, status: 'mitigated' as const }
          : threat,
      ),
    };
    opened(foreignSource, 'model.json', mitigated);
    showThreatEditor({ threat: recordedThreat(secondThreat, 'mitigated') });

    await user.click(button('Add mitigation'));
    await user.keyboard('Sign every session token');
    await user.tab();

    const state = modelStore.getState();
    expect(state.present.mitigations.at(-1)).toMatchObject({
      status: 'implemented',
      threats: [secondThreat],
    });
    expect(featuresMadeBy(state, mitigated, state.present)).toEqual([]);
  });

  it('shows a mitigation status the file does not keep, offering it and the one the file reads back', async () => {
    const user = userEvent.setup();
    const verified = {
      ...recordedModel,
      mitigations: recordedModel.mitigations.map((mitigation) => ({
        ...mitigation,
        status: 'verified' as const,
      })),
    };
    opened(foreignSource, 'model.json', verified);
    showThreatEditor({ threat: recordedThreat(firstThreat) });

    const status = screen.getByRole('combobox', {
      name: 'Mitigation 1 status',
    });
    await user.click(status);
    const offered = screen.getAllByRole('option');
    expect(offered).toHaveLength(2);
    await user.click(offered[0] ?? status);

    expect(modelStore.getState().present.mitigations[0]?.status).toBe(
      'proposed',
    );
    expect(
      screen.getByRole('combobox', { name: 'Mitigation 1 status' }),
    ).toBeDefined();
  });

  it('leaves the status off a mitigation holding the one the file reads back', () => {
    opened(foreignSource, 'model.json', recordedModel);
    showThreatEditor({ threat: recordedThreat(firstThreat) });

    expect(
      screen.queryByRole('combobox', { name: 'Mitigation 1 status' }),
    ).toBeNull();
  });

  it('numbers a new diagram while the file numbers its diagrams', () => {
    opened();
    expect(createDiagram()).toBe(true);
    expect(activeDiagram(modelStore.getState())?.id).toMatch(/^\d+$/u);
  });
});

describe('converting to a Saerskriven model', () => {
  it('offers to convert on opening a Threat Dragon file, until dismissed', async () => {
    const bridge = specBridge({
      offers: chosenFile('model.json', threatDragonText()),
    });
    const { result } = renderHook(() => useFileSession(bridge));
    act(() => {
      result.current.commands.open();
    });
    await waitFor(() => {
      expect(result.current.offersConvert).toBe(true);
    });
    act(() => {
      result.current.dismissConvert();
    });
    expect(result.current.offersConvert).toBe(false);
  });

  it('takes the offer away once Save as writes the model as Saerskriven YAML', async () => {
    const bridge = specBridge({
      offers: chosenFile('model.json', threatDragonText()),
      chooses: 'model.yaml',
    });
    const { result } = renderHook(() => useFileSession(bridge));
    act(() => {
      result.current.commands.open();
    });
    await waitFor(() => {
      expect(result.current.offersConvert).toBe(true);
    });

    act(() => {
      result.current.commands.saveAs();
    });

    await waitFor(() => {
      expect(result.current.offersConvert).toBe(false);
    });
    expect(bridge.writes.map(({ name }) => name)).toEqual(['model.yaml']);
    expect(convertible(modelStore.getState())).toBe(false);
  });

  it('draws no offer while the open file keeps everything', async () => {
    const user = userEvent.setup();
    const bridge = specBridge({
      offers: chosenFile('model.json', threatDragonText()),
    });
    mounted(bridge);
    const offer = screen.getByTestId('convert-offer');
    await choose(user, 'Open');
    await waitFor(() => {
      expect(offer.childElementCount).toBeGreaterThan(0);
    });

    act(() => {
      dispatch(Action.Saved({ name: 'model.yaml', source: nativeSource }));
    });

    expect(offer.childElementCount).toBe(0);
    expect(
      screen.queryByRole('button', { name: 'Convert to a Saerskriven model' }),
    ).toBeNull();
  });

  it('converts under the file name as YAML, asks where beside the file, and writes no Threat Dragon file', async () => {
    const bridge = specBridge();
    opened();
    const { result } = renderHook(() => useFileSession(bridge));
    act(() => {
      result.current.commands.convert();
    });
    await waitFor(() => {
      expect(bridge.writes).toHaveLength(1);
    });
    expect(bridge.besides).toEqual([true]);
    expect(bridge.writes[0]?.name).toBe('model.yaml');
    expect(bridge.offered[0]?.[0]?.description).toBe('Saerskriven YAML');
    expect(
      Result.isSuccess(saerskrivenYamlCodec.read(bridge.writes[0]?.text ?? '')),
    ).toBe(true);
    const state = modelStore.getState();
    expect(state.file).toEqual(
      FileLifecycle.Opened({ name: 'model.yaml', source: nativeSource }),
    );
    expect(convertible(state)).toBe(false);
  });

  it('converts a Threat Dragon file saved as .yaml to a name beside it, never its own', async () => {
    const bridge = specBridge();
    opened(foreignSource, 'Model.YAML');
    const { result } = renderHook(() => useFileSession(bridge));
    act(() => {
      result.current.commands.convert();
    });
    await waitFor(() => {
      expect(bridge.writes).toHaveLength(1);
    });
    expect(bridge.writes[0]?.name).toBe('Model.saerskriven.yaml');
  });

  it('stays converted and unsaved, holding no file, when the picker is dismissed', async () => {
    opened();
    const dismissing = specBridge({ save: SaveOutcome.Cancelled() });
    const { result } = renderHook(() => useFileSession(dismissing));
    act(() => {
      result.current.commands.convert();
    });
    await waitFor(() => {
      expect(dismissing.besides).toEqual([true]);
    });
    expect(dismissing.writes).toHaveLength(0);
    expect(dismissing.writesBack()).toBe(false);
    const state = modelStore.getState();
    expect(isDirty(state)).toBe(true);
    expect(state.file).toEqual(
      FileLifecycle.Opened({
        name: 'model.yaml',
        source: { format: 'saerskriven-yaml', document: undefined },
      }),
    );
  });

  it('converts nothing that keeps everything', () => {
    opened(nativeSource, 'model.yaml');
    const before = modelStore.getState();
    dispatch(Action.Converted({ name: 'other.yaml' }));
    expect(modelStore.getState()).toBe(before);
  });
});
