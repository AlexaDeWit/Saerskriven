import { writtenSaerskrivenYamlVersion } from '@saerskriven/formats';
import { brotliUnbuilt } from '@saerskriven/formats/fixtures';
import { emptyModel } from '@saerskriven/model';
import { diagramId } from '@saerskriven/model/fixtures';
import { PdfFailure } from '@saerskriven/render/pdf';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Result } from 'effect';
import { Action } from '../store/actions.js';
import { elementById, isDirty } from '../store/selectors.js';
import {
  FileLifecycle,
  initialState,
  nameOf,
  placeholderModel,
} from '../store/state.js';
import { dispatch, modelStore } from '../store/store.js';
import {
  actorElement,
  mainDiagram,
  nativeSource,
  newNote,
  otherElement,
  recordedModel,
  sampleModel,
  twoDiagramModel,
} from '../store/store.fixtures.js';
import { SaveOutcome, type ChosenFile } from './bridge.js';
import {
  brokenThreatDragonText,
  chosenFile,
  edit,
  fragmentOf,
  heldInRecovery,
  paste,
  sampleNativeText,
  specBridge,
  specLinks,
  specRenders,
  startUnread,
  storedSession,
  unreadSessions,
  vendoredFile,
} from './files.fixtures.js';
import { activeTranslator, chooseLanguage } from '../messages/locale.js';
import { inLocale } from '../messages/messages.fixtures.js';
import { toggleModelPanel } from '../panel/panel-focus.js';
import { ThreatOverlay } from '../panel/threat-overlay.js';
import { resetThreatRegister } from '../panel/threat-register-state.js';
import { ThreatRegister } from '../panel/threat-register.js';
import { threatsTab } from '../ui/ui.fixtures.js';
import {
  Menu,
  burger,
  choose,
  item,
  mounted,
  openMenu,
  type User,
} from './menu.fixtures.js';
import { recordingClipboard } from '../canvas/canvas.fixtures.js';

const openExportMenu = async (user: User): Promise<void> => {
  await openMenu(user);
  await user.hover(item('Export'));
  await screen.findByRole('menuitem', { name: 'Diagram as SVG' });
};

const state = (): string => screen.getByTestId('file-state').textContent ?? '';

const shown = async (user: User): Promise<string> => {
  await openMenu(user);
  return state();
};

const reportEntries = (): readonly Element[] => [
  ...screen.getByTestId('loss-report').querySelectorAll('li'),
];

const reportLists = (): readonly Element[] => [
  ...screen.getByTestId('loss-report').querySelectorAll('ul'),
];

const reportHeadings = (): readonly (string | null | undefined)[] =>
  reportLists().map((list) => list.previousElementSibling?.textContent);

const textsIn = (nodes: readonly Node[]): readonly (string | null)[] =>
  nodes
    .filter((node) => node instanceof Element)
    .flatMap((node) => [node, ...node.querySelectorAll('*')])
    .filter((element) => element.matches('p, li'))
    .map(({ textContent }) => textContent);

const reportGainsOver = async (
  step: () => Promise<void>,
): Promise<readonly Node[]> => {
  const gained: Node[] = [];
  const keep = (records: readonly MutationRecord[]): void => {
    gained.push(...records.flatMap(({ addedNodes }) => [...addedNodes]));
  };
  const observer = new MutationObserver(keep);
  observer.observe(screen.getByTestId('loss-report'), {
    childList: true,
    subtree: true,
  });
  await step();
  keep(observer.takeRecords());
  observer.disconnect();
  return gained;
};

const readOnlyFiles = [
  { path: 'otm/example.json', format: 'OTM' },
  { path: 'tmbom/example.json', format: 'TM-BOM' },
] as const;

const receive = (file: ChosenFile): void => {
  fireEvent.change(screen.getByTestId('file-input'), {
    target: { files: [file] },
  });
};

const receiveReadOnly = async ({
  path,
  format,
}: (typeof readOnlyFiles)[number]): Promise<void> => {
  receive(vendoredFile(path));
  await waitFor(() => {
    expect(screen.getByTestId('loss-report').textContent).toContain(
      inLocale('en-CA')('reports.opened-read-only', { format }),
    );
  });
};

const asked = (): boolean =>
  !globalThis.dispatchEvent(new Event('beforeunload', { cancelable: true }));

const withUndeclaredKeys = async (): Promise<string> =>
  (await vendoredFile('threat-dragon/feature-complete.json').text())
    .replace(
      '"version"',
      '"unknownRoot": "nothing declares this",\n  "version"',
    )
    .replace('"detail": {', '"detail": {\n    "unknownDetail": "nor this",');

beforeEach(() => {
  modelStore.setState(initialState(sampleModel), true);
});

