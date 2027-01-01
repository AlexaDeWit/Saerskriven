import { gridSpacing } from '@saerskriven/canvas';
import { readLimits, saerskrivenYamlCodec } from '@saerskriven/formats';
import {
  emptyModel,
  type MitigationInput,
  type Threat,
} from '@saerskriven/model';
import { drawnAt, elementId, parsedFixture } from '@saerskriven/model/fixtures';
import { waitFor } from '@testing-library/react';
import { Result } from 'effect';
import { recordingSurface } from '../commands/commands.fixtures.js';
import { commandById, runCommand } from '../commands/registry.js';
import { deferred } from '../files/files.fixtures.js';
import { activeTranslator } from '../messages/locale.js';
import { Action } from '../store/actions.js';
import { FileLifecycle, initialState } from '../store/state.js';
import {
  actorElement,
  firstMitigation,
  firstThreat,
  mainDiagram,
  processElement,
  recordedModel,
  sampleModel,
  sampleThreat,
  secondDiagram,
  storeElement,
  twoDiagramModel,
} from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import { currentAnnouncement } from './announcements.js';
import { numbersIn } from '../ui/ui.fixtures.js';
import {
  canvasModel,
  openCanvas,
  recordingClipboard,
  requestFlow,
} from './canvas.fixtures.js';
import { copySelected, duplicateSelected, pasteSelected } from './clipboard.js';

const pastePrefix = vi.hoisted(() => ({
  fixed: undefined as string | undefined,
}));

vi.mock('@saerskriven/model', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@saerskriven/model')>();
  return {
    ...actual,
    generateElementId: () =>
      pastePrefix.fixed === undefined
        ? actual.generateElementId()
        : actual.elementIdSchema.parse(pastePrefix.fixed),
  };
});

const canvasElements = drawnAt(canvasModel).length;

const marker = '# Saerskriven selection v1\n';

const version1Selection = `${marker}formatVersion: 1
metadata:
  title: Selection
  owner: ""
  description: ""
  contributors: []
assumptions:
  - id: assumption-copied
    prose: Callers sign in.
    status: valid
    elements: []
    threats:
      - threat-copied
diagrams:
  - id: diagram-copied
    title: Copied
    elements:
      - kind: actor
        id: actor-copied
        name: Caller
        description: ""
        outOfScope: false
        reasonOutOfScope: ""
        position:
          x: 0
          y: 0
        size:
          width: 120
          height: 60
mitigations: []
threats:
  - id: threat-copied
    number: 1
    title: Spoofed caller
    category:
      methodology: STRIDE
      category: spoofing
    severity: high
    status: mitigated
    description: ""
    mitigation: Callers sign in.
    elements:
      - actor-copied
lastIssuedThreatNumber: 1
`;

const version3Selection = `${marker}formatVersion: 3
metadata:
  title: Selection
  owner: ""
  description: ""
  contributors: []
assumptions: []
diagrams:
  - id: diagram-copied
    title: Copied
    placements:
      - element: actor-copied
        accent: l3
        position:
          x: 0
          y: 0
        size:
          width: 120
          height: 60
elements:
  - kind: actor
    id: actor-copied
    name: Caller
    description: ""
    outOfScope: false
    reasonOutOfScope: ""
mitigations: []
threats: []
lastIssuedThreatNumber: 0
`;

const recordedModelWide = parsedFixture({
  ...recordedModel,
  assumptions: recordedModel.assumptions.map((assumption) => ({
    ...assumption,
    appliesToModel: true,
  })),
});

function announcedCounts(): {
  linked: number | undefined;
  cloned: number | undefined;
} {
  const [linked, cloned] = numbersIn(currentAnnouncement().message).slice(-2);
  return { linked, cloned };
}

function heldFirstThreat(): Threat | undefined {
  return modelStore
    .getState()
    .present.threats.find((threat) => threat.id === firstThreat);
}

type Refused = { readonly said: string; readonly drawn: boolean };

/** What `run` announced, and whether a line was drawn for it. */
async function refusedBy(run: () => Promise<void>): Promise<Refused> {
  const said = await announcedBy(run);
  return { said, drawn: currentAnnouncement().line !== undefined };
}

