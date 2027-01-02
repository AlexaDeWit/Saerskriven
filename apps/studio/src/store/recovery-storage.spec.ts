import {
  readLimits,
  saerskrivenYamlCodec,
  type RetainedSource,
} from '@saerskriven/formats';
import type { DiagramId, Model } from '@saerskriven/model';
import {
  committedText,
  floodingEntries,
  sharedModel,
} from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import { reasonOf } from '../reason.js';
import { studioVersion } from '../version.js';
import { FileLifecycle } from './state.js';
import {
  foreignSource,
  nativeSource,
  sampleModel,
  secondDiagram,
  twoDiagramModel,
} from './store.fixtures.js';
import {
  localRecoveryStorage,
  recoverySnapshot,
  recoveryStorageKey,
  RecoveryProblem,
  RecoveryStorageFailure,
  restoresAlike,
  storedRestoreMark,
} from './recovery-storage.js';

const opened = (source: RetainedSource = foreignSource): FileLifecycle =>
  FileLifecycle.Opened({ name: 'model.json', source });

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    values,
    backend: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
      removeItem: (key: string) => {
        values.delete(key);
      },
    },
  };
}

function loadStored(raw: string) {
  const memory = memoryStorage();
  memory.values.set(recoveryStorageKey, raw);
  return localRecoveryStorage(() => memory.backend).load();
}

const rejectedAs = (problem: RecoveryProblem) =>
  Result.fail(RecoveryStorageFailure.Rejected({ problem }));

const parserReason = (raw: string): string =>
  Result.getOrThrow(
    Result.flip(
      Result.try({ try: () => JSON.parse(raw) as unknown, catch: reasonOf }),
    ),
  );

const expectedRestore = (
  present: Model,
  dirty: boolean,
  file: FileLifecycle,
  activeDiagram?: DiagramId,
) => ({
  version: 2,
  writtenBy: { studioVersion },
  dirty,
  file,
  activeDiagram,
  present,
});

const snapshotBeforeVersion2 = committedText('studio/recovery-v0.4.0.json');

const version1Fields = {
  version: 1,
  present: sampleModel,
  dirty: false,
  file: { _tag: 'NoFile' },
};

const version1Snapshot = JSON.stringify(version1Fields);

const current = recoverySnapshot(sampleModel, false, FileLifecycle.NoFile());

