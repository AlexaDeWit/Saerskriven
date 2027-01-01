import { saerskrivenYamlCodec } from '@saerskriven/formats';
import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import {
  copiesModel,
  copiesModelInput,
  diagramId,
  drawnOnto,
  elementId,
  parsedFixture,
  sharedModel,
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
import { duplicateSelected } from '../canvas/clipboard.js';
import { openAddExisting } from '../canvas/add-existing.js';
import { mergeEntries, mergeInto } from '../canvas/merge-into.js';
import { recordedThreat, showThreatEditor } from '../panel/panel.fixtures.js';
import { activeTranslator } from '../messages/locale.js';
import { ElementPropertiesEditor } from '../panel/element-properties.js';
import { Action } from '../store/actions.js';
import { activeDiagram, isDirty } from '../store/selectors.js';
import { FileLifecycle, initialState } from '../store/state.js';
import { dispatch, modelStore } from '../store/store.js';
import {
  firstThreat,
  foreignSource,
  nativeSource,
  newNote,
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

const links = (): HTMLElement => group('[data-links-group]');

const tags = (): HTMLElement => group('[data-tags-group]');

const noteOf = (outOfScope: boolean) =>
  drawnOnto(sampleModel, [
    { ...newNote('note-plan', 'Rollout plan'), outOfScope },
  ]);

const wordsShown = (): (string | null)[] =>
  screen
    .queryAllByRole('button', { name: /^Add /u })
    .map((word) => word.getAttribute('aria-label'));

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

  it('leaves the words for links, tags and assumptions off an element of a Threat Dragon file, naming them in one line', () => {
    opened();
    const { unmount } = render(
      <ElementPropertiesEditor elementId={processElement} />,
    );
    expect(wordsShown()).toEqual(['Add property']);
    const left = screen.getByTestId('not-kept').textContent;
    expect(left).toContain('links');
    expect(left).toContain('tags');
    expect(left).toContain('assumptions');
    unmount();

    opened(nativeSource, 'model.yaml');
    render(<ElementPropertiesEditor elementId={processElement} />);
    expect(wordsShown()).toEqual([
      'Add property',
      'Add assumption',
      'Add link',
      'Add tag',
    ]);
    expect(screen.queryByTestId('not-kept')).toBeNull();
  });

  it('offers no scope for a note of a Threat Dragon file, and takes out what the note holds', async () => {
    const user = userEvent.setup();
    opened(foreignSource, 'model.json', noteOf(false));
    const note = elementId('note-plan');
    const { unmount } = render(<ElementPropertiesEditor elementId={note} />);
    expect(wordsShown()).toEqual([]);
    expect(screen.getByTestId('not-kept').textContent).toContain(
      activeTranslator().t('enums.feature-note-names-and-scope'),
    );
    unmount();

    opened(foreignSource, 'model.json', noteOf(true));
    render(<ElementPropertiesEditor elementId={note} />);
    await user.click(screen.getByRole('combobox', { name: 'Out of scope' }));
    await user.click(screen.getByRole('option', { name: 'No' }));

    expect(
      modelStore.getState().present.elements.find(({ id }) => id === note)
        ?.outOfScope,
    ).toBe(false);
    expect(screen.queryByRole('combobox', { name: 'Out of scope' })).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('group', { name: /^Add to / }),
    );
    expect(wordsShown()).toEqual([]);
  });

  it('removes the links and tags an element holds in a Threat Dragon file, and adds none, saying why in each group', async () => {
    const user = userEvent.setup();
    const t = activeTranslator().t;
    opened(foreignSource, 'model.json', {
      ...sampleModel,
      elements: sampleModel.elements.map((element) =>
        element.id === processElement
          ? {
              ...element,
              links: [
                { label: 'Ticket', url: 'https://tickets.test/1' },
                { label: 'Runbook', url: 'https://docs.test/2' },
              ],
              tags: ['pci', 'edge'],
            }
          : element,
      ),
    });
    render(<ElementPropertiesEditor elementId={processElement} />);

    expect(wordsShown()).toEqual(['Add property']);
    expect(
      within(links()).queryByRole('button', { name: t('panel.add-link') }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', {
        name: t('panel.edit-link', { label: 'Ticket' }),
      }),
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
    const foot = screen.getAllByTestId('not-kept').at(-1)?.textContent;
    expect(foot).toContain('assumptions');
    expect(foot).not.toContain('links');
    expect(foot).not.toContain('tags');

    await user.click(button(t('panel.remove-link', { label: 'Ticket' })));
    expect(document.activeElement).toBe(
      button(t('panel.remove-link', { label: 'Runbook' })),
    );
    await user.click(button(t('panel.remove-link', { label: 'Runbook' })));
    expect(links()).not.toBe(document.body);
    expect(document.activeElement).toBe(
      within(links()).getByRole('button', {
        name: 'Convert to a Saerskriven model',
      }),
    );

    await user.click(button(t('panel.remove-tag', { tag: 'pci' })));
    expect(document.activeElement).toBe(
      button(t('panel.remove-tag', { tag: 'edge' })),
    );
    await user.click(button(t('panel.remove-tag', { tag: 'edge' })));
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
    const threatLine = screen.getAllByTestId('not-kept').at(-1);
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
    const zone = elementId('payments-zone');
    const contained = () =>
      modelStore.getState().present.elements.find(({ id }) => id === zone);
    opened(foreignSource, 'model.json', sharedModel);
    modelStore.setState({ activeDiagram: diagramId('overview') });
    render(<ElementPropertiesEditor elementId={zone} />);
    expect(screen.getByTestId('not-kept').textContent).toContain(
      activeTranslator().t('enums.feature-cross-diagram-relationships'),
    );

    await user.click(
      screen.getByRole('button', {
        name: /^Contained elements .*Card vault/u,
      }),
    );
    const list = within(
      screen.getByRole('list', { name: 'Contained elements' }),
    );
    const names = () =>
      list
        .getAllByText(/./u, { selector: '[data-option-label]' })
        .map(({ textContent }) => textContent);
    const offered = names();
    expect(offered).toHaveLength(8);
    expect(offered[0]).toContain('Card vault');
    expect(offered.join()).toContain('Web app');
    expect(offered.join()).not.toContain('Fraud check');

    const stray = list.getByRole('button', { name: 'Card vault Payments' });
    await user.click(stray);
    expect(contained()).toHaveProperty('containedElements', ['payments-api']);
    expect(names()).toEqual(offered);
    expect(document.activeElement).toBe(stray);

    await user.click(stray);
    expect(contained()).toHaveProperty('containedElements', [
      'payments-api',
      'card-vault',
    ]);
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
    expect(currentAnnouncement().line).toContain(
      activeTranslator().t('enums.feature-shared-elements'),
    );
  });

  it('draws a line saying why Add existing element and a duplicate add nothing', () => {
    opened(foreignSource, 'model.json', copiesModel);
    modelStore.setState({ activeDiagram: storefront, selection: [] });
    openAddExisting();
    expect(currentAnnouncement().line).toContain(
      activeTranslator().t('enums.feature-shared-elements'),
    );

    const accented = parsedFixture({
      ...copiesModelInput,
      diagrams: copiesModelInput.diagrams.map((diagram) => ({
        ...diagram,
        placements: diagram.placements.map((placed) =>
          placed.element === 'orders-api'
            ? { ...placed, accent: 's2' as const }
            : placed,
        ),
      })),
    });
    opened(foreignSource, 'model.json', accented);
    modelStore.setState({ activeDiagram: storefront, selection: [ordersApi] });
    duplicateSelected();

    expect(modelStore.getState().present).toBe(accented);
    expect(currentAnnouncement().line).toContain(
      activeTranslator().t('enums.feature-accents'),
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
    await user.keyboard('Sign every session token{Enter}');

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
      dispatch(
        Action.Saved({
          model: modelStore.getState().present,
          name: 'model.yaml',
          source: nativeSource,
        }),
      );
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