async function announcedBy(run: () => Promise<void>): Promise<string> {
  const before = currentAnnouncement().sequence;
  await run();
  const after = currentAnnouncement();
  expect(after.sequence).toBeGreaterThan(before);
  expect(after.message).not.toBe('');
  return after.message;
}

async function excludedCopying(
  appliesToModel: boolean,
): Promise<number | undefined> {
  modelStore.setState(
    {
      ...initialState({
        ...sampleModel,
        threats: [{ ...sampleThreat, appliesToModel }],
      }),
      selection: [actorElement],
    },
    true,
  );
  return numbersIn(await announcedBy(() => copySelected())).at(-1);
}

beforeEach(() => {
  openCanvas([actorElement]);
});

describe('copySelected', () => {
  it('keeps the document and clipboard when a cut write fails', async () => {
    const clipboard = recordingClipboard();
    clipboard.writeText.mockRejectedValueOnce(new Error('denied'));
    const before = modelStore.getState();
    const refused = await announcedBy(() => copySelected(true));
    expect(modelStore.getState()).toBe(before);
    expect(clipboard.text()).toBe('existing clipboard');
    expect(currentAnnouncement().line).toBe(refused);
    expect(await announcedBy(() => copySelected(true))).not.toBe(refused);
    expect(currentAnnouncement().line).toBeUndefined();
    clipboard.writeText.mockRejectedValueOnce(new Error('denied'));
    openCanvas([actorElement]);
    expect(await announcedBy(() => copySelected())).not.toBe(refused);
  });

  it('reports excluded links in related records and source-only format fields', async () => {
    const clipboard = recordingClipboard();
    const model = parsedFixture({
      ...sampleModel,
      threats: [
        { ...sampleThreat, elements: [actorElement, storeElement] },
        {
          ...sampleThreat,
          id: 'external-threat',
          number: 2,
          elements: [storeElement],
        },
      ],
      lastIssuedThreatNumber: 2,
      mitigations: [
        {
          id: 'shared-mitigation',
          title: 'Protection',
          prose: 'Shared',
          status: 'proposed',
          threats: [firstThreat, 'external-threat'],
        },
      ],
      assumptions: [
        {
          id: 'shared-assumption',
          prose: 'Shared',
          status: 'valid',
          threats: [firstThreat, 'external-threat'],
          elements: [],
          appliesToModel: true,
        },
      ],
    });
    modelStore.setState(
      {
        ...initialState(model),
        selection: [actorElement],
        file: FileLifecycle.Opened({
          name: 'source.json',
          source: { format: 'threat-dragon', document: undefined },
        }),
      },
      true,
    );
    await copySelected();
    const copy = Result.getOrThrow(
      saerskrivenYamlCodec.read(clipboard.text()),
    ).model;
    expect(copy.threats[0].elements).toEqual([actorElement]);
    expect(copy.mitigations[0].threats).toEqual([firstThreat]);
    expect(copy.assumptions[0].threats).toEqual([firstThreat]);
    const fromThreatDragon = currentAnnouncement().message;
    expect(numbersIn(fromThreatDragon)).toEqual([
      drawnAt(copy).length,
      copy.threats.length,
      4,
    ]);
    expect(modelStore.getState().present).toBe(model);
    modelStore.setState({ file: FileLifecycle.NoFile() });
    const fromNative = await announcedBy(() => copySelected());
    expect(numbersIn(fromNative)).toEqual(numbersIn(fromThreatDragon));
    expect(fromNative).not.toBe(fromThreatDragon);
  });

  it('counts the model link a copied threat leaves behind among the excluded links', async () => {
    recordingClipboard();
    expect(await excludedCopying(false)).toBe(0);
    expect(await excludedCopying(true)).toBe(1);
  });

  it('does not cut a selection that changes while clipboard writing is pending', async () => {
    const clipboard = recordingClipboard();
    const copied = await announcedBy(() => copySelected());
    const written = deferred<void>();
    clipboard.writeText.mockReturnValueOnce(written.promise);
    const kept = await announcedBy(async () => {
      const pending = copySelected(true);
      dispatch(Action.Select({ elementIds: [processElement] }));
      written.resolve(undefined);
      await pending;
    });
    expect(modelStore.getState().present).toBe(canvasModel);
    expect(kept).not.toBe(copied);
    const { line = '' } = currentAnnouncement();
    expect(line).not.toBe('');
    expect(kept.endsWith(line)).toBe(true);
    expect(line).not.toContain(copied);
    dispatch(Action.Select({ elementIds: [actorElement] }));
    expect(await announcedBy(() => copySelected(true))).not.toBe(kept);
  });

  it('keeps the clipboard when no selection exists or its IDs no longer resolve', async () => {
    const clipboard = recordingClipboard();
    dispatch(Action.Select({ elementIds: [] }));
    await copySelected();
    duplicateSelected();
    dispatch(Action.Select({ elementIds: [elementId('missing-element')] }));
    await copySelected();
    expect(clipboard.text()).toBe('existing clipboard');
    expect(clipboard.writeText).not.toHaveBeenCalled();
    expect(modelStore.getState().present).toBe(canvasModel);
  });

  it('refuses oversized copies before overwriting the system clipboard', async () => {
    const clipboard = recordingClipboard();
    const model = {
      ...canvasModel,
      metadata: {
        ...canvasModel.metadata,
        description: 'x'.repeat(readLimits.maxTextBytes + 1),
      },
    };
    openCanvas([actorElement], model);
    const refused = await announcedBy(() => copySelected());
    expect(clipboard.writeText).not.toHaveBeenCalled();
    expect(clipboard.text()).toBe('existing clipboard');
    dispatch(Action.Select({ elementIds: [] }));
    expect(await announcedBy(() => copySelected())).not.toBe(refused);
  });
});