describe('local recovery storage', () => {
  it('loads nothing when the namespaced key is absent', () => {
    const memory = memoryStorage();
    const storage = localRecoveryStorage(() => memory.backend);

    expect(storage.load()).toEqual(Result.succeed(undefined));
  });

  it('replaces the one versioned snapshot and gives the model back on load', () => {
    const memory = memoryStorage();
    const storage = localRecoveryStorage(() => memory.backend);
    const first = recoverySnapshot(sampleModel, false, opened());
    const latest = recoverySnapshot(sampleModel, true, opened(nativeSource));

    expect(Result.isSuccess(storage.replace(first))).toBe(true);
    expect(storage.load()).toEqual(
      Result.succeed(expectedRestore(sampleModel, false, opened())),
    );
    expect(Result.isSuccess(storage.replace(latest))).toBe(true);

    const raw = memory.values.get(recoveryStorageKey) ?? '';
    expect(JSON.parse(raw)).toMatchObject({
      version: 2,
      dirty: true,
      writtenBy: { studioVersion },
    });
    expect(raw).not.toContain('"past"');
    expect(raw).not.toContain('"future"');
    expect(raw).not.toContain('"selection"');
    expect(raw).not.toContain('"renaming"');
    expect(raw).not.toContain('"lastFailure"');
    expect(storage.load()).toEqual(
      Result.succeed(expectedRestore(sampleModel, true, opened(nativeSource))),
    );
  });

  it('restores a model that restores alike, and tells one that differs by one field apart', () => {
    const full = Result.getOrThrow(
      saerskrivenYamlCodec.read(
        committedText('saerskriven', 'feature-complete.yaml'),
      ),
    ).model;
    for (const model of [full, sharedModel, twoDiagramModel]) {
      const stored = JSON.stringify(
        recoverySnapshot(model, true, FileLifecycle.NoFile()),
      );
      const restored = Result.getOrThrow(loadStored(stored))?.present;

      expect(restored).toBeDefined();
      expect(restoresAlike(model, restored ?? sampleModel)).toBe(true);
      expect(
        restoresAlike(model, {
          ...model,
          metadata: { ...model.metadata, owner: 'Someone else' },
        }),
      ).toBe(false);
    }
  });

  it('keeps the diagram on screen, and loads a snapshot written before it was kept', () => {
    const memory = memoryStorage();
    const storage = localRecoveryStorage(() => memory.backend);
    const shown = recoverySnapshot(
      twoDiagramModel,
      false,
      opened(),
      secondDiagram,
    );

    expect(Result.isSuccess(storage.replace(shown))).toBe(true);
    expect(storage.load()).toEqual(
      Result.succeed(
        expectedRestore(twoDiagramModel, false, opened(), secondDiagram),
      ),
    );

    storage.replace(recoverySnapshot(twoDiagramModel, false, opened()));
    const earlier = storage.load();
    expect(Result.isSuccess(earlier)).toBe(true);
    expect(Result.getOrThrow(earlier)?.activeDiagram).toBeUndefined();
  });

  it('restores a snapshot whose document and retained source are version 1, migrated, with its dirty flag, file and diagram', () => {
    const snapshot = Result.getOrThrow(loadStored(snapshotBeforeVersion2));

    expect(snapshot?.dirty).toBe(true);
    expect(snapshot?.activeDiagram).toBe(secondDiagram);
    expect(snapshot?.present.mitigations).toEqual([
      expect.objectContaining({
        status: 'implemented',
        threats: ['threat-spoofed-reader'],
      }),
      expect.objectContaining({
        status: 'proposed',
        threats: ['threat-tampered-studio'],
      }),
    ]);
    expect(
      snapshot?.present.assumptions.map(({ id, threats, appliesToModel }) => ({
        id,
        threats,
        appliesToModel,
      })),
    ).toEqual([
      {
        id: 'assumption-signed-in',
        threats: ['threat-spoofed-reader'],
        appliesToModel: false,
      },
      { id: 'assumption-hand-kept', threats: [], appliesToModel: true },
    ]);
    const file = snapshot?.file;
    expect(file?._tag).toBe('Opened');
    expect(file?._tag === 'Opened' ? file.name : undefined).toBe('model.yaml');
    const source = file?._tag === 'Opened' ? file.source : undefined;
    expect(source?.format).toBe('saerskriven-yaml');
    expect(source?.document).toEqual(
      saerskrivenYamlCodec.wire.parse(source?.document),
    );
    expect(source?.document).toMatchObject({ formatVersion: 3 });
  });

  it('stores the document a save writes and no retained document for a Saerskriven YAML file, so a file version 2 holds stores no version 3 text', () => {
    const read = Result.getOrThrow(
      saerskrivenYamlCodec.read(
        committedText('saerskriven/feature-complete-v3.yaml'),
      ),
    );
    const stored = recoverySnapshot(
      read.model,
      false,
      FileLifecycle.Opened({
        name: 'model.yaml',
        source: { format: 'saerskriven-yaml', document: read.source },
      }),
    );
    expect(stored.document.formatVersion).toBe(2);
    expect(stored.file).toEqual(
      FileLifecycle.Opened({
        name: 'model.yaml',
        source: { format: 'saerskriven-yaml' },
      }),
    );
    expect(JSON.stringify(stored)).not.toContain('"formatVersion":3');
  });

  it('stores a model holding a shared element as version 3, and restores it', () => {
    const file = FileLifecycle.Opened({
      name: 'shared.yaml',
      source: { format: 'saerskriven-yaml' },
    });
    const stored = recoverySnapshot(sharedModel, true, file);
    expect(stored.document.formatVersion).toBe(3);
    expect(loadStored(JSON.stringify(stored))).toEqual(
      Result.succeed(expectedRestore(sharedModel, true, file)),
    );
  });

  it('keeps the retained document of a Threat Dragon file', () => {
    expect(recoverySnapshot(sampleModel, false, opened()).file).toEqual(
      opened(),
    );
  });

  it('restores a version 3 document and retained source', () => {
    const read = Result.getOrThrow(
      saerskrivenYamlCodec.read(
        committedText('saerskriven/feature-complete-v3.yaml'),
      ),
    );
    const file = FileLifecycle.Opened({
      name: 'model.yaml',
      source: { format: 'saerskriven-yaml', document: read.source },
    });
    const restored = loadStored(
      JSON.stringify({
        ...recoverySnapshot(read.model, false, file),
        document: read.source,
        file,
      }),
    );
    expect(restored).toEqual(
      Result.succeed(expectedRestore(read.model, false, file)),
    );
  });

  it('restores a version 2 snapshot, keeping the model link of an assumption that links threats', () => {
    const memory = memoryStorage();
    memory.values.set(recoveryStorageKey, snapshotBeforeVersion2);
    const storage = localRecoveryStorage(() => memory.backend);
    const earlier = Result.getOrThrow(storage.load());
    const present = {
      ...(earlier?.present ?? sampleModel),
      assumptions: (earlier?.present ?? sampleModel).assumptions.map(
        (assumption) => ({ ...assumption, appliesToModel: true }),
      ),
    };
    const source = Result.getOrThrow(
      saerskrivenYamlCodec.read(saerskrivenYamlCodec.write(present).output),
    ).source;
    const file = FileLifecycle.Opened({
      name: 'model.yaml',
      source: { format: 'saerskriven-yaml', document: source },
    });
    storage.replace(recoverySnapshot(present, true, file, secondDiagram));

    expect(storage.load()).toEqual(
      Result.succeed(
        expectedRestore(
          present,
          true,
          FileLifecycle.Opened({
            name: 'model.yaml',
            source: { format: 'saerskriven-yaml' },
          }),
          secondDiagram,
        ),
      ),
    );
    const restored = Result.getOrThrow(storage.load());
    expect(restored?.dirty).toBe(true);
    expect(restored?.activeDiagram).toBe(secondDiagram);
    expect(restored?.file).toMatchObject({
      _tag: 'Opened',
      name: 'model.yaml',
    });
    expect(
      restored?.present.assumptions.find(
        ({ id }) => id === 'assumption-signed-in',
      ),
    ).toMatchObject({
      threats: ['threat-spoofed-reader'],
      appliesToModel: true,
    });
  });

  it('restores a threat that applies to the model with its model link', () => {
    const memory = memoryStorage();
    const storage = localRecoveryStorage(() => memory.backend);
    const present: Model = {
      ...sampleModel,
      threats: sampleModel.threats.map((threat) => ({
        ...threat,
        appliesToModel: true,
      })),
    };
    storage.replace(recoverySnapshot(present, true, FileLifecycle.NoFile()));

    expect(Result.getOrThrow(storage.load())?.present.threats).toEqual(
      present.threats,
    );
  });

  it('rejects a version 1 snapshot, saying an earlier release wrote it', () => {
    expect(loadStored(version1Snapshot)).toEqual(
      rejectedAs(RecoveryProblem.EarlierRelease({ writer: undefined })),
    );
  });

  it.each([
    [
      'malformed JSON',
      '{',
      RecoveryProblem.Thrown({ reason: parserReason('{') }),
    ],
    [
      'a nesting past the depth bound',
      committedText('adversarial/deep-nesting.json'),
      RecoveryProblem.PastBound({
        limit: 'maxNestingDepth',
        bound: readLimits.maxNestingDepth,
        observed: readLimits.maxNestingDepth + 1,
      }),
    ],
    [
      'an unsupported later version',
      JSON.stringify({ ...current, version: 3 }),
      RecoveryProblem.Unsupported(),
    ],
    [
      'a document the model refuses',
      JSON.stringify({
        ...current,
        document: {
          ...current.document,
          threats: current.document.threats.map((threat) => ({
            ...threat,
            elements: ['element-missing'],
          })),
        },
      }),
      RecoveryProblem.Unsupported(),
    ],
    [
      'a session holding a coordinate past 1,000,000',
      JSON.stringify({
        ...current,
        document: {
          ...current.document,
          diagrams: current.document.diagrams.map((diagram) =>
            'elements' in diagram
              ? {
                  ...diagram,
                  elements: diagram.elements.map((element) =>
                    'position' in element
                      ? { ...element, position: { x: 1_000_001, y: 0 } }
                      : element,
                  ),
                }
              : diagram,
          ),
        },
      }),
      RecoveryProblem.Unsupported(),
    ],
    [
      'an invalid document',
      JSON.stringify({ ...current, document: {} }),
      RecoveryProblem.Unsupported(),
    ],
    [
      'an invalid retained source',
      JSON.stringify({
        ...current,
        file: {
          _tag: 'Opened',
          name: 'model.json',
          source: { format: 'threat-dragon', document: {} },
        },
      }),
      RecoveryProblem.Unsupported(),
    ],
  ])('rejects %s, naming what stopped it', (_case, raw, problem) => {
    expect(loadStored(raw)).toEqual(rejectedAs(problem));
  });

  it('reports disabled storage for load, replace, and clear', () => {
    const refused = localRecoveryStorage(() => {
      throw new Error('storage disabled');
    });
    const snapshot = recoverySnapshot(sampleModel, true, opened());

    for (const outcome of [
      refused.load(),
      refused.replace(snapshot),
      refused.clear(),
    ]) {
      expect(outcome).toEqual(
        Result.fail(
          RecoveryStorageFailure.Unavailable({
            problem: RecoveryProblem.Thrown({ reason: 'storage disabled' }),
          }),
        ),
      );
    }
  });

  it('clears the current snapshot', () => {
    const memory = memoryStorage();
    const storage = localRecoveryStorage(() => memory.backend);
    storage.replace(recoverySnapshot(sampleModel, true, opened()));

    expect(Result.isSuccess(storage.clear())).toBe(true);
    expect(memory.values.has(recoveryStorageKey)).toBe(false);
  });
});