afterEach(() => {
  act(() => {
    chooseLanguage('en-CA');
  });
  globalThis.localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('what the menu offers', () => {
  it('holds the file commands, edit commands and project link', async () => {
    const user = userEvent.setup();
    mounted(specBridge());

    await openMenu(user);

    const items = screen.getAllByRole('menuitem');
    for (const name of [
      'Copy',
      'Cut',
      'Paste',
      'Reset zoom to 100%',
      'Duplicate',
      'Position and size',
      'Change flow source',
      'Change flow target',
      'Focus threats',
      'Delete selection',
    ]) {
      expect(screen.queryByRole('menuitem', { name })).toBeNull();
    }
    for (const name of [
      'Open',
      'Save',
      'Save as',
      'Export',
      'Share as link',
      'Share diagram as link',
      'New model',
    ]) {
      expect(item(name)).toBeDefined();
    }
    expect(screen.queryByRole('menuitem', { name: 'Import' })).toBeNull();
    expect(items.filter((entry) => entry.hasAttribute('href'))).toHaveLength(1);
    const submenus = items.filter(
      (entry) => entry.getAttribute('aria-haspopup') === 'menu',
    );
    expect(submenus).toHaveLength(4);
    for (const submenu of submenus) {
      expect(submenu.querySelector('svg')?.getAttribute('aria-hidden')).toBe(
        'true',
      );
    }
  });

  it('links to the source in a new tab with a popout icon', async () => {
    const user = userEvent.setup();
    mounted(specBridge());

    await openMenu(user);

    const source = item('View source on GitHub');
    expect(source.getAttribute('href')).toBe(
      'https://github.com/AlexaDeWit/Saerskriven',
    );
    expect(source.getAttribute('target')).toBe('_blank');
    expect(source.getAttribute('rel')).toBe('noopener noreferrer');
    expect(source.querySelector('svg')?.getAttribute('aria-hidden')).toBe(
      'true',
    );
  });

  it('opens every projection from one Export item', async () => {
    const user = userEvent.setup();
    mounted(specBridge());

    await openExportMenu(user);

    expect(
      screen.getAllByRole('menuitem').map((entry) => entry.textContent),
    ).toContain('Diagram as SVG');
    for (const name of [
      'Diagram as PNG',
      'Threats as Markdown',
      'Model as Markdown',
      'Model as Typst',
      'Model as PDF',
    ]) {
      expect(item(name)).toBeDefined();
    }
  });

  it('offers one SVG entry for the open diagram when the model has several', async () => {
    const user = userEvent.setup();
    modelStore.setState(
      initialState({
        ...sampleModel,
        diagrams: [
          sampleModel.diagrams[0],
          {
            id: diagramId('diagram-other'),
            title: 'Other diagram',
            placements: [],
          },
        ],
      }),
      true,
    );
    mounted(specBridge());

    await openMenu(user);
    await user.hover(item('Export'));

    expect(
      await screen.findAllByRole('menuitem', { name: /^Diagram as SVG/u }),
    ).toHaveLength(1);
  });

  it.each(['Diagram as SVG', 'Diagram as PNG'])(
    'disables %s when the model holds no diagram',
    async (name) => {
      const user = userEvent.setup();
      modelStore.setState(initialState(emptyModel), true);
      mounted(specBridge());

      await openExportMenu(user);

      expect(item(name).getAttribute('data-disabled')).not.toBeNull();
    },
  );

  it('announces a PDF compile refusal and writes no file', async () => {
    const user = userEvent.setup();
    const bridge = specBridge();
    mounted(
      bridge,
      specRenders({
        compile: () =>
          Promise.resolve(
            Result.fail(
              PdfFailure.Refused({ sentences: ['unknown function: nope'] }),
            ),
          ),
      }),
      'pdf',
    );

    await waitFor(() => {
      expect(screen.getByTestId('export-report').textContent).toContain(
        'unknown function: nope',
      );
    });
    expect(bridge.writes).toEqual([]);

    await user.click(
      screen.getByRole('button', { name: 'Dismiss export report' }),
    );
    expect(screen.queryByTestId('export-report')).toBeNull();
  });

  it('explains each Markdown export on hover and keyboard focus', async () => {
    const user = userEvent.setup();
    mounted(specBridge());
    await openExportMenu(user);
    expect(screen.queryByRole('menuitemcheckbox')).toBeNull();
    const threats = item('Threats as Markdown');
    await user.hover(threats);
    expect((await screen.findByRole('tooltip')).textContent).toBe(
      activeTranslator().t('menu.markdown-register-description'),
    );
    await user.unhover(threats);
    await waitFor(() => {
      expect(screen.queryByRole('tooltip')).toBeNull();
    });
    act(() => {
      item('Model as Markdown').focus();
    });
    expect((await screen.findByRole('tooltip')).textContent).toBe(
      activeTranslator().t('menu.markdown-complete-description'),
    );
  });

  it('keeps the shortcut out of an item name, and names the binding as ARIA asks', async () => {
    const user = userEvent.setup();
    mounted(specBridge());

    await openMenu(user);

    expect(item('Save').getAttribute('aria-keyshortcuts')).toBe('Control+S');
    expect(item('Threat register').getAttribute('aria-keyshortcuts')).toBe('R');

    await user.hover(item('Export'));
    expect(
      (
        await screen.findByRole('menuitem', { name: 'Threats as Markdown' })
      ).getAttribute('aria-keyshortcuts'),
    ).toBeNull();
  });

  it('marks unsaved work on the button, in words as well as with the dot', async () => {
    const user = userEvent.setup();
    mounted(specBridge());

    expect(burger().getAttribute('aria-label')).toBe('Menu');

    edit();

    expect(burger().getAttribute('aria-label')).toBe('Menu, unsaved changes');

    expect(await shown(user)).toContain('Saerskriven YAML');
  });

  it('offers a history move only once there is one to make', async () => {
    const user = userEvent.setup();
    mounted(specBridge());

    await openMenu(user);

    expect(item('Undo').getAttribute('data-disabled')).not.toBeNull();

    edit();

    expect(item('Undo').getAttribute('data-disabled')).toBeNull();
    expect(item('Redo').getAttribute('data-disabled')).not.toBeNull();

    await choose(user, 'Undo');
    await openMenu(user);

    expect(item('Redo').getAttribute('data-disabled')).toBeNull();
  });
});

describe('what the studio says about the file', () => {
  it('offers a command on the selection only once there is one', async () => {
    const user = userEvent.setup();
    mounted(specBridge());

    await openMenu(user);
    expect(
      item('Rename selection').getAttribute('data-disabled'),
    ).not.toBeNull();

    act(() => {
      dispatch(Action.Select({ elementIds: [actorElement] }));
    });

    expect(item('Rename selection').getAttribute('data-disabled')).toBeNull();
  });

  it('offers Add existing element only while the diagram on screen leaves an element of the model off', async () => {
    const user = userEvent.setup();
    mounted(specBridge());

    await openMenu(user);
    expect(
      item('Add existing element').getAttribute('data-disabled'),
    ).not.toBeNull();

    act(() => {
      modelStore.setState(initialState(twoDiagramModel), true);
    });

    expect(
      item('Add existing element').getAttribute('data-disabled'),
    ).toBeNull();
    expect(item('Add existing element').getAttribute('aria-keyshortcuts')).toBe(
      'E',
    );
  });

  it('says nothing under the card at the edit that moves a Saerskriven YAML file to version 3', () => {
    modelStore.setState(
      {
        ...initialState(twoDiagramModel),
        file: FileLifecycle.Opened({ name: 'two.yaml', source: nativeSource }),
      },
      true,
    );
    mounted(specBridge());

    act(() => {
      dispatch(
        Action.MergeElements({ elementId: otherElement, intoId: actorElement }),
      );
    });

    expect(writtenSaerskrivenYamlVersion(modelStore.getState().present)).toBe(
      3,
    );
    expect(screen.getByTestId('loss-report').children).toHaveLength(0);
  });

  it('offers Merge an element into this one only while the one element selected has another of its kind, and gives it no shortcut', async () => {
    const user = userEvent.setup();
    mounted(specBridge());
    act(() => {
      dispatch(Action.Select({ elementIds: [actorElement] }));
    });

    await openMenu(user);
    expect(
      item('Merge an element into this one').getAttribute('data-disabled'),
    ).not.toBeNull();

    act(() => {
      modelStore.setState(
        { ...initialState(twoDiagramModel), selection: [actorElement] },
        true,
      );
    });

    expect(
      item('Merge an element into this one').getAttribute('data-disabled'),
    ).toBeNull();
    expect(
      item('Merge an element into this one').getAttribute('aria-keyshortcuts'),
    ).toBeNull();
  });

  it('offers no rename over a text note, which draws prose rather than a name', async () => {
    const user = userEvent.setup();
    const note = newNote('text-note', 'The studio opens on this model.');
    mounted(specBridge());
    act(() => {
      dispatch(
        Action.AddElement({
          diagramId: mainDiagram,
          element: note,
          decimals: undefined,
        }),
      );
      dispatch(Action.Select({ elementIds: [note.id] }));
    });
    expect(elementById(modelStore.getState(), note.id)?.kind).toBe('text');

    await openMenu(user);

    expect(
      item('Rename selection').getAttribute('data-disabled'),
    ).not.toBeNull();
  });

  it('opens the name of the selection in a field, from the menu', async () => {
    const user = userEvent.setup();
    mounted(specBridge());
    act(() => {
      dispatch(Action.Select({ elementIds: [actorElement] }));
    });

    await choose(user, 'Rename selection');

    expect(modelStore.getState().inlineEditor).toEqual({
      kind: 'name',
      elementId: actorElement,
    });
  });

  it('offers the register as the only global threat entrypoint', async () => {
    const user = userEvent.setup();
    mounted(specBridge());
    await openMenu(user);

    expect(screen.queryByRole('menuitem', { name: 'Model' })).toBeNull();
    expect(
      screen.getByRole('menuitem', { name: /Threat register/u }),
    ).toBeDefined();
  });

  it('leaves focus on the Threats tab that Model took before the closed menu returned focus to its button', async () => {
    const user = userEvent.setup();
    render(
      <>
        <Menu bridge={specBridge()} />
        <ThreatOverlay />
      </>,
    );
    await openMenu(user);

    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    act(() => {
      toggleModelPanel();
    });
    const tab = threatsTab();
    expect(document.activeElement).toBe(tab);
    await act(async () => {
      await new Promise((settled) => {
        setTimeout(settled, 10);
      });
    });

    expect(document.activeElement).toBe(tab);
  });

  it('opens the threat register from the View group with focus on its first row as the menu closes', async () => {
    const user = userEvent.setup();
    resetThreatRegister();
    render(
      <>
        <Menu bridge={specBridge()} />
        <ThreatRegister cover={0} />
      </>,
    );

    await choose(user, 'Threat register');

    const register = screen.getByRole('region', { name: 'Threat register' });
    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBeNull();
      expect(document.activeElement).toBe(
        within(register).getByRole('button', { name: /A reader edits/u }),
      );
    });
    resetThreatRegister();
  });

  it('guards the tab only after the latest recovery write fails', () => {
    mounted(specBridge());

    expect(asked()).toBe(false);

    edit();

    expect(asked()).toBe(false);

    const setItem = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementationOnce(() => {
        throw new DOMException('Quota reached', 'QuotaExceededError');
      });
    act(() => {
      dispatch(
        Action.RenameElement({
          elementId: actorElement,
          name: 'Changed once',
        }),
      );
    });

    expect(asked()).toBe(true);
    expect(screen.getByTestId('failure-notice').textContent).toContain(
      'Quota reached',
    );

    setItem.mockRestore();
    act(() => {
      dispatch(
        Action.RenameElement({
          elementId: actorElement,
          name: 'Changed again',
        }),
      );
    });

    expect(asked()).toBe(false);
  });
});