describe('pasteSelected', () => {
  it('copies a flow with its endpoints, and pastes with distinct IDs on each press', async () => {
    const clipboard = recordingClipboard();
    dispatch(Action.Select({ elementIds: [requestFlow] }));
    await copySelected();
    expect(
      drawnAt(
        Result.getOrThrow(saerskrivenYamlCodec.read(clipboard.text())).model,
      ),
    ).toHaveLength(3);
    await pasteSelected();
    await pasteSelected();
    const after = modelStore.getState();
    const elements = drawnAt(after.present);
    expect(elements).toHaveLength(canvasElements + 6);
    expect(new Set(elements.map((element) => element.id)).size).toBe(
      canvasElements + 6,
    );
    expect(
      after.present.threats
        .slice(canvasModel.threats.length)
        .map((threat) => threat.number),
    ).toEqual([4, 5, 6, 7, 8, 9]);
    expect(after.past).toHaveLength(2);
  });

  it('keeps the accent of an element through a copy and a paste, and through a duplicate', async () => {
    recordingClipboard();
    dispatch(
      Action.SetAccent({
        diagramId: mainDiagram,
        elementIds: [actorElement],
        accent: 's3',
      }),
    );
    await copySelected();
    await pasteSelected();
    duplicateSelected();
    expect(
      drawnAt(modelStore.getState().present).filter(
        (element) => 'accent' in element && element.accent === 's3',
      ),
    ).toHaveLength(3);
  });

  it('sets each further copy one grid interval aside from the last', async () => {
    recordingClipboard();
    dispatch(Action.Select({ elementIds: [actorElement] }));
    await copySelected();
    const places: unknown[] = [];
    for (let count = 0; count < 3; count += 1) {
      await pasteSelected(() => ({ x: 500, y: 400 }));
      const pasted = drawnAt(modelStore.getState().present).at(-1);
      places.push(
        pasted !== undefined && 'position' in pasted
          ? pasted.position
          : undefined,
      );
    }

    const first = places[0];
    assert(
      typeof first === 'object' &&
        first !== null &&
        'x' in first &&
        'y' in first,
    );
    const aside = (steps: number) => ({
      x: Number(first.x) + steps * gridSpacing,
      y: Number(first.y) + steps * gridSpacing,
    });
    expect(places).toEqual([first, aside(1), aside(2)]);
  });

  it('sets a further copy of a flow with two free ends aside too', async () => {
    recordingClipboard();
    dispatch(
      Action.AddElement({
        diagramId: mainDiagram,
        element: {
          kind: 'flow',
          id: elementId('flow-free'),
          name: 'Free',
          description: '',
          outOfScope: false,
          reasonOutOfScope: '',
          source: { kind: 'free', position: { x: 0, y: 0 } },
          target: { kind: 'free', position: { x: 100, y: 0 } },
          waypoints: [],
          bidirectional: false,
        },
        decimals: undefined,
      }),
    );
    dispatch(Action.Select({ elementIds: [elementId('flow-free')] }));
    await copySelected();
    for (let count = 0; count < 2; count += 1) {
      await pasteSelected(() => ({ x: 900, y: 900 }));
    }

    expect(
      drawnAt(modelStore.getState().present)
        .slice(-2)
        .map((flow) =>
          flow.kind === 'flow' && flow.source.kind === 'free'
            ? flow.source.position.x
            : undefined,
        ),
    ).toEqual([850, 850 + gridSpacing]);
  });

  it('copies from and pastes into the diagram on screen', async () => {
    recordingClipboard();
    modelStore.setState(
      { ...initialState(twoDiagramModel), selection: [actorElement] },
      true,
    );
    await copySelected();
    dispatch(Action.SelectDiagram({ diagramId: secondDiagram }));
    await pasteSelected();
    const after = modelStore.getState().present;
    expect(drawnAt(after)).toHaveLength(3);
    expect(drawnAt(after, 1)).toHaveLength(2);
    expect(drawnAt(after, 1).map((element) => element.name)).toContain(
      'Reader',
    );
  });

  it('refuses unsupported clipboard data without editing or replacing it', async () => {
    const { writeText, readText } = recordingClipboard();
    readText.mockResolvedValueOnce('ordinary text');
    const before = modelStore.getState();
    await pasteSelected();
    expect(modelStore.getState()).toBe(before);
    expect(writeText).not.toHaveBeenCalled();
  });

  it('refuses a paste into a document replaced during the clipboard read', async () => {
    const clipboard = recordingClipboard();
    const read = deferred<string>();
    clipboard.readText.mockReturnValueOnce(read.promise);
    const pending = pasteSelected();
    dispatch(
      Action.MoveElement({
        diagramId: mainDiagram,
        elementId: actorElement,
        offset: { x: 1, y: 0 },
        decimals: undefined,
      }),
    );
    const changed = modelStore.getState().present;
    const text = marker + saerskrivenYamlCodec.write(canvasModel).output;
    const refused = await announcedBy(async () => {
      read.resolve(text);
      await pending;
    });
    expect(modelStore.getState().present).toBe(changed);
    clipboard.readText.mockResolvedValueOnce(text);
    expect(await announcedBy(() => pasteSelected())).not.toBe(refused);
  });

  it.each([
    marker + 'invalid: [',
    marker + saerskrivenYamlCodec.write(emptyModel).output,
  ])(
    'refuses malformed or diagram-free clipboard content: %s',
    async (text) => {
      const clipboard = recordingClipboard();
      clipboard.readText.mockResolvedValueOnce(text);
      const before = modelStore.getState();
      await pasteSelected();
      expect(modelStore.getState()).toBe(before);
      expect(clipboard.writeText).not.toHaveBeenCalled();
    },
  );

  it('pastes a version 1 selection copied before version 2, its mitigation text as a record', async () => {
    const clipboard = recordingClipboard();
    clipboard.readText.mockResolvedValueOnce(version1Selection);
    await pasteSelected();
    const after = modelStore.getState().present;
    expect(drawnAt(after)).toHaveLength(canvasElements + 1);
    const pasted = after.threats.at(-1);
    expect(after.mitigations.at(-1)).toMatchObject({
      prose: 'Callers sign in.',
      status: 'implemented',
      threats: [pasted?.id],
    });
    expect(after.assumptions.at(-1)).toMatchObject({
      threats: [pasted?.id],
      appliesToModel: false,
    });
  });

  it('pastes a version 3 selection, its accent on the element it places', async () => {
    const clipboard = recordingClipboard();
    clipboard.readText.mockResolvedValueOnce(version3Selection);
    await pasteSelected();
    const after = drawnAt(modelStore.getState().present);
    expect(after).toHaveLength(canvasElements + 1);
    expect(after.at(-1)).toMatchObject({
      kind: 'actor',
      name: 'Caller',
      accent: 'l3',
    });
  });

  it('links a version 1 selection to identical records the target holds', async () => {
    const clipboard = recordingClipboard();
    const holding = parsedFixture({
      ...canvasModel,
      mitigations: [
        {
          id: 'threat-copied-mitigation',
          title: '',
          prose: 'Callers sign in.',
          status: 'implemented',
          threats: [firstThreat],
        },
      ],
      assumptions: [
        {
          id: 'assumption-copied',
          prose: 'Callers sign in.',
          status: 'valid',
          threats: [firstThreat],
          elements: [],
          appliesToModel: false,
        },
      ],
    });
    openCanvas([actorElement], holding);
    clipboard.readText.mockResolvedValueOnce(version1Selection);
    await pasteSelected();
    const after = modelStore.getState().present;
    const pasted = after.threats.at(-1)?.id;
    expect(after.mitigations).toEqual([
      { ...holding.mitigations[0], threats: [firstThreat, pasted] },
    ]);
    expect(after.assumptions).toEqual([
      {
        ...holding.assumptions[0],
        threats: [firstThreat, pasted],
      },
    ]);
    expect(announcedCounts()).toEqual({ linked: 2, cloned: 0 });
  });

  it('pastes a version 1 selection whose assumption links its element, the link on the pasted element', async () => {
    const clipboard = recordingClipboard();
    clipboard.readText.mockResolvedValueOnce(
      version1Selection.replace(
        '    elements: []',
        '    elements:\n      - actor-copied',
      ),
    );
    await pasteSelected();
    const after = modelStore.getState().present;
    const pasted = drawnAt(after).at(-1)?.id;
    expect(pasted).toBeDefined();
    expect(after.assumptions.at(-1)).toMatchObject({
      elements: [pasted],
      appliesToModel: false,
    });
  });

  it('reports clipboard read refusal and a missing destination diagram', async () => {
    const clipboard = recordingClipboard();
    clipboard.readText.mockRejectedValueOnce(new Error('denied'));
    const unread = await announcedBy(() => pasteSelected());
    modelStore.setState(initialState(emptyModel), true);
    clipboard.readText.mockResolvedValueOnce(
      marker + saerskrivenYamlCodec.write(canvasModel).output,
    );
    const nowhere = await announcedBy(() => pasteSelected());
    expect(modelStore.getState().present).toBe(emptyModel);
    expect(nowhere).not.toBe(unread);
  });

  it('pastes a link to an unchanged record and a clone of an edited one as one undo step', async () => {
    recordingClipboard();
    openCanvas([actorElement], recordedModelWide);
    await copySelected();
    dispatch(
      Action.ReplaceMitigation({
        mitigation: { ...recordedModelWide.mitigations[0], prose: 'Edited.' },
      }),
    );
    const edited = modelStore.getState().present;
    await pasteSelected();
    const after = modelStore.getState().present;
    const pasted = after.threats.at(-1)?.id;
    expect(after.mitigations).toEqual([
      edited.mitigations[0],
      expect.objectContaining({
        title: recordedModelWide.mitigations[0].title,
        prose: recordedModelWide.mitigations[0].prose,
        threats: [pasted],
      }),
    ]);
    expect(after.mitigations[1].id).not.toBe(edited.mitigations[0].id);
    expect(after.assumptions).toEqual([
      { ...edited.assumptions[0], threats: [firstThreat, pasted] },
    ]);
    expect(announcedCounts()).toEqual({ linked: 1, cloned: 1 });
    dispatch(Action.Undo());
    expect(modelStore.getState().present).toBe(edited);
  });

  it('restores a threat the cut removed under its own number, and a second paste under a new one, each one undo step', async () => {
    recordingClipboard();
    await copySelected(true);
    const cut = modelStore.getState().present;
    expect(cut.threats.map((threat) => threat.id)).not.toContain(firstThreat);

    await pasteSelected();

    const restored = modelStore.getState().present;
    expect(drawnAt(restored)).toHaveLength(canvasElements);
    const pasted = restored.threats.at(-1);
    expect(pasted?.id).not.toBe(firstThreat);
    expect(pasted?.number).toBe(sampleThreat.number);
    expect(restored.lastIssuedThreatNumber).toBe(
      canvasModel.lastIssuedThreatNumber,
    );

    await pasteSelected();

    const again = modelStore.getState().present;
    expect(again.threats.at(-1)?.number).toBe(
      canvasModel.lastIssuedThreatNumber + 1,
    );
    expect(again.lastIssuedThreatNumber).toBe(
      canvasModel.lastIssuedThreatNumber + 1,
    );
    dispatch(Action.Undo());
    expect(modelStore.getState().present).toBe(restored);
    dispatch(Action.Undo());
    expect(modelStore.getState().present).toBe(cut);
  });

  it('attaches the pasted element to a threat that applies to the model in place of copying it, after a cut and after a copy, and says how many', async () => {
    const { t } = activeTranslator();
    recordingClipboard();
    dispatch(Action.LinkThreatToModel({ threatId: firstThreat }));
    const linked = modelStore.getState().present;

    await copySelected(true);
    expect(heldFirstThreat()?.elements).toEqual([]);
    await pasteSelected();

    const pasted = modelStore.getState().present;
    expect(pasted.threats.map(({ id }) => id)).toEqual(
      linked.threats.map(({ id }) => id),
    );
    expect(heldFirstThreat()).toMatchObject({
      number: sampleThreat.number,
      appliesToModel: true,
      elements: [drawnAt(pasted).at(-1)?.id],
    });
    expect(currentAnnouncement().message).toContain(
      t('canvas.threats-attached', { attached: 1 }),
    );

    await pasteSelected();

    expect(modelStore.getState().present.threats).toHaveLength(
      linked.threats.length,
    );
    expect(heldFirstThreat()?.elements).toHaveLength(2);
    dispatch(Action.Undo());
    expect(modelStore.getState().present).toBe(pasted);
  });

  it('says nothing of attached threats where a paste copies every threat', async () => {
    const { t } = activeTranslator();
    recordingClipboard();
    await copySelected();
    await pasteSelected();

    expect(currentAnnouncement().message).not.toContain(
      t('canvas.threats-attached', { attached: 0 }),
    );
    expect(numbersIn(currentAnnouncement().message)).toHaveLength(2);
  });

  it('pastes a clone of a record culled after copying', async () => {
    recordingClipboard();
    openCanvas([actorElement], recordedModelWide);
    await copySelected();
    dispatch(
      Action.UnlinkMitigation({
        mitigationId: firstMitigation,
        threatId: firstThreat,
      }),
    );
    expect(modelStore.getState().present.mitigations).toEqual([]);
    await pasteSelected();
    const after = modelStore.getState().present;
    expect(after.mitigations).toEqual([
      expect.objectContaining({
        title: recordedModelWide.mitigations[0].title,
        threats: [after.threats.at(-1)?.id],
      }),
    ]);
    expect(after.mitigations[0].id).not.toBe(firstMitigation);
  });
});