describe('a snapshot with more invalid entries than zod 4.6.2 gathers on V8', () => {
  it.each([
    [
      'the stored document',
      { ...current.document, threats: [{ elements: floodingEntries(1) }] },
    ],
    [
      'the model the document maps to',
      {
        ...current.document,
        threats: current.document.threats.map((threat) => ({
          ...threat,
          elements: floodingEntries('a'),
        })),
      },
    ],
  ])(
    'rejects a version 2 snapshot flooded in %s as any refusal of its version',
    (_layer, document) => {
      expect(loadStored(JSON.stringify({ ...current, document }))).toEqual(
        rejectedAs(RecoveryProblem.Unsupported()),
      );
    },
  );

  it('rejects a flooded version 1 snapshot, saying an earlier release wrote it', () => {
    const flooded = JSON.stringify({
      ...version1Fields,
      file: {
        _tag: 'Opened',
        name: 'model.json',
        source: {
          format: 'threat-dragon',
          document: {
            summary: { title: 'Flooded' },
            detail: { diagrams: [{ cells: floodingEntries(1) }] },
          },
        },
      },
    });

    expect(loadStored(flooded)).toEqual(
      rejectedAs(RecoveryProblem.EarlierRelease({ writer: undefined })),
    );
  });
});

const refuse = (): never => {
  throw new Error('storage disabled');
};

describe('the restore mark', () => {
  it('is raised and lowered in the storage it is kept in, where the next start reads it', () => {
    const memory = memoryStorage();
    const mark = storedRestoreMark(() => memory.backend);

    expect(mark.raised()).toBe(false);
    mark.raise();
    mark.raise();
    expect(storedRestoreMark(() => memory.backend).raised()).toBe(true);
    mark.lower();
    mark.lower();
    expect(storedRestoreMark(() => memory.backend).raised()).toBe(false);
    expect(memory.values.size).toBe(0);
  });

  it('reads as lowered and skips a write where storage throws', () => {
    for (const mark of [
      storedRestoreMark(refuse),
      storedRestoreMark(() => ({
        getItem: refuse,
        setItem: refuse,
        removeItem: refuse,
      })),
    ]) {
      expect(mark.raised()).toBe(false);
      expect(() => {
        mark.raise();
        mark.lower();
      }).not.toThrow();
    }
  });
});