describe('opening', () => {
  it('puts the model a file carries into the store', async () => {
    const user = userEvent.setup();
    mounted(specBridge({ offers: chosenFile('model.yaml', sampleNativeText) }));

    await choose(user, 'Open');

    await waitFor(() => {
      expect(nameOf(modelStore.getState().file)).toBe('model.yaml');
    });
    expect(await shown(user)).toContain('model.yaml');
  });

  it('asks in the menu before losing changes that are in no file', async () => {
    const user = userEvent.setup();
    mounted(specBridge({ offers: chosenFile('model.yaml', sampleNativeText) }));
    edit();

    await choose(user, 'Open');

    expect(item('Discard changes and open')).toBeDefined();
    expect(modelStore.getState().file._tag).toBe('NoFile');
    expect(isDirty(modelStore.getState())).toBe(true);

    await user.click(item('Cancel'));

    await openMenu(user);
    expect(item('Open')).toBeDefined();
  });

  it('opens on the second step, dropping the changes it warned about', async () => {
    const user = userEvent.setup();
    mounted(specBridge({ offers: chosenFile('model.yaml', sampleNativeText) }));
    edit();

    await choose(user, 'Open');
    await user.click(item('Discard changes and open'));

    await waitFor(() => {
      expect(nameOf(modelStore.getState().file)).toBe('model.yaml');
    });
    expect(isDirty(modelStore.getState())).toBe(false);
  });

  it('opens the menu on the open question when the chord asks', async () => {
    const user = userEvent.setup();
    mounted(specBridge());
    edit();

    await user.keyboard('{Control>}O{/Control}');

    expect(
      await screen.findByRole('menuitem', {
        name: 'Discard changes and open',
      }),
    ).toBeDefined();
  });

  it('takes the open question back when the menu is dismissed', async () => {
    const user = userEvent.setup();
    mounted(specBridge());
    edit();

    await choose(user, 'Open');
    await user.keyboard('{Escape}');

    await openMenu(user);
    expect(item('Open')).toBeDefined();
  });

  it('surfaces what the codec refused, with the paths it carries, rather than stopping', async () => {
    const user = userEvent.setup();
    mounted(
      specBridge({
        offers: chosenFile('broken.json', brokenThreatDragonText),
      }),
    );

    await choose(user, 'Open');

    await waitFor(() => {
      expect(screen.getByTestId('failure-notice').textContent).toContain(
        'broken.json',
      );
    });
    expect(screen.getByTestId('failure-notice').textContent).toContain(
      'detail.diagrams.0',
    );
  });

  it('opens the file its own input produced', async () => {
    const user = userEvent.setup();
    mounted(specBridge());

    receive(chosenFile('model.yaml', sampleNativeText));
    await openMenu(user);

    await waitFor(() => {
      expect(state()).toContain('model.yaml');
    });
  });

  it('says what the read dropped, which no later save can report', async () => {
    const user = userEvent.setup();
    const bridge = specBridge({
      offers: chosenFile('feature-complete.json', await withUndeclaredKeys()),
    });
    mounted(bridge);

    await choose(user, 'Open');

    await waitFor(() => {
      expect(reportEntries().length > 0).toBe(true);
    });
    const entries = reportEntries().map((entry) => entry.textContent);
    const card = modelStore
      .getState()
      .present.threats.find(({ id }) => id === 'threat-card');
    const t = inLocale('en-CA');
    expect(reportHeadings()).toEqual([t('reports.opened')]);
    expect(entries).toHaveLength(3);
    expect(entries[0]).toContain('unknownRoot');
    expect(entries[1]).toContain('detail.unknownDetail');
    expect(entries[2]).toBe(
      t('divergence.kept', {
        line: t('divergence.line', {
          subject: t('divergence.subject-threat', {
            number: card?.number ?? 0,
            title: card?.title ?? '',
          }),
          detail: t('divergence.threat-category-eop-suit'),
        }),
      }),
    );

    await choose(user, 'Save');

    await waitFor(() => {
      expect(bridge.writes).toHaveLength(1);
    });
    expect(bridge.writes[0].text).not.toContain('unknownRoot');
    expect(reportEntries()).toEqual([]);
  });

  it.each(readOnlyFiles)(
    'opens $path as a new model under a notice naming $format',
    async ({ path, format }) => {
      const user = userEvent.setup();
      mounted(specBridge({ offers: vendoredFile(path) }));

      await choose(user, 'Open');

      await waitFor(() => {
        expect(screen.getByTestId('loss-report').textContent).toContain(
          inLocale('en-CA')('reports.opened-read-only', { format }),
        );
      });
      expect(nameOf(modelStore.getState().file)).toBe('example.yaml');
      expect(isDirty(modelStore.getState())).toBe(true);
    },
  );

  it.each([
    {
      path: 'otm/example.json',
      conversion: 'divergence.otm-components-as-processes',
    },
    {
      path: 'tmbom/example.json',
      conversion: 'divergence.tmbom-flow-fields-as-prose',
    },
  ] as const)(
    'lists what $path converted under a heading of its own, ahead of what the studio does not show',
    async ({ path, conversion }) => {
      const user = userEvent.setup();
      mounted(specBridge({ offers: vendoredFile(path) }));

      await choose(user, 'Open');

      await waitFor(() => {
        expect(reportEntries().length > 0).toBe(true);
      });
      const t = inLocale('en-CA');
      const [converted, notShown] = reportLists();
      expect(reportHeadings()).toEqual([
        t('reports.converted'),
        t('reports.opened'),
      ]);
      expect(
        [...converted.querySelectorAll('li')].map((entry) => entry.textContent),
      ).toContain(t(conversion));
      expect(notShown.textContent).not.toContain(t(conversion));
    },
  );

  it('draws the report of each file opened in a row as new nodes, once: its notice, then each heading over its lines', async () => {
    mounted(specBridge());
    const t = inLocale('en-CA');

    for (const file of readOnlyFiles) {
      const gained = await reportGainsOver(() => receiveReadOnly(file));

      expect(reportHeadings()).toEqual([
        t('reports.converted'),
        t('reports.opened'),
      ]);
      expect(textsIn(gained)).toEqual(
        textsIn([screen.getByTestId('loss-report')]),
      );
    }
  });

  it('draws the report of the same file opened twice in a row as new nodes the second time too', async () => {
    mounted(specBridge());
    const [file] = readOnlyFiles;
    await receiveReadOnly(file);
    const region = screen.getByTestId('loss-report');
    const standing = region.firstElementChild;

    const gained = await reportGainsOver(async () => {
      receive(vendoredFile(file.path));
      await waitFor(() => {
        expect(region.firstElementChild).not.toBe(standing);
      });
    });

    expect(textsIn(gained)).toEqual(textsIn([region]));
  });

  it('keeps focus on Dismiss while the next file replaces the report over it', async () => {
    mounted(specBridge());
    const [first, second] = readOnlyFiles;
    await receiveReadOnly(first);
    const dismiss = screen.getByRole('button', {
      name: inLocale('en-CA')('reports.dismiss-report'),
    });
    dismiss.focus();

    await receiveReadOnly(second);

    expect(document.activeElement).toBe(dismiss);
  });

  it('opens a format Saerskriven writes under no new-model notice', async () => {
    const user = userEvent.setup();
    mounted(
      specBridge({
        offers: chosenFile('feature-complete.json', await withUndeclaredKeys()),
      }),
    );

    await choose(user, 'Open');

    await waitFor(() => {
      expect(reportEntries().length > 0).toBe(true);
    });
    const t = inLocale('en-CA');
    for (const format of ['OTM', 'TM-BOM', 'Threat Dragon JSON']) {
      expect(screen.getByTestId('loss-report').textContent).not.toContain(
        t('reports.opened-read-only', { format }),
      );
    }
  });

  it('re-words a standing report when the language changes', async () => {
    const user = userEvent.setup();
    const bridge = specBridge({
      offers: chosenFile('feature-complete.json', await withUndeclaredKeys()),
    });
    mounted(bridge);

    await choose(user, 'Open');

    await waitFor(() => {
      expect(reportEntries().length > 0).toBe(true);
    });
    const english = reportEntries().map((entry) => entry.textContent);

    act(() => {
      chooseLanguage('sv');
    });

    const swedish = reportEntries().map((entry) => entry.textContent);
    expect(swedish).toHaveLength(english.length);
    expect(swedish).not.toEqual(english);
    expect(swedish[0]).toContain('unknownRoot');
  });

  it('changes nothing when the picker is dismissed', async () => {
    const user = userEvent.setup();
    mounted(specBridge());

    await choose(user, 'Open');

    expect(modelStore.getState().file._tag).toBe('NoFile');
    expect(isDirty(modelStore.getState())).toBe(false);
    expect(screen.getByTestId('failure-notice').textContent).toBe('');
    expect(reportEntries()).toEqual([]);
  });

  it('leaves the report standing, saying none of it again, when the next open is refused, nothing having crossed', async () => {
    const user = userEvent.setup();
    mounted(
      specBridge({
        offers: chosenFile('feature-complete.json', await withUndeclaredKeys()),
      }),
    );
    await choose(user, 'Open');
    await waitFor(() => {
      expect(reportEntries().length > 0).toBe(true);
    });

    const gained = await reportGainsOver(async () => {
      receive(chosenFile('notes.txt', 'no threat model here'));
      await waitFor(() => {
        expect(screen.getByTestId('failure-notice').textContent).toContain(
          'notes.txt',
        );
      });
    });

    expect(textsIn(gained)).toEqual([]);
    expect(reportEntries().length > 0).toBe(true);
  });

  it('opens through its own file input where the bridge has no picker', async () => {
    const user = userEvent.setup();
    const clicks = vi.spyOn(HTMLInputElement.prototype, 'click');
    mounted(specBridge({ picker: false }));

    await choose(user, 'Open');

    await waitFor(() => {
      expect(clicks).toHaveBeenCalledTimes(1);
    });
  });
});