describe('duplicateSelected', () => {
  it('duplicates attached threats under fresh IDs in one undoable edit without touching the clipboard', () => {
    const { writeText } = recordingClipboard();
    duplicateSelected();
    const after = modelStore.getState();
    expect(after.past).toEqual([canvasModel]);
    expect(drawnAt(after.present)).toHaveLength(canvasElements + 1);
    const copy = drawnAt(after.present).at(-1);
    expect(copy?.id).not.toBe(actorElement);
    expect(after.present.threats.at(-1)?.elements).toEqual([copy?.id]);
    expect(after.present.threats.at(-1)?.id).not.toBe(firstThreat);
    expect(after.present.threats.at(-1)?.number).toBe(
      canvasModel.lastIssuedThreatNumber + 1,
    );
    expect(writeText).not.toHaveBeenCalled();
    dispatch(Action.Undo());
    expect(modelStore.getState().present).toBe(canvasModel);
  });

  it('stores the copy it offsets at three decimals', () => {
    dispatch(
      Action.MoveElement({
        diagramId: mainDiagram,
        elementId: actorElement,
        offset: { x: 0.123456, y: 5.1 },
        decimals: undefined,
      }),
    );

    duplicateSelected();

    expect(drawnAt(modelStore.getState().present).at(-1)).toMatchObject({
      position: { x: 25.123, y: 30.1 },
    });
  });

  it('counts no excluded link for a threat the duplicate is attached to, for its records, or for a record it shares with a copied threat, where a copy of the same selection counts each', async () => {
    const { t } = activeTranslator();
    recordingClipboard();
    const model = parsedFixture({
      ...sampleModel,
      threats: [
        {
          ...sampleThreat,
          elements: [actorElement, storeElement],
          appliesToModel: true,
        },
        {
          ...sampleThreat,
          id: 'external-threat',
          number: 2,
          elements: [storeElement],
        },
        {
          ...sampleThreat,
          id: 'ordinary-threat',
          number: 3,
          elements: [actorElement],
        },
      ],
      lastIssuedThreatNumber: 3,
      mitigations: [
        {
          id: 'shared-mitigation',
          title: 'Protection',
          prose: 'Shared',
          status: 'proposed',
          threats: [firstThreat, 'external-threat'],
        },
        {
          id: 'both-mitigation',
          title: 'Review',
          prose: 'On the held threat and the copied one',
          status: 'proposed',
          threats: [firstThreat, 'ordinary-threat'],
        },
      ],
    });
    modelStore.setState(
      { ...initialState(model), selection: [actorElement] },
      true,
    );

    expect(await announcedBy(() => copySelected())).toContain(
      t('canvas.copy-counts', { elements: 1, threats: 2, excluded: 3 }),
    );

    duplicateSelected();

    const duplicated = currentAnnouncement().message;
    expect(duplicated).toContain(
      t('canvas.copy-counts', { elements: 1, threats: 2, excluded: 0 }),
    );
    expect(duplicated).toContain(t('canvas.threats-attached', { attached: 1 }));
    expect(modelStore.getState().present.threats[0]).toMatchObject({
      appliesToModel: true,
      elements: [
        actorElement,
        storeElement,
        drawnAt(modelStore.getState().present).at(-1)?.id,
      ],
    });
  });

  it('duplicates a threat linked to the records its original links', () => {
    openCanvas([actorElement], recordedModelWide);
    duplicateSelected();
    const after = modelStore.getState().present;
    const duplicate = after.threats.at(-1)?.id;
    expect(after.mitigations).toEqual([
      {
        ...recordedModelWide.mitigations[0],
        threats: [firstThreat, duplicate],
      },
    ]);
    expect(after.assumptions).toEqual([
      {
        ...recordedModelWide.assumptions[0],
        threats: [firstThreat, duplicate],
      },
    ]);
    expect(announcedCounts()).toEqual({ linked: 2, cloned: 0 });
  });
});