describe('saving', () => {
  it('writes the model through the codec and marks it saved', async () => {
    const user = userEvent.setup();
    const bridge = specBridge({ picker: false });
    mounted(bridge);
    edit();

    await choose(user, 'Save');

    await waitFor(() => {
      expect(isDirty(modelStore.getState())).toBe(false);
    });
    expect(bridge.writes).toHaveLength(1);
    expect(bridge.writes[0].name).toBe('threat-model.yaml');
    expect(bridge.writes[0].elsewhere).toBe(false);
    expect(bridge.writes[0].text).toContain('formatVersion');
  });

  it('places the file in its own format, through the picker the platform offers', async () => {
    const user = userEvent.setup();
    const bridge = specBridge();
    mounted(bridge);

    await choose(user, 'Save as');

    await waitFor(() => {
      expect(bridge.writes).toHaveLength(1);
    });
    expect(bridge.writes[0].name).toBe('threat-model.yaml');
    expect(bridge.writes[0].elsewhere).toBe(true);
    expect(await shown(user)).toContain('threat-model.yaml');
    expect(isDirty(modelStore.getState())).toBe(false);
  });

  it('asks the format in the menu where the platform has no picker, and takes the question back', async () => {
    const user = userEvent.setup();
    const bridge = specBridge({ picker: false });
    mounted(bridge);

    await choose(user, 'Save as');

    await screen.findByRole('menuitem', { name: 'Save as Saerskriven YAML' });
    expect(item('Save as Saerskriven YAML')).toBeDefined();
    expect(item('Save as Threat Dragon JSON')).toBeDefined();
    expect(item('Export')).toBeDefined();
    expect(item('View source on GitHub')).toBeDefined();
    expect(bridge.writes).toEqual([]);

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBe(null);
    });
    await openMenu(user);

    expect(item('Save as')).toBeDefined();
  });

  it('writes the current format from the fallback menu', async () => {
    const user = userEvent.setup();
    const bridge = specBridge({ picker: false });
    mounted(bridge);

    await choose(user, 'Save as');
    await user.click(item('Save as Saerskriven YAML'));

    await waitFor(() => {
      expect(bridge.writes[0]?.name).toBe('threat-model.yaml');
    });
  });

  it('says nothing of a save whose divergences lose nothing a person reads', async () => {
    const user = userEvent.setup();
    const bridge = specBridge({ picker: false });
    mounted(bridge);

    await choose(user, 'Save as');
    await screen.findByRole('menuitem', { name: 'Save as Threat Dragon JSON' });
    await user.click(item('Save as Threat Dragon JSON'));

    await waitFor(() => {
      expect(bridge.writes).toHaveLength(1);
    });
    expect(reportEntries()).toEqual([]);
  });

  it('reports what the format it was asked for could not hold, and puts the report away again', async () => {
    const user = userEvent.setup();
    const bridge = specBridge({ picker: false });
    modelStore.setState(initialState(recordedModel), true);
    mounted(bridge);

    await choose(user, 'Save as');
    await screen.findByRole('menuitem', { name: 'Save as Threat Dragon JSON' });
    await user.click(item('Save as Threat Dragon JSON'));

    await waitFor(() => {
      expect(reportEntries().length > 0).toBe(true);
    });
    expect(bridge.writes[0].name).toBe('threat-model.json');
    expect(bridge.writes[0].elsewhere).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Dismiss report' }));

    expect(reportEntries()).toEqual([]);
  });

  it('says nothing of a save the person dismissed', async () => {
    const user = userEvent.setup();
    mounted(specBridge({ save: SaveOutcome.Cancelled() }));
    edit();

    await choose(user, 'Save');

    await waitFor(() => {
      expect(isDirty(modelStore.getState())).toBe(true);
    });
    expect(reportEntries()).toEqual([]);
  });
});

describe('closing', () => {
  it('closes at once while there is nothing to lose', async () => {
    const user = userEvent.setup();
    mounted(specBridge({ offers: chosenFile('model.yaml', sampleNativeText) }));
    await choose(user, 'Open');
    await waitFor(() => {
      expect(nameOf(modelStore.getState().file)).toBe('model.yaml');
    });

    await choose(user, 'New model');

    expect(modelStore.getState().present).toBe(placeholderModel);
    expect(modelStore.getState().file._tag).toBe('NoFile');
    expect(isDirty(modelStore.getState())).toBe(false);
  });

  it('asks in the menu rather than in a dialog, and puts it away when the file is kept', async () => {
    const user = userEvent.setup();
    const bridge = specBridge();
    mounted(bridge);
    edit();

    await choose(user, 'New model');

    expect(item('Discard changes and create new model')).toBeDefined();

    await user.click(item('Cancel'));

    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBe(null);
    });
    expect(isDirty(modelStore.getState())).toBe(true);
    expect(bridge.releases.count).toBe(0);

    await openMenu(user);

    expect(item('New model')).toBeDefined();
  });

  it('closes on the second step, dropping the changes it warned about', async () => {
    const user = userEvent.setup();
    mounted(specBridge());
    edit();

    await choose(user, 'New model');
    await user.click(item('Discard changes and create new model'));

    expect(modelStore.getState().present).toBe(placeholderModel);
    expect(modelStore.getState().file._tag).toBe('NoFile');
    expect(isDirty(modelStore.getState())).toBe(false);
  });

  it('keeps the session and handle until recovery clears', async () => {
    const user = userEvent.setup();
    const bridge = specBridge();
    mounted(bridge);
    edit();
    await choose(user, 'New model');
    const removeItem = vi
      .spyOn(Storage.prototype, 'removeItem')
      .mockImplementationOnce(() => {
        throw new Error('Clear failed.');
      });

    await user.click(item('Discard changes and create new model'));

    expect(isDirty(modelStore.getState())).toBe(true);
    expect(bridge.releases.count).toBe(0);
    expect(screen.getByTestId('failure-notice').textContent).toContain(
      'Clear failed.',
    );

    removeItem.mockRestore();
    await choose(user, 'New model');
    await user.click(item('Discard changes and create new model'));

    expect(modelStore.getState().present).toBe(placeholderModel);
    expect(bridge.releases.count).toBe(1);
  });

  it('opens the menu on the question when the chord asks with the menu shut', async () => {
    const user = userEvent.setup();
    mounted(specBridge());
    edit();

    await user.keyboard('{Control>}{Shift>}X{/Shift}{/Control}');

    expect(
      await screen.findByRole('menuitem', {
        name: 'Discard changes and create new model',
      }),
    ).toBeDefined();
    expect(isDirty(modelStore.getState())).toBe(true);
  });

  it('takes the question back when a save lands under it', async () => {
    const user = userEvent.setup();
    mounted(specBridge());
    edit();

    await choose(user, 'New model');

    expect(item('Discard changes and create new model')).toBeDefined();

    act(() => {
      dispatch(Action.Saved({ name: 'model.yaml', source: nativeSource }));
    });

    expect(
      screen.queryByRole('menuitem', {
        name: 'Discard changes and create new model',
      }),
    ).toBe(null);
    expect(item('New model')).toBeDefined();
  });

  it('takes the question back when the menu is dismissed', async () => {
    const user = userEvent.setup();
    mounted(specBridge());
    edit();

    await choose(user, 'New model');
    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBe(null);
    });

    await openMenu(user);

    expect(item('New model')).toBeDefined();
  });
});