describe('the clipboard refusals', () => {
  afterEach(() => {
    pastePrefix.fixed = undefined;
  });

  it('words every copy refusal apart, and draws all but the one with nothing selected', async () => {
    const clipboard = recordingClipboard();
    const refused: Refused[] = [];
    dispatch(Action.Select({ elementIds: [] }));
    refused.push(await refusedBy(() => copySelected()));
    dispatch(Action.Select({ elementIds: [elementId('missing-element')] }));
    refused.push(await refusedBy(() => copySelected()));
    openCanvas([actorElement]);
    clipboard.writeText.mockRejectedValueOnce(new Error('denied'));
    refused.push(await refusedBy(() => copySelected()));
    openCanvas([actorElement], {
      ...canvasModel,
      metadata: {
        ...canvasModel.metadata,
        description: 'x'.repeat(readLimits.maxTextBytes + 1),
      },
    });
    refused.push(await refusedBy(() => copySelected()));

    expect(clipboard.writeText).toHaveBeenCalledTimes(1);
    expect(new Set(refused.map(({ said }) => said)).size).toBe(refused.length);
    expect(refused.map(({ drawn }) => drawn)).toEqual([
      false,
      true,
      true,
      true,
    ]);
  });

  it('draws nothing for a clipboard with no selection, though the model changed while it was read', async () => {
    const clipboard = recordingClipboard();
    const read = deferred<string>();
    clipboard.readText.mockReturnValueOnce(read.promise);

    const refused = await refusedBy(async () => {
      const pending = pasteSelected();
      dispatch(
        Action.MoveElement({
          diagramId: mainDiagram,
          elementId: actorElement,
          offset: { x: 1, y: 0 },
          decimals: undefined,
        }),
      );
      read.resolve('ordinary text');
      await pending;
    });

    expect(refused.drawn).toBe(false);
  });

  it('words every paste refusal apart, and draws all but the one of a clipboard with no selection', async () => {
    const clipboard = recordingClipboard();
    const text = marker + saerskrivenYamlCodec.write(canvasModel).output;
    const heldMitigation: MitigationInput = {
      id: 'pinned:mitigation-held',
      title: 'Held',
      prose: 'Held by the target.',
      status: 'proposed',
      threats: [firstThreat],
    };
    const colliding =
      marker +
      saerskrivenYamlCodec.write(
        parsedFixture({
          ...canvasModel,
          mitigations: [
            heldMitigation,
            {
              ...heldMitigation,
              id: 'mitigation-held',
              prose: 'Renamed onto the held id.',
            },
          ],
        }),
      ).output;
    const refused: Refused[] = [];
    clipboard.readText.mockRejectedValueOnce(new Error('denied'));
    refused.push(await refusedBy(() => pasteSelected()));
    const read = deferred<string>();
    clipboard.readText.mockReturnValueOnce(read.promise);
    refused.push(
      await refusedBy(async () => {
        const pending = pasteSelected();
        dispatch(
          Action.MoveElement({
            diagramId: mainDiagram,
            elementId: actorElement,
            offset: { x: 1, y: 0 },
            decimals: undefined,
          }),
        );
        read.resolve(text);
        await pending;
      }),
    );
    clipboard.readText.mockResolvedValueOnce('ordinary text');
    refused.push(await refusedBy(() => pasteSelected()));
    clipboard.readText.mockResolvedValueOnce(marker + 'invalid: [');
    refused.push(await refusedBy(() => pasteSelected()));
    openCanvas(
      [actorElement],
      parsedFixture({ ...canvasModel, mitigations: [heldMitigation] }),
    );
    pastePrefix.fixed = 'pinned';
    clipboard.readText.mockResolvedValueOnce(colliding);
    refused.push(await refusedBy(() => pasteSelected()));
    modelStore.setState(initialState(emptyModel), true);
    clipboard.readText.mockResolvedValueOnce(text);
    refused.push(await refusedBy(() => pasteSelected()));

    expect(modelStore.getState().present).toBe(emptyModel);
    expect(new Set(refused.map(({ said }) => said)).size).toBe(refused.length);
    expect(refused.map(({ drawn }) => drawn)).toEqual([
      true,
      true,
      false,
      true,
      true,
      true,
    ]);
  });
});

describe('registered reuse commands', () => {
  it('runs the registered reuse commands through clipboard I/O and atomic history', async () => {
    const clipboard = recordingClipboard();
    const { surface } = recordingSurface();
    runCommand(commandById('copy'), surface);
    await waitFor(() => {
      expect(clipboard.writeText).toHaveBeenCalledTimes(1);
    });
    runCommand(commandById('cut'), surface);
    await waitFor(() => {
      expect(drawnAt(modelStore.getState().present)).toHaveLength(
        canvasElements - 1,
      );
    });
    expect(modelStore.getState().past).toEqual([canvasModel]);
    expect(
      modelStore.getState().present.threats.map((threat) => threat.id),
    ).not.toContain(firstThreat);
    dispatch(Action.Undo());
    runCommand(commandById('paste'), surface);
    await waitFor(() => {
      expect(drawnAt(modelStore.getState().present)).toHaveLength(
        canvasElements + 1,
      );
    });
    runCommand(commandById('duplicate'), surface);
    expect(drawnAt(modelStore.getState().present)).toHaveLength(
      canvasElements + 2,
    );
    expect(modelStore.getState().past).toHaveLength(2);
  });
});