describe.each(unreadSessions)(
  'over a stored session %s, with nothing edited',
  (_how, problem) => {
    it('asks before Open, keeps the session stored on Cancel, and opens once confirmed', async () => {
      const user = userEvent.setup();
      startUnread(problem);
      const posted = vi.spyOn(BroadcastChannel.prototype, 'postMessage');
      mounted(
        specBridge({ offers: chosenFile('model.yaml', sampleNativeText) }),
      );

      await choose(user, 'Open');

      expect(item('Discard changes and open')).toBeDefined();
      expect(modelStore.getState().file._tag).toBe('NoFile');

      await user.click(item('Cancel'));

      expect(heldInRecovery()).toBe(storedSession);
      expect(posted).not.toHaveBeenCalled();

      await choose(user, 'Open');
      await user.click(item('Discard changes and open'));

      await waitFor(() => {
        expect(nameOf(modelStore.getState().file)).toBe('model.yaml');
      });
      expect(heldInRecovery()).not.toBe(storedSession);
    });

    it('asks before New model, keeps the session stored on Cancel, and clears it once confirmed', async () => {
      const user = userEvent.setup();
      startUnread(problem);
      const posted = vi.spyOn(BroadcastChannel.prototype, 'postMessage');
      mounted(specBridge());

      await choose(user, 'New model');

      expect(item('Discard changes and create new model')).toBeDefined();

      await user.click(item('Cancel'));

      expect(heldInRecovery()).toBe(storedSession);
      expect(posted).not.toHaveBeenCalled();

      await choose(user, 'New model');
      await user.click(item('Discard changes and create new model'));

      expect(heldInRecovery()).toBeNull();
      expect(modelStore.getState().recoveryUnread).toBe(false);
    });

    it('opens the menu on the question when a chord asks, and marks no unsaved changes on the button', async () => {
      const user = userEvent.setup();
      startUnread(problem);
      mounted(specBridge());

      expect(burger().getAttribute('aria-label')).toBe('Menu');

      await user.keyboard('{Control>}O{/Control}');

      expect(
        await screen.findByRole('menuitem', {
          name: 'Discard changes and open',
        }),
      ).toBeDefined();
      expect(burger().getAttribute('aria-label')).toBe('Menu');
      expect(state()).toContain('no unsaved changes');
    });
  },
);

describe.skipIf(brotliUnbuilt)('a shared link', () => {
  afterEach(() => {
    globalThis.history.replaceState(null, '', '/');
  });

  it('turns Share as link into the question over unsaved work, and opens the link on the second step', async () => {
    const user = userEvent.setup();
    mounted(specBridge(), undefined, undefined, specLinks().links);
    edit();

    paste(await fragmentOf(recordedModel));

    const question = await screen.findByRole(
      'menuitem',
      { name: 'Discard changes and open the link' },
      { timeout: 5_000 },
    );
    expect(item('Cancel')).toBeDefined();
    await waitFor(() => {
      expect(document.activeElement).toBe(question);
    });
    expect(modelStore.getState().present).not.toEqual(recordedModel);

    await user.click(question);

    expect(modelStore.getState().present.metadata).toEqual(
      recordedModel.metadata,
    );
    expect(isDirty(modelStore.getState())).toBe(true);
    expect(globalThis.location.hash).toBe('');
  });

  it('asks over a clean model whose recovery snapshot could not be read at startup', async () => {
    modelStore.setState(
      { ...initialState(sampleModel), recoveryUnread: true },
      true,
    );
    mounted(specBridge(), undefined, undefined, specLinks().links);

    paste(await fragmentOf(recordedModel));

    expect(
      await screen.findByRole(
        'menuitem',
        { name: 'Discard changes and open the link' },
        { timeout: 5_000 },
      ),
    ).toBeDefined();
    expect(isDirty(modelStore.getState())).toBe(false);
    expect(modelStore.getState().present).toBe(sampleModel);
  });

  it('settles the question as Cancel when the model becomes clean, and the address drops the link', async () => {
    mounted(specBridge(), undefined, undefined, specLinks().links);
    edit();
    paste(await fragmentOf(recordedModel));
    await screen.findByRole(
      'menuitem',
      { name: 'Discard changes and open the link' },
      { timeout: 5_000 },
    );

    act(() => {
      dispatch(Action.Undo());
    });

    expect(
      screen.queryByRole('menuitem', {
        name: 'Discard changes and open the link',
      }),
    ).toBe(null);
    expect(globalThis.location.hash).toBe('');
    expect(modelStore.getState().present).toBe(sampleModel);
  });

  it.each([
    ['Cancel', (user: User) => user.click(item('Cancel'))],
    ['a dismissed menu', (user: User) => user.keyboard('{Escape}')],
  ])(
    'keeps the work on %s, and the address drops the link',
    async (_answer, answer) => {
      const user = userEvent.setup();
      mounted(specBridge(), undefined, undefined, specLinks().links);
      edit();
      const before = modelStore.getState().present;
      paste(await fragmentOf(recordedModel));
      await screen.findByRole(
        'menuitem',
        { name: 'Discard changes and open the link' },
        { timeout: 5_000 },
      );

      await answer(user);

      expect(modelStore.getState().present).toBe(before);
      expect(globalThis.location.hash).toBe('');
      await openMenu(user);
      expect(item('Share as link')).toBeDefined();
    },
  );

  it('reports the link it shares, and who can read it, until dismissed', async () => {
    const user = userEvent.setup();
    recordingClipboard();
    mounted(specBridge(), undefined, undefined, specLinks().links);

    await choose(user, 'Share as link');

    const report = await screen.findByTestId(
      'share-report',
      {},
      { timeout: 5_000 },
    );
    expect(report.querySelectorAll('li')).toHaveLength(1);

    await user.click(
      screen.getByRole('button', { name: 'Dismiss link report' }),
    );

    expect(screen.queryByTestId('share-report')).toBe(null);
  });

  it('offers no diagram to share when the model holds none', async () => {
    const user = userEvent.setup();
    modelStore.setState(initialState(emptyModel), true);
    mounted(specBridge());

    await openMenu(user);

    expect(
      item('Share diagram as link').getAttribute('data-disabled'),
    ).not.toBeNull();
  });

  it('reports the diagram it shares, what the link leaves out, and who can read it', async () => {
    const user = userEvent.setup();
    recordingClipboard();
    modelStore.setState(initialState(twoDiagramModel), true);
    mounted(specBridge(), undefined, undefined, specLinks().links);

    await choose(user, 'Share diagram as link');

    const report = await screen.findByTestId(
      'share-report',
      {},
      { timeout: 5_000 },
    );
    const { t } = activeTranslator();
    expect(
      [...report.querySelectorAll('li')].map((line) => line.textContent),
    ).toEqual([
      t('reports.shared-diagram-left-out', {
        items: [
          t('reports.count-other-diagrams', { count: 1 }),
          t('reports.count-elements', { count: 1 }),
        ],
      }),
      t('reports.shared-diagram-disclosure'),
    ]);
  });
});
