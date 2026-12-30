import {
  readAnyFormat,
  readLimits,
  unreadByThisVersion,
} from '@saerskriven/formats';
import {
  OperationFailure,
  geometryLimits,
  type AssumptionStatus,
  type BoundaryShapeInput,
} from '@saerskriven/model';
import {
  assumptionId,
  committedText,
  drawnAcross,
  drawnAt,
  elementId,
  testDataPath,
} from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { unclaimedFile } from '../fixtures.js';
import {
  dragonFile,
  editableTree,
  mergingCopy,
  modelFile,
  placingStore,
  renaming,
  staleRevision,
  undeclaredDragonJson,
  undeclaredPath,
  undeclaredYaml,
  unknownAccentYaml,
  unknownNoteAccentYaml,
} from './edit.fixtures.js';
import {
  writeBatch,
  type BatchInput,
  type BatchOptions,
  type EditInput,
} from './batch.fixtures.js';
import { readChanges } from './change.js';
import { renderEdit, type EditResult } from './edit.js';
import { getThreat } from './get-threat.js';
import { referencingYaml } from './native-yaml.fixtures.js';
import { describeOperationFailure } from './operation-failure.js';
import { readNamed } from './reading.js';
import { revisionOf } from './revision.js';
import { searchThreats } from './search-threats.js';
import { openWorkspace } from './workspace.js';
import { forgedLine, forgedLinesIn, refusalOf } from './read-tools.fixtures.js';

const addedMitigation = (
  threat: string,
  prose = 'Record every write with the caller.',
): EditInput => ({
  op: 'add_mitigation',
  mitigation: {
    id: 'mitigation-audit-log',
    title: 'Audit log',
    prose,
    status: 'proposed',
    threats: [threat],
  },
});

const dragonThreat = 'threat-tampering';

const perimeterCurve: BoundaryShapeInput = {
  kind: 'curve',
  waypoints: [
    { x: 280, y: 40 },
    { x: 800, y: 60 },
  ],
};

const attempt = () => {
  const tree = editableTree();
  const workspace = Result.getOrThrow(openWorkspace({ root: tree.root }));
  const bytes = (file: string): Buffer => readFileSync(join(tree.root, file));
  return {
    workspace,
    bytes,
    place: (file: string, text: string): string => {
      writeFileSync(join(tree.root, file), text);
      return file;
    },
    edit: (
      file: string,
      revision: string,
      edits: readonly BatchInput[],
      options: Pick<BatchOptions, 'dropUndeclared' | 'report'> = {},
    ) => writeBatch(workspace, { file, revision, ...options }, edits),
  };
};

const refusedAsNotKept = (
  attempted: ReturnType<typeof attempt>,
  edits: readonly EditInput[],
): readonly string[] => {
  const before = attempted.bytes(dragonFile);
  const result = attempted.edit(dragonFile, revisionOf(before), edits);
  expect(attempted.bytes(dragonFile)).toEqual(before);
  return Result.match(result, {
    onFailure: (lines) => lines,
    onSuccess: () => [],
  });
};

const revisionIn = (
  attempted: ReturnType<typeof attempt>,
  file: string,
): string => revisionOf(attempted.bytes(file));

const modelIn = (attempted: ReturnType<typeof attempt>) =>
  Result.getOrThrow(readNamed(attempted.workspace, modelFile)).model;

const textOf = (
  outcome: Result.Result<EditResult, readonly string[]>,
): readonly string[] =>
  Result.match(outcome, { onFailure: (lines) => lines, onSuccess: renderEdit });

describe('what a refused edit leaves on disk', () => {
  it.each<{
    readonly name: string;
    readonly file: string;
    readonly revision: (attempted: ReturnType<typeof attempt>) => string;
    readonly edits: readonly BatchInput[];
    readonly phrase: string;
    readonly lines: number;
  }>([
    {
      name: 'the model refuses one edit of the batch',
      file: modelFile,
      revision: (attempted) => revisionIn(attempted, modelFile),
      edits: [renaming, { op: 'remove_element', element: 'element-absent' }],
      phrase: 'index 1',
      lines: 2,
    },
    {
      name: 'the model refuses a set_element_details after one it applied',
      file: modelFile,
      revision: (attempted) => revisionIn(attempted, modelFile),
      edits: [
        {
          op: 'set_element_details',
          element: 'element-db',
          description: 'Holds every order.',
        },
        {
          op: 'set_element_details',
          element: 'element-absent',
          description: 'Nothing to describe.',
        },
      ],
      phrase: 'index 1',
      lines: 2,
    },
    {
      name: 'the model refuses a details edit after one of each it applied',
      file: modelFile,
      revision: (attempted) => revisionIn(attempted, modelFile),
      edits: [
        {
          op: 'put',
          record: 'threat',
          id: 'threat-tamper-order',
          title: 'Order tampering on the way to the API',
        },
        {
          op: 'put',
          record: 'mitigation',
          id: 'mitigation-tls',
          prose: 'Terminate TLS at the API.',
        },
        {
          op: 'put',
          record: 'assumption',
          id: 'assumption-managed-db',
          prose: 'The order database encrypts its backups.',
        },
        {
          op: 'put',
          record: 'assumption',
          id: 'assumption-absent',
          prose: 'Nothing to reword.',
        },
      ],
      phrase: 'index 3',
      lines: 2,
    },
    {
      name: 'the model refuses a boundary shape on a flow after the flow and boundary edits it applied',
      file: modelFile,
      revision: (attempted) => revisionIn(attempted, modelFile),
      edits: [
        {
          op: 'set_flow_end_position',
          element: 'element-order-flow',
          side: 'source',
          position: { x: 60, y: 200 },
        },
        { op: 'reverse_flow', element: 'element-order-flow' },
        {
          op: 'set_boundary_shape',
          element: 'element-perimeter',
          shape: perimeterCurve,
        },
        {
          op: 'set_boundary_shape',
          element: 'element-order-flow',
          shape: perimeterCurve,
        },
      ],
      phrase: 'index 3',
      lines: 2,
    },
    {
      name: 'the revision no longer matches the file',
      file: modelFile,
      revision: () => staleRevision,
      edits: [renaming],
      phrase: 'changed since the read this call quoted',
      lines: 3,
    },
    {
      name: 'no codec claims the file',
      file: unclaimedFile,
      revision: (attempted) => revisionIn(attempted, unclaimedFile),
      edits: [renaming],
      phrase: 'was not read',
      lines: 2,
    },
    {
      name: 'the edited model would be past the size this server reads',
      file: modelFile,
      revision: (attempted) => revisionIn(attempted, modelFile),
      edits: [
        addedMitigation(
          'threat-tamper-order',
          'x'.repeat(readLimits.maxTextBytes),
        ),
      ],
      phrase: 'past the size this server reads',
      lines: 2,
    },
  ])(
    'writes nothing when $name',
    ({ file, revision, edits, phrase, lines }) => {
      const attempted = attempt();
      const before = attempted.bytes(file);
      const refused = refusalOf(
        attempted.edit(file, revision(attempted), edits),
      );
      expect(attempted.bytes(file)).toEqual(before);
      expect(refused.join('\n')).toContain(phrase);
      expect(refused).toHaveLength(lines);
    },
  );
});

const heldModel = (attempted: ReturnType<typeof attempt>, file = modelFile) =>
  Result.getOrUndefined(readAnyFormat(attempted.bytes(file).toString('utf8')))
    ?.model;

const editing = () => {
  const attempted = attempt();
  return {
    edit: (edit: EditInput): string =>
      Result.match(
        attempted.edit(modelFile, revisionIn(attempted, modelFile), [edit]),
        {
          onFailure: (lines) => lines.join(' '),
          onSuccess: () => 'applied',
        },
      ),
    readsBack: () => heldModel(attempted) !== undefined,
  };
};

describe('an edit at the edge of what a file holds', () => {
  const edge = geometryLimits.bound;
  const appliedOrPastLimits = new RegExp(
    `^applied$|past ${String(edge)} units`,
    'u',
  );
  const element = 'element-db';
  const diagram = 'diagram-main';
  const sides = [
    ['left', { x: -edge, y: 0 }, { x: -1, y: 0 }],
    ['right', { x: edge, y: 0 }, { x: 1, y: 0 }],
    ['top', { x: 0, y: -edge }, { x: 0, y: -1 }],
    ['bottom', { x: 0, y: edge }, { x: 0, y: 1 }],
  ] as const;

  it.each(sides)(
    'keeps an element on the %s one, and refuses to move it past, naming it',
    (_side, position, offset) => {
      const { edit, readsBack } = editing();
      const move = { op: 'move_element', element, diagram } as const;

      expect(edit({ ...move, position })).toBe('applied');
      expect(edit({ ...move, offset })).toContain(element);
      expect(readsBack()).toBe(true);
    },
  );

  it.each(sides)(
    'writes only what reads back for a new element beside one on the %s one, and for a layout around it',
    (_side, position) => {
      const { edit, readsBack } = editing();

      expect(edit({ op: 'move_element', element, diagram, position })).toBe(
        'applied',
      );
      const added = edit({
        op: 'add_element',
        diagram,
        element: {
          kind: 'store',
          id: 'element-late',
          name: 'Late',
          placement: { beside: element },
        },
      });
      expect(added).toMatch(appliedOrPastLimits);
      expect(readsBack()).toBe(true);
      expect(
        edit({ op: 'lay_out_diagram', diagram, pinned: [element] }),
      ).toMatch(appliedOrPastLimits);
      expect(readsBack()).toBe(true);
    },
  );
});

describe('what an applied edit writes', () => {
  it('reports the file, the count and the handle the next write quotes', () => {
    const attempted = attempt();
    const quoted = revisionIn(attempted, modelFile);
    const applied = attempted.edit(modelFile, quoted, [renaming]);
    const written = revisionIn(attempted, modelFile);
    expect(Result.getOrUndefined(applied)).toEqual({
      file: modelFile,
      format: 'saerskriven-yaml',
      savesAsVersion: 2,
      revision: written,
      applied: 1,
      culled: [],
      culledThreats: [],
      merged: [],
      dropped: [],
      drawings: [{ diagram: 'diagram-main', problems: 0 }],
      movedToVersion3: false,
      divergences: [],
    });
    expect(written).not.toEqual(quoted);
  });

  it('says in a line of the text result when a batch moved the file to version 3', () => {
    const attempted = attempt();
    const applied = Result.getOrThrow(
      attempted.edit(modelFile, revisionIn(attempted, modelFile), [renaming]),
    );
    const lines = renderEdit({ ...applied, movedToVersion3: true });
    expect(lines).toHaveLength(textOf(Result.succeed(applied)).length + 1);
    expect(lines[1]).toMatch(
      /^format version: moved to Saerskriven YAML version 3/u,
    );
  });

  it('moves a version 2 file to version 3 through a place_element edit, and says so in a line', () => {
    const attempted = attempt();
    const applied = attempted.edit(
      modelFile,
      revisionIn(attempted, modelFile),
      [placingStore],
    );
    expect(Result.getOrUndefined(applied)).toMatchObject({
      movedToVersion3: true,
      savesAsVersion: 3,
    });
    expect(textOf(applied)[1]).toMatch(
      /^format version: moved to Saerskriven YAML version 3/u,
    );
    expect(
      attempted
        .bytes(modelFile)
        .toString('utf8')
        .startsWith('formatVersion: 3\n'),
    ).toBe(true);
  });

  it('moves a version 2 file to version 3 through a merge_elements edit, and says what the merge moved in a line', () => {
    const attempted = attempt();
    const applied = attempted.edit(
      modelFile,
      revisionIn(attempted, modelFile),
      mergingCopy,
    );
    expect(Result.getOrUndefined(applied)).toMatchObject({
      movedToVersion3: true,
      merged: [
        {
          element: 'element-db-copy',
          into: 'element-db',
          movedOn: ['diagram-empty'],
          droppedOn: [],
        },
      ],
    });
    expect(textOf(applied).slice(1, 4)).toEqual([
      expect.stringMatching(/^format version: moved to Saerskriven YAML/u),
      'merged:',
      'element "element-db-copy" into "element-db": placement moved on "diagram-empty", placement dropped on none, threats moved none, assumptions moved none, flows moved none',
    ]);
    expect(
      attempted
        .bytes(modelFile)
        .toString('utf8')
        .startsWith('formatVersion: 3\n'),
    ).toBe(true);
  });

  it('moves a version 1 file to version 3, and says so', () => {
    const attempted = attempt();
    const file = attempted.place(
      'version-1.yaml',
      referencingYaml('element-1'),
    );
    const applied = attempted.edit(file, revisionIn(attempted, file), [
      { op: 'add_diagram', diagram: 'second', title: 'Second' },
      {
        op: 'place_element',
        element: 'element-1',
        diagram: 'second',
        placement: 'auto',
      },
    ]);
    expect(Result.getOrUndefined(applied)?.movedToVersion3).toBe(true);
  });

  it('says nothing of a move for a file read as version 3, even one whose model version 2 held before the batch', () => {
    const attempted = attempt();
    const file = attempted.place(
      'version-3.yaml',
      committedText('saerskriven/feature-complete-v3.yaml'),
    );
    const applied = attempted.edit(file, revisionIn(attempted, file), [
      {
        op: 'place_element',
        element: 'actor-clerk',
        diagram: 'diagram-booking',
        placement: 'auto',
      },
    ]);
    expect(Result.getOrUndefined(applied)).toMatchObject({
      movedToVersion3: false,
      savesAsVersion: 3,
    });
    expect(
      textOf(applied).some((line) => line.startsWith('format version:')),
    ).toBe(false);
  });

  it('draws an element placed without a placement as the diagram that has it does', () => {
    const attempted = attempt();
    const applied = attempted.edit(
      modelFile,
      revisionIn(attempted, modelFile),
      [
        {
          op: 'place_element',
          element: 'element-db',
          diagram: 'diagram-empty',
        },
      ],
    );
    expect(Result.isSuccess(applied)).toBe(true);
    const drawings = modelIn(attempted).diagrams.flatMap(({ placements }) =>
      placements.filter(({ element }) => element === 'element-db'),
    );
    expect(drawings).toHaveLength(2);
    expect(drawings[1]).toEqual(drawings[0]);
  });

  it('says which number each new threat got, and says nothing where there is none', () => {
    const attempted = attempt();
    const created = attempted.edit(
      modelFile,
      revisionIn(attempted, modelFile),
      [
        {
          op: 'put',
          record: 'threat',
          id: 'threat-new',
          title: 'New',
          category: 'STRIDE/spoofing',
          severity: 'low',
          status: 'open',
          description: '',
          elements: ['element-api'],
        },
      ],
    );
    const number = modelIn(attempted).threats.find(
      ({ id }) => id === 'threat-new',
    )?.number;
    expect(Result.getOrUndefined(created)?.newThreats).toEqual([
      { id: 'threat-new', number },
    ]);
    expect(textOf(created)).toContain(
      `threat "threat-new" is number ${String(number)}`,
    );
    const renamed = attempted.edit(
      modelFile,
      revisionIn(attempted, modelFile),
      [renaming],
    );
    expect(Result.getOrUndefined(renamed)).not.toHaveProperty('newThreats');
    const again = attempted.edit(modelFile, revisionIn(attempted, modelFile), [
      { op: 'remove_threat', threat: 'threat-new' },
      {
        op: 'put',
        record: 'threat',
        id: 'threat-new',
        title: 'New',
        category: 'STRIDE/spoofing',
        severity: 'low',
        status: 'open',
        description: '',
        elements: ['element-api'],
      },
    ]);
    expect(Result.getOrUndefined(again)?.newThreats).toEqual([
      { id: 'threat-new', number: Number(number) + 1 },
    ]);
  });

  it('writes the file back as version 2 once unplace_element unshares its last shared element', () => {
    const attempted = attempt();
    attempted.edit(modelFile, revisionIn(attempted, modelFile), [placingStore]);
    const unplaced = attempted.edit(
      modelFile,
      revisionIn(attempted, modelFile),
      [
        {
          op: 'unplace_element',
          element: 'element-db',
          diagram: 'diagram-empty',
        },
      ],
    );
    expect(Result.getOrUndefined(unplaced)).toMatchObject({
      movedToVersion3: false,
      savesAsVersion: 2,
    });
    expect(
      attempted
        .bytes(modelFile)
        .toString('utf8')
        .startsWith('formatVersion: 2\n'),
    ).toBe(true);
  });

  it('reads as the lines a text result carries', () => {
    const attempted = attempt();
    const applied = attempted.edit(
      modelFile,
      revisionIn(attempted, modelFile),
      [renaming],
    );
    expect(textOf(applied)).toEqual([
      'edits applied: 1',
      'culled:',
      'No record culled.',
      'threats culled:',
      'No threat culled.',
      'dropped:',
      'Nothing dropped.',
      'drawing problems on "diagram-main": 0',
      `file: ${modelFile}`,
      'format: saerskriven-yaml',
      'saves as: version 2',
      `revision: ${revisionIn(attempted, modelFile)}`,
      'divergences:',
      'No divergence recorded.',
    ]);
  });

  it('keeps a Threat Dragon file in its own format for an edit it keeps', () => {
    const attempted = attempt();
    const applied = attempted.edit(
      dragonFile,
      revisionIn(attempted, dragonFile),
      [{ op: 'rename_element', element: 'store-archive', name: 'Archive' }],
    );
    const reread = readAnyFormat(attempted.bytes(dragonFile).toString('utf8'));
    expect(Result.getOrUndefined(applied)?.format).toEqual('threat-dragon');
    expect(Result.getOrUndefined(applied)?.divergences).toEqual([]);
    expect(Result.getOrUndefined(reread)?.format).toEqual('threat-dragon');
  });

  it('counts what the write changed by kind, and lists each with its record where the full report is asked for', () => {
    const shared = ['first', 'second'].map((id): EditInput => ({
      ...replay,
      threat: {
        ...replay.threat,
        id: `threat-${id}`,
        elements: ['process-booking', 'actor-patient'],
      },
    }));
    const divergencesUnder = (report: 'kinds' | 'full') => {
      const attempted = attempt();
      const applied = attempted.edit(
        dragonFile,
        revisionIn(attempted, dragonFile),
        shared,
        { report },
      );
      return {
        lastLine: textOf(applied).at(-1),
        split: Result.getOrThrow(applied).divergences.filter(
          ({ code }) => code === 'threat-split-across-elements',
        ),
      };
    };

    const kinds = divergencesUnder('kinds');
    const every = divergencesUnder('full');
    const [kind, ...rest] = kinds.split;
    const full = every.split;
    const offer = 'To list each one, a change takes `report` `full`.';
    expect(kinds.lastLine).toBe(offer);
    expect(every.lastLine).not.toBe(offer);
    expect(rest).toEqual([]);
    expect(kind.count).toBe(full.length);
    expect(full.map(({ text }) => text)).toEqual([
      expect.stringContaining('threat "threat-first"'),
      expect.stringContaining('threat "threat-second"'),
    ]);
  });

  it('refuses an edit a Threat Dragon file cannot keep, naming what and how to convert, and writes nothing', () => {
    expect(
      refusedAsNotKept(attempt(), [addedMitigation(dragonThreat)]),
    ).toEqual([
      `The file "${dragonFile}" was not written: a Threat Dragon file does not keep what this batch makes the model hold: a mitigation's title, a status its threat's status does not give, an empty mitigation, a mitigation on no threat or on more than one, or more than one mitigation on a threat.`,
      `Convert it to a Saerskriven model with saer_new \`import\` (file "${dragonFile}", target "dragon.yaml") and change the new file, or leave that out of the batch.`,
    ]);
  });

  it('refuses a new instance of what a Threat Dragon file already loses, and lets the old one change', () => {
    const attempted = attempt();
    const document: unknown = JSON.parse(
      attempted.bytes(dragonFile).toString('utf8'),
    );
    const small = attempted.place(
      'small.json',
      JSON.stringify(document).replace(
        '"size":{"width":140,"height":80}',
        '"size":{"width":8,"height":8}',
      ),
    );
    const resized = (element: string, width: number) =>
      attempted.edit(small, revisionIn(attempted, small), [
        {
          op: 'resize_element',
          diagram: '0',
          element,
          size: { width, height: width },
        },
      ]);

    const before = attempted.bytes(small);
    const refused = resized('store-archive', 8);
    expect(attempted.bytes(small)).toEqual(before);
    expect(textOf(refused)[0]).toContain(
      'does not keep what this batch makes the model hold: a width or a height under 10.',
    );
    expect(Result.isSuccess(resized('actor-patient', 6))).toBe(true);
  });

  it('refuses a batch that shares an element whose cell is already raised, though it also clears a flag on it', () => {
    const attempted = attempt();
    const document: unknown = JSON.parse(
      attempted.bytes(dragonFile).toString('utf8'),
    );
    const small = attempted.place(
      'small.json',
      JSON.stringify(document).replace(
        /"size":\{"width":160,"height":80\}(?=,"attrs":\{"text":\{"text":"Paper archive")/u,
        '"size":{"width":8,"height":8}',
      ),
    );
    const cleared: EditInput = {
      op: 'set_element_details',
      element: 'store-archive',
      outOfScope: false,
    };
    expect(attempted.bytes(small).toString('utf8')).toContain(
      '"width":8,"height":8',
    );

    const before = attempted.bytes(small);
    const refused = attempted.edit(small, revisionIn(attempted, small), [
      {
        op: 'place_element',
        element: 'store-archive',
        diagram: '1',
        placement: 'auto',
      },
      cleared,
    ]);
    expect(attempted.bytes(small)).toEqual(before);
    expect(textOf(refused)[0]).toContain(
      'does not keep what this batch makes the model hold: an element on more than one diagram.',
    );
    expect(
      Result.isSuccess(
        attempted.edit(small, revisionIn(attempted, small), [cleared]),
      ),
    ).toBe(true);
  });

  it.each([
    { kind: 'store', id: 'element-added', name: 'Added' },
    { kind: 'text', id: 'element-added', name: 'Added', text: 'A legend' },
  ] as const)('adds a $kind element that states an accent', (element) => {
    const attempted = attempt();
    const applied = attempted.edit(
      modelFile,
      revisionIn(attempted, modelFile),
      [
        {
          op: 'add_element',
          diagram: 'diagram-main',
          element: { ...element, placement: 'auto', accent: 's4' },
        },
      ],
    );
    expect(Result.isSuccess(applied)).toBe(true);
    expect(
      drawnAcross(heldModel(attempted)).find(
        ({ id }) => id === 'element-added',
      ),
    ).toMatchObject({ accent: 's4' });
  });
});

const addedBackups = (
  fields: Partial<{
    threats: string[];
    status: AssumptionStatus;
    appliesToModel: boolean;
  }>,
): EditInput => ({
  op: 'add_assumption',
  assumption: {
    id: 'assumption-backups',
    prose: 'Backups are encrypted with the same key policy.',
    threats: [],
    ...fields,
  },
});

const backupsIn = (attempted: ReturnType<typeof attempt>) =>
  heldModel(attempted)?.assumptions.find(
    ({ id }) => id === 'assumption-backups',
  );

const addedFlowTo = (target: string, name = 'Audit record'): EditInput => ({
  op: 'add_element',
  diagram: 'diagram-main',
  element: {
    kind: 'flow',
    id: 'element-audit-flow',
    name,
    source: { kind: 'attached', element: 'element-api' },
    target: { kind: 'attached', element: target },
  },
});

describe('what add_element refuses', () => {
  it.each<{
    readonly name: string;
    readonly edit: EditInput;
    readonly failure: OperationFailure;
  }>([
    {
      name: 'an element whose name is white space',
      edit: {
        op: 'add_element',
        diagram: 'diagram-main',
        element: {
          kind: 'actor',
          id: 'element-auditor',
          name: ' ',
          placement: 'auto',
        },
      },
      failure: OperationFailure.EmptyName({
        elementId: elementId('element-auditor'),
      }),
    },
    {
      name: 'a flow ending on a text note',
      edit: addedFlowTo('element-note'),
      failure: OperationFailure.InvalidFlowEndpoint({
        side: 'target',
        reference: elementId('element-note'),
      }),
    },
    {
      name: 'a flow whose two ends attach to one element',
      edit: addedFlowTo('element-api'),
      failure: OperationFailure.InvalidFlowEndpoint({
        side: 'source',
        reference: elementId('element-api'),
      }),
    },
  ])(
    'refuses $name as the model does, and writes nothing',
    ({ edit, failure }) => {
      const attempted = attempt();
      const before = attempted.bytes(modelFile);
      const refused = attempted.edit(
        modelFile,
        revisionIn(attempted, modelFile),
        [edit],
      );
      expect(attempted.bytes(modelFile)).toEqual(before);
      expect(
        Result.isFailure(refused) ? refused.failure[1] : undefined,
      ).toEqual(describeOperationFailure(failure));
    },
  );
});

describe('what a flow left unlabelled writes', () => {
  it.each<{ readonly name: string; readonly edit: EditInput }>([
    { name: 'add_element', edit: addedFlowTo('element-db', '') },
    {
      name: 'rename_element',
      edit: { op: 'rename_element', element: 'element-audit-flow', name: '' },
    },
  ])('$name writes a flow with an empty name', ({ edit }) => {
    const attempted = attempt();
    const added = edit.op === 'add_element' ? [] : [addedFlowTo('element-db')];
    const written = attempted.edit(
      modelFile,
      revisionIn(attempted, modelFile),
      [...added, edit],
    );
    expect(Result.isSuccess(written)).toBe(true);
    expect(
      drawnAcross(heldModel(attempted)).find(
        ({ id }) => id === 'element-audit-flow',
      )?.name,
    ).toBe('');
  });
});

describe('what add_assumption writes', () => {
  it('refuses an assumption that links no threat and does not apply to the model, and writes nothing', () => {
    const attempted = attempt();
    const before = attempted.bytes(modelFile);
    const refused = attempted.edit(
      modelFile,
      revisionIn(attempted, modelFile),
      [addedBackups({})],
    );
    expect(attempted.bytes(modelFile)).toEqual(before);
    expect(Result.isFailure(refused) ? refused.failure[1] : undefined).toEqual(
      describeOperationFailure(
        OperationFailure.AssumptionWithoutReference({
          assumptionId: assumptionId('assumption-backups'),
        }),
      ),
    );
  });

  it('adds an unconfirmed assumption with no model link where neither is given', () => {
    const attempted = attempt();
    const applied = attempted.edit(
      modelFile,
      revisionIn(attempted, modelFile),
      [addedBackups({ threats: ['threat-tamper-order'] })],
    );
    expect(Result.getOrUndefined(applied)?.divergences).toEqual([]);
    expect(backupsIn(attempted)).toMatchObject({
      status: 'unconfirmed',
      appliesToModel: false,
    });
  });

  it('adds the status a call gives', () => {
    const attempted = attempt();
    attempted.edit(modelFile, revisionIn(attempted, modelFile), [
      addedBackups({ threats: ['threat-tamper-order'], status: 'valid' }),
    ]);
    expect(backupsIn(attempted)?.status).toEqual('valid');
  });

  it('adds an assumption that applies to the model and links no threat', () => {
    const attempted = attempt();
    attempted.edit(modelFile, revisionIn(attempted, modelFile), [
      addedBackups({ appliesToModel: true }),
    ]);
    expect(backupsIn(attempted)).toMatchObject({
      threats: [],
      appliesToModel: true,
    });
  });
});

const onDb = (applied: readonly BatchInput[]) => {
  const attempted = attempt();
  const result = attempted.edit(
    modelFile,
    revisionIn(attempted, modelFile),
    applied,
  );
  return { attempted, result };
};

describe('what an assumption linking elements writes', () => {
  it('adds an assumption on an element alone, and states its element links in the file', () => {
    const { attempted, result } = onDb([
      {
        op: 'add_assumption',
        assumption: {
          id: 'assumption-backups',
          prose: 'Backups are encrypted with the same key policy.',
          threats: [],
          elements: ['element-db'],
        },
      },
    ]);
    expect(Result.isSuccess(result)).toBe(true);
    expect(backupsIn(attempted)).toMatchObject({
      threats: [],
      elements: ['element-db'],
      appliesToModel: false,
    });
    expect(attempted.bytes(modelFile).toString()).toContain(
      '    elements:\n      - element-db\n',
    );
  });

  it('refuses a link to an element the model does not hold once the batch ends, and writes nothing', () => {
    const { attempted, result } = onDb([
      {
        op: 'put',
        record: 'assumption',
        id: 'assumption-managed-db',
        elements: ['element-absent'],
      },
    ]);
    expect(Result.isFailure(result)).toBe(true);
    expect(heldModel(attempted)?.assumptions[0]?.elements).toEqual([]);
  });

  it('keeps the element links on a put that leaves `elements` out', () => {
    const { attempted } = onDb([
      {
        op: 'put',
        record: 'assumption',
        id: 'assumption-managed-db',
        elements: ['element-db'],
      },
      {
        op: 'put',
        record: 'assumption',
        id: 'assumption-managed-db',
        status: 'invalidated',
      },
    ]);
    expect(heldModel(attempted)?.assumptions[0]).toMatchObject({
      status: 'invalidated',
      elements: ['element-db'],
    });
  });

  it('culls an assumption whose last reference was the element removed, and names it', () => {
    const { result } = onDb([
      {
        op: 'put',
        record: 'assumption',
        id: 'assumption-managed-db',
        elements: ['element-db'],
      },
      {
        op: 'put',
        record: 'assumption',
        id: 'assumption-managed-db',
        threats: [],
      },
      { op: 'remove_element', element: 'element-db' },
    ]);
    expect(Result.getOrUndefined(result)?.culled).toEqual([
      { kind: 'assumption', id: 'assumption-managed-db' },
    ]);
  });
});

const replay = {
  op: 'add_threat',
  threat: {
    id: 'threat-replay',
    title: 'Order replay',
    category: { methodology: 'STRIDE', category: 'repudiation' },
    severity: 'low',
    status: 'open',
    description: '',
    elements: [],
  },
} satisfies EditInput;

describe('a mitigation shared between threats and unlinked from both', () => {
  const attempted = attempt();
  const linked = attempted.edit(modelFile, revisionIn(attempted, modelFile), [
    replay,
    {
      op: 'put',
      record: 'mitigation',
      id: 'mitigation-tls',
      threats: ['threat-tamper-order', 'threat-replay'],
    },
  ]);
  const readOn = (ref: string) =>
    Result.getOrUndefined(
      getThreat(attempted.workspace, { file: modelFile, ref }),
    )?.mitigations.map(({ id }) => id);
  const onEither = [readOn('threat-tamper-order'), readOn('threat-replay')];
  const unlinked = attempted.edit(
    modelFile,
    revisionIn(attempted, modelFile),
    [['threat-replay'], []].map((threats): BatchInput => ({
      op: 'put',
      record: 'mitigation',
      id: 'mitigation-tls',
      threats,
    })),
  );

  it('is read on either threat once linked to the second', () => {
    expect(Result.isSuccess(linked)).toBe(true);
    expect(onEither).toEqual([['mitigation-tls'], ['mitigation-tls']]);
  });

  it('leaves the file and is named culled once unlinked from its last threat', () => {
    expect(Result.getOrUndefined(unlinked)?.culled).toEqual([
      { kind: 'mitigation', id: 'mitigation-tls' },
    ]);
    expect(heldModel(attempted)?.mitigations).toEqual([]);
  });
});

describe('an assumption applied to the model and unlinked', () => {
  const attempted = attempt();
  const managedDb = () =>
    heldModel(attempted)?.assumptions.find(
      ({ id }) => id === 'assumption-managed-db',
    );
  const applied = attempted.edit(modelFile, revisionIn(attempted, modelFile), [
    {
      op: 'put',
      record: 'assumption',
      id: 'assumption-managed-db',
      appliesToModel: true,
    },
    {
      op: 'put',
      record: 'assumption',
      id: 'assumption-managed-db',
      threats: [],
    },
  ]);
  const kept = managedDb();
  const taken = attempted.edit(modelFile, revisionIn(attempted, modelFile), [
    {
      op: 'put',
      record: 'assumption',
      id: 'assumption-managed-db',
      appliesToModel: false,
    },
  ]);

  it('stays in the file and is named nowhere once its last threat link goes', () => {
    expect(Result.getOrUndefined(applied)?.culled).toEqual([]);
    expect(kept).toMatchObject({ threats: [], appliesToModel: true });
  });

  it('leaves the file and is named culled once its model link goes too', () => {
    expect(Result.getOrUndefined(taken)?.culled).toEqual([
      { kind: 'assumption', id: 'assumption-managed-db' },
    ]);
    expect(managedDb()).toBeUndefined();
  });
});

describe('a link to what the model does not hold', () => {
  const refusals: readonly (BatchInput & { readonly record?: string })[] = [
    {
      op: 'put',
      record: 'mitigation',
      id: 'mitigation-absent',
      threats: ['threat-tamper-order'],
    },
    {
      op: 'put',
      record: 'assumption',
      id: 'assumption-managed-db',
      threats: ['threat-tamper-order', 'threat-absent'],
    },
  ];

  for (const refused of refusals) {
    it(`refuses one on a held or a new ${String(refused.record)} and writes nothing`, () => {
      const attempted = attempt();
      const before = attempted.bytes(modelFile);
      const outcome = attempted.edit(
        modelFile,
        revisionIn(attempted, modelFile),
        [renaming, refused],
      );
      expect(
        Result.isFailure(outcome) ? outcome.failure[0] : undefined,
      ).toContain('index 1 (put) was refused');
      expect(attempted.bytes(modelFile)).toEqual(before);
    });
  }
});

const flagsOf = (attempted: ReturnType<typeof attempt>) =>
  Result.getOrUndefined(
    searchThreats(attempted.workspace, {
      file: modelFile,
      response_format: 'concise',
    }),
  )?.threats.map(({ id, status, flags }) => ({ id, status, flags }));

describe('what a status edit does to the flags a search reads', () => {
  it('clears the mitigated-without-implemented-work flag once the only mitigation is implemented', () => {
    const attempted = attempt();
    attempted.edit(modelFile, revisionIn(attempted, modelFile), [
      {
        op: 'put',
        record: 'threat',
        id: 'threat-tamper-order',
        status: 'mitigated',
      },
    ]);
    const flagged = flagsOf(attempted);
    attempted.edit(modelFile, revisionIn(attempted, modelFile), [
      {
        op: 'put',
        record: 'mitigation',
        id: 'mitigation-tls',
        status: 'implemented',
      },
    ]);
    expect([flagged, flagsOf(attempted)]).toEqual([
      [
        {
          id: 'threat-tamper-order',
          status: 'mitigated',
          flags: ['mitigated-without-implemented-work'],
        },
      ],
      [{ id: 'threat-tamper-order', status: 'mitigated' }],
    ]);
  });

  it('raises no flag for an invalidated assumption that applies to the model and links no threat', () => {
    const attempted = attempt();
    const applied = attempted.edit(
      modelFile,
      revisionIn(attempted, modelFile),
      [
        addedBackups({ appliesToModel: true }),
        {
          op: 'put',
          record: 'assumption',
          id: 'assumption-backups',
          status: 'invalidated',
        },
      ],
    );
    expect(Result.isSuccess(applied)).toBe(true);
    expect(flagsOf(attempted)).toEqual([
      { id: 'threat-tamper-order', status: 'open' },
    ]);
  });
});

const replacedTamperOrder = (elements: readonly string[]): EditInput => ({
  op: 'replace_threat',
  threat: {
    id: 'threat-tamper-order',
    title: 'Order tampering in transit',
    category: { methodology: 'STRIDE', category: 'tampering' },
    severity: 'high',
    status: 'open',
    description: 'An order can be altered between the customer and the API.',
    elements: [...elements],
    appliesToModel: false,
  },
});

describe('the records and threats a batch culls', () => {
  it('names each record a removed threat took with it, in its lines too', () => {
    const attempted = attempt();
    const applied = attempted.edit(
      modelFile,
      revisionIn(attempted, modelFile),
      [{ op: 'remove_threat', threat: 'threat-tamper-order' }],
    );
    expect(Result.getOrUndefined(applied)?.culled).toEqual([
      { kind: 'mitigation', id: 'mitigation-tls' },
      { kind: 'assumption', id: 'assumption-managed-db' },
    ]);
    expect(textOf(applied)).toEqual(
      expect.arrayContaining([
        'mitigation "mitigation-tls"',
        'assumption "assumption-managed-db"',
      ]),
    );
  });

  it('names a threat a detach left attached to nothing, with what it took', () => {
    const attempted = attempt();
    const applied = attempted.edit(
      modelFile,
      revisionIn(attempted, modelFile),
      [['element-order-flow'], []].map((elements): BatchInput => ({
        op: 'put',
        record: 'threat',
        id: 'threat-tamper-order',
        elements,
      })),
    );
    expect(
      Result.getOrUndefined(applied)?.culledThreats.map(({ id }) => id),
    ).toEqual(['threat-tamper-order']);
    expect(Result.getOrUndefined(applied)?.culled).toEqual([
      { kind: 'mitigation', id: 'mitigation-tls' },
      { kind: 'assumption', id: 'assumption-managed-db' },
    ]);
    expect(heldModel(attempted)?.threats).toEqual([]);
    expect(textOf(applied)).toEqual(
      expect.arrayContaining([
        'threats culled:',
        'threat 1 ("threat-tamper-order"): Order tampering in transit',
      ]),
    );
  });

  it('names a threat whose last attachment a removed element was', () => {
    const attempted = attempt();
    const applied = attempted.edit(
      modelFile,
      revisionIn(attempted, modelFile),
      ['element-api', 'element-order-flow'].map((element): EditInput => ({
        op: 'remove_element',
        element,
      })),
    );
    expect(
      Result.getOrUndefined(applied)?.culledThreats.map(({ id }) => id),
    ).toEqual(['threat-tamper-order']);
  });

  it('names a threat a replace left attached to nothing, with what it took', () => {
    const attempted = attempt();
    const applied = attempted.edit(
      modelFile,
      revisionIn(attempted, modelFile),
      [replacedTamperOrder([])],
    );
    expect(
      Result.getOrUndefined(applied)?.culledThreats.map(({ id }) => id),
    ).toEqual(['threat-tamper-order']);
    expect(Result.getOrUndefined(applied)?.culled).toEqual([
      { kind: 'mitigation', id: 'mitigation-tls' },
      { kind: 'assumption', id: 'assumption-managed-db' },
    ]);
    expect(heldModel(attempted)?.threats).toEqual([]);
    expect(textOf(applied)).toEqual(
      expect.arrayContaining([
        'threats culled:',
        'threat 1 ("threat-tamper-order"): Order tampering in transit',
      ]),
    );
  });

  it('keeps a threat a replace leaves attached to something', () => {
    const attempted = attempt();
    const applied = attempted.edit(
      modelFile,
      revisionIn(attempted, modelFile),
      [replacedTamperOrder(['element-api'])],
    );
    expect(Result.getOrUndefined(applied)?.culledThreats).toEqual([]);
    expect(heldModel(attempted)?.threats.map(({ id }) => id)).toContain(
      'threat-tamper-order',
    );
  });

  it('refuses a later edit to a threat a replace culled, as unknown', () => {
    const attempted = attempt();
    const refused = refusalOf(
      attempted.edit(modelFile, revisionIn(attempted, modelFile), [
        replacedTamperOrder([]),
        { op: 'remove_threat', threat: 'threat-tamper-order' },
      ]),
    );
    expect(refused.join('\n')).toContain('index 1');
    expect(refused.join('\n')).toContain(
      'holds no threat "threat-tamper-order"',
    );
  });

  it('names no threat a remove_threat took, nor one detached from one element of two', () => {
    const attempted = attempt();
    const applied = attempted.edit(
      modelFile,
      revisionIn(attempted, modelFile),
      [
        {
          op: 'put',
          record: 'threat',
          id: 'threat-tamper-order',
          elements: ['element-order-flow'],
        },
        { op: 'remove_threat', threat: 'threat-tamper-order' },
      ],
    );
    expect(Result.getOrUndefined(applied)?.culledThreats).toEqual([]);
  });

  it('names neither an explicitly removed record nor one the batch added and culled', () => {
    const attempted = attempt();
    const applied = attempted.edit(
      modelFile,
      revisionIn(attempted, modelFile),
      [
        { op: 'remove_mitigation', mitigation: 'mitigation-tls' },
        addedMitigation('threat-tamper-order'),
        { op: 'remove_assumption', assumption: 'assumption-managed-db' },
        { op: 'remove_threat', threat: 'threat-tamper-order' },
      ],
    );
    expect(Result.getOrUndefined(applied)?.culled).toEqual([]);
  });
});

const tlsOn = (threat: string): EditInput => ({
  op: 'add_mitigation',
  mitigation: {
    id: 'mitigation-tls',
    title: 'TLS on the order flow',
    prose: 'Terminate TLS at the perimeter and pin the certificate.',
    status: 'proposed',
    threats: [threat],
  },
});

const culledBy = (edits: readonly EditInput[]) => {
  const attempted = attempt();
  return Result.getOrUndefined(
    attempted.edit(modelFile, revisionIn(attempted, modelFile), edits),
  )?.culled;
};

describe('the records a batch culls and adds back', () => {
  it('names a record a removed threat culled, though a later edit adds it back', () => {
    expect(
      culledBy([
        replay,
        { op: 'remove_threat', threat: 'threat-tamper-order' },
        tlsOn('threat-replay'),
      ]),
    ).toEqual([
      { kind: 'mitigation', id: 'mitigation-tls' },
      { kind: 'assumption', id: 'assumption-managed-db' },
    ]);
  });

  it('names a record the file held that the batch removed, added back and then culled', () => {
    expect(
      culledBy([
        { op: 'remove_mitigation', mitigation: 'mitigation-tls' },
        tlsOn('threat-tamper-order'),
        { op: 'remove_assumption', assumption: 'assumption-managed-db' },
        { op: 'remove_threat', threat: 'threat-tamper-order' },
      ]),
    ).toEqual([{ kind: 'mitigation', id: 'mitigation-tls' }]);
  });
});

describe('what the flow direction and metadata ops write', () => {
  it('makes a flow bidirectional and keeps the threats attached to it', () => {
    const attempted = attempt();
    attempted.edit(modelFile, revisionIn(attempted, modelFile), [
      {
        op: 'set_flow_direction',
        element: 'element-order-flow',
        bidirectional: true,
      },
    ]);
    const model = heldModel(attempted);
    expect(
      drawnAt(model).find((element) => element.id === 'element-order-flow'),
    ).toMatchObject({ bidirectional: true });
    expect(
      model?.threats.find((threat) => threat.id === 'threat-tamper-order')
        ?.elements,
    ).toContain('element-order-flow');
  });

  const metadata = {
    title: 'Clinic booking, second pass',
    owner: 'Jonas Lindqvist',
    description: 'Reviewed with the platform team.\nSecond line.',
    contributors: ['Alexandra de Wit', 'Jonas Lindqvist', ''],
  };

  for (const file of [modelFile, dragonFile]) {
    it(`carries every metadata field through a ${file} write and back`, () => {
      const attempted = attempt();
      const applied = attempted.edit(file, revisionIn(attempted, file), [
        { op: 'set_model_metadata', ...metadata },
      ]);
      expect(heldModel(attempted, file)?.metadata).toEqual(metadata);
      expect(Result.getOrUndefined(applied)?.divergences).toEqual([]);
    });
  }
});

describe('what the flow end, reversal and boundary shape ops write', () => {
  it('reverses a flow, frees its attached end and moves its free one, and turns a box boundary into a curve, in one batch', () => {
    const attempted = attempt();
    attempted.edit(modelFile, revisionIn(attempted, modelFile), [
      {
        op: 'set_flow_waypoints',
        element: 'element-order-flow',
        waypoints: [
          { x: 200, y: 140 },
          { x: 240, y: 200 },
        ],
      },
      { op: 'reverse_flow', element: 'element-order-flow' },
      {
        op: 'set_flow_end_position',
        element: 'element-order-flow',
        side: 'target',
        position: { x: 60, y: 200 },
      },
      {
        op: 'set_flow_end_position',
        element: 'element-order-flow',
        side: 'source',
        position: { x: 300, y: 180 },
      },
      {
        op: 'set_boundary_shape',
        element: 'element-perimeter',
        shape: perimeterCurve,
      },
    ]);
    const elements = drawnAcross(heldModel(attempted));
    expect(
      elements.find((element) => element.id === 'element-order-flow'),
    ).toMatchObject({
      source: { kind: 'free', position: { x: 300, y: 180 } },
      target: { kind: 'free', position: { x: 60, y: 200 } },
      waypoints: [
        { x: 240, y: 200 },
        { x: 200, y: 140 },
      ],
    });
    expect(
      elements.find((element) => element.id === 'element-perimeter'),
    ).toMatchObject({ shape: perimeterCurve });
  });
});

const elementsIn = (attempted: ReturnType<typeof attempt>, file: string) =>
  drawnAcross(heldModel(attempted, file));

describe('what set_element_details writes', () => {
  for (const [file, id] of [
    [modelFile, 'element-db'],
    [dragonFile, 'store-archive'],
  ] as const) {
    it(`rewords an element of ${file} and clears its scope flag in place, keeping its reason`, () => {
      const attempted = attempt();
      const before = elementsIn(attempted, file);
      attempted.edit(file, revisionIn(attempted, file), [
        {
          op: 'set_element_details',
          element: id,
          description: 'Reworded on review.',
          outOfScope: false,
        },
      ]);
      const after = elementsIn(attempted, file);
      expect(after.map((element) => element.id)).toEqual(
        before.map((element) => element.id),
      );
      expect(after.find((element) => element.id === id)).toEqual({
        ...before.find((element) => element.id === id),
        description: 'Reworded on review.',
        outOfScope: false,
      });
    });
  }
});

const accentsOf = (
  attempted: ReturnType<typeof attempt>,
  file: string,
  ids: readonly string[],
) =>
  elementsIn(attempted, file)
    .filter((element) => ids.includes(element.id))
    .map((element) => element.accent);

describe('what set_accent writes', () => {
  it('gives every element named the key in the native file, a text note included, and clears it again with none', () => {
    const attempted = attempt();
    const named = [
      'element-api',
      'element-order-flow',
      'element-perimeter',
      'element-note',
    ];
    const before = attempted.bytes(modelFile).toString('utf8');
    const set = attempted.edit(modelFile, revisionIn(attempted, modelFile), [
      { op: 'set_accent', elements: named, accent: 'l2' },
    ]);
    expect(Result.getOrUndefined(set)?.divergences).toEqual([]);
    expect(accentsOf(attempted, modelFile, named)).toEqual([
      'l2',
      'l2',
      'l2',
      'l2',
    ]);
    attempted.edit(modelFile, revisionIn(attempted, modelFile), [
      { op: 'set_accent', elements: named, accent: 'none' },
    ]);
    expect(attempted.bytes(modelFile).toString('utf8')).toBe(before);
  });

  it('refuses accents in a Threat Dragon file, and writes none', () => {
    const attempted = attempt();
    expect(
      refusedAsNotKept(attempted, [
        {
          op: 'set_accent',
          elements: ['store-archive', 'process-booking'],
          accent: 's3',
        },
      ])[0],
    ).toContain('makes the model hold: accents.');
    expect(
      accentsOf(attempted, dragonFile, ['store-archive', 'process-booking']),
    ).toEqual([undefined, undefined]);
  });
});

const droppedOnRereadOf = (
  attempted: ReturnType<typeof attempt>,
  file: string,
) =>
  Result.getOrUndefined(
    readAnyFormat(attempted.bytes(file).toString('utf8')),
  )?.divergences.filter(unreadByThisVersion);

describe('what an edit does with what this version cannot read', () => {
  it.each([
    {
      name: 'undeclared.yaml',
      text: undeclaredYaml,
      named: `the key ${undeclaredPath}`,
    },
    {
      name: 'undeclared.json',
      text: undeclaredDragonJson,
      named: 'the key glow',
    },
    { name: 'accent.yaml', text: unknownAccentYaml, named: 'the accent "q9"' },
    {
      name: 'note-accent.yaml',
      text: unknownNoteAccentYaml,
      named: 'the accent "q9"',
    },
  ])(
    'refuses $name, naming what the write would drop, and writes nothing',
    ({ name, text, named }) => {
      const attempted = attempt();
      const file = attempted.place(name, text);
      const before = attempted.bytes(file);
      const refused = refusalOf(
        attempted.edit(file, revisionIn(attempted, file), [renaming]),
      );
      expect(attempted.bytes(file)).toEqual(before);
      expect(refused.join('\n')).toContain(named);
      expect(refused.join('\n')).toContain('dropUndeclared');
    },
  );

  it.each([
    {
      name: 'undeclared.yaml',
      text: undeclaredYaml,
      code: 'key-undeclared',
      named: `the key ${undeclaredPath}`,
    },
    {
      name: 'accent.yaml',
      text: unknownAccentYaml,
      code: 'accent-unknown',
      named: 'the accent "q9"',
    },
  ])(
    'writes $name without what it drops where the call says to, and names it as dropped',
    ({ name, text, code, named }) => {
      const attempted = attempt();
      const file = attempted.place(name, text);
      const applied = attempted.edit(
        file,
        revisionIn(attempted, file),
        [renaming],
        { dropUndeclared: true },
      );
      expect(
        Result.getOrUndefined(applied)?.dropped.map(
          ({ detail }) => detail.code,
        ),
      ).toEqual([code]);
      expect(textOf(applied).join('\n')).toContain(named);
      expect(droppedOnRereadOf(attempted, file)).toEqual([]);
      expect(
        drawnAt(heldModel(attempted, file)).find(
          (element) => element.id === 'element-db',
        )?.name,
      ).toBe('Order store');
    },
  );

  it('answers a stale revision before what the write would drop', () => {
    const attempted = attempt();
    const file = attempted.place('undeclared.yaml', undeclaredYaml);
    const refused = refusalOf(
      attempted.edit(file, staleRevision, [renaming]),
    ).join('\n');
    expect(refused).toContain('changed since the read this call quoted');
    expect(refused).not.toContain('dropUndeclared');
  });

  it('writes a version 1 file back as version 2, whose migration narrows what it holds', () => {
    const attempted = attempt();
    const file = attempted.place(
      'version-1.yaml',
      readFileSync(testDataPath('saerskriven/saerskriven-v0.3.0.yaml'), 'utf8'),
    );
    const applied = attempted.edit(file, revisionIn(attempted, file), [
      { op: 'set_model_metadata', title: 'Saerskriven, migrated' },
    ]);
    expect(Result.getOrUndefined(applied)?.dropped).toEqual([]);
    expect(
      attempted.bytes(file).toString('utf8').startsWith('formatVersion: 2\n'),
    ).toBe(true);
  });

  it('writes a version 3 file version 2 holds back as version 2, which moves it nowhere', () => {
    const attempted = attempt();
    const file = attempted.place(
      'version-3.yaml',
      readFileSync(
        testDataPath('saerskriven/feature-complete-v3.yaml'),
        'utf8',
      ),
    );
    const applied = attempted.edit(file, revisionIn(attempted, file), [
      { op: 'set_model_metadata', title: 'Clinic booking, edited' },
    ]);
    expect(Result.getOrUndefined(applied)?.movedToVersion3).toBe(false);
    expect(
      attempted.bytes(file).toString('utf8').startsWith('formatVersion: 2\n'),
    ).toBe(true);
  });

  it('marks a key spelled as a line of the result as the key it is', () => {
    const attempted = attempt();
    const file = attempted.place(
      'forged.yaml',
      `${JSON.stringify(forgedLine)}: true\n${undeclaredYaml}`,
    );
    const quoted = revisionIn(attempted, file);
    expect(
      forgedLinesIn(refusalOf(attempted.edit(file, quoted, [renaming]))),
    ).toEqual([]);
    expect(
      forgedLinesIn(
        textOf(
          attempted.edit(file, quoted, [renaming], { dropUndeclared: true }),
        ),
      ),
    ).toEqual([]);
  });
});

describe('what links write', () => {
  const source = { label: 'Order API source', url: 'https://git.test/api.ts' };
  const ticket = { label: 'Ticket 12', url: 'http://tracker.test/12' };

  it('sets an element links with set_element_details, states them in the file, and empties them with []', () => {
    const attempted = attempt();
    attempted.edit(modelFile, revisionIn(attempted, modelFile), [
      { op: 'set_element_details', element: 'element-db', links: [source] },
    ]);
    expect(
      elementsIn(attempted, modelFile).find(({ id }) => id === 'element-db')
        ?.links,
    ).toEqual([source]);
    expect(attempted.bytes(modelFile).toString()).toContain(
      '        links:\n          - label: Order API source\n            url: https://git.test/api.ts\n',
    );
    attempted.edit(modelFile, revisionIn(attempted, modelFile), [
      { op: 'set_element_details', element: 'element-db', links: [] },
    ]);
    expect(attempted.bytes(modelFile).toString()).not.toContain('links:');
  });

  it('adds a mitigation with links, keeps them on a put that leaves them out, and takes them off with []', () => {
    const attempted = attempt();
    const replaced = (links?: readonly (typeof source)[]): BatchInput => ({
      op: 'put',
      record: 'mitigation',
      id: 'mitigation-audit-log',
      title: 'Audit log, reviewed',
      ...(links === undefined ? {} : { links: [...links] }),
    });
    const added = addedMitigation('threat-tamper-order');
    attempted.edit(modelFile, revisionIn(attempted, modelFile), [
      added.op === 'add_mitigation'
        ? { ...added, mitigation: { ...added.mitigation, links: [source] } }
        : added,
      replaced(),
    ]);
    const audit = () =>
      heldModel(attempted)?.mitigations.find(
        ({ id }) => id === 'mitigation-audit-log',
      );
    expect(audit()).toMatchObject({
      title: 'Audit log, reviewed',
      links: [source],
    });
    attempted.edit(modelFile, revisionIn(attempted, modelFile), [replaced([])]);
    expect(audit()?.links).toBeUndefined();
  });

  it('keeps a threat and an assumption links on a replace that leaves them out', () => {
    const attempted = attempt();
    attempted.edit(modelFile, revisionIn(attempted, modelFile), [
      secondThreatWith([ticket]),
      {
        op: 'put',
        record: 'threat',
        id: 'threat-replayed-order',
        title: 'Replayed order, reworded',
      },
      {
        op: 'put',
        record: 'assumption',
        id: 'assumption-managed-db',
        links: [source],
      },
      {
        op: 'put',
        record: 'assumption',
        id: 'assumption-managed-db',
        prose: 'Reworded.',
      },
    ]);
    const model = heldModel(attempted);
    expect(
      model?.threats.find(({ id }) => id === 'threat-replayed-order'),
    ).toMatchObject({ title: 'Replayed order, reworded', links: [ticket] });
    expect(model?.assumptions[0]).toMatchObject({
      prose: 'Reworded.',
      links: [source],
    });
  });

  it.each([
    ['an address that is not web', 'ftp://files.test/a'],
    ['a user name and password', 'https://me:secret@git.test/a'],
    ['white space', 'https://git.test/a b'],
  ])('refuses a link holding %s before anything runs', (_, url) => {
    expect(
      refusalOf(
        readChanges([
          {
            op: 'put',
            record: 'element',
            id: 'element-db',
            links: [{ label: 'Source', url }],
          },
        ]),
      )[1],
    ).toMatch(/^links\.0\.url: /u);
  });

  it('refuses links in a Threat Dragon file', () => {
    expect(
      refusedAsNotKept(attempt(), [
        {
          op: 'set_element_details',
          element: 'store-archive',
          links: [source, ticket],
        },
      ])[0],
    ).toContain('makes the model hold: links.');
  });
});

function secondThreatWith(
  links: readonly { readonly label: string; readonly url: string }[],
): EditInput {
  return {
    op: 'add_threat',
    threat: {
      id: 'threat-replayed-order',
      title: 'Replayed order',
      category: { methodology: 'STRIDE', category: 'spoofing' },
      severity: 'medium',
      status: 'open',
      description: 'A captured order is submitted a second time.',
      elements: ['element-api'],
      links: [...links],
    },
  };
}

describe('what tags write', () => {
  it('sets an element tags with set_element_details, trimmed and once each, keeps them where left out, and empties them with []', () => {
    const attempted = attempt();
    attempted.edit(modelFile, revisionIn(attempted, modelFile), [
      {
        op: 'set_element_details',
        element: 'element-db',
        tags: [' v2 ', 'v2', 'V2'],
      },
      { op: 'set_element_details', element: 'element-db', description: 'DB' },
    ]);
    expect(
      elementsIn(attempted, modelFile).find(({ id }) => id === 'element-db')
        ?.tags,
    ).toEqual(['v2', 'V2']);
    expect(attempted.bytes(modelFile).toString()).toContain(
      '        tags:\n          - v2\n          - V2\n',
    );
    attempted.edit(modelFile, revisionIn(attempted, modelFile), [
      { op: 'set_element_details', element: 'element-db', tags: [] },
    ]);
    expect(attempted.bytes(modelFile).toString()).not.toContain('tags:');
  });

  it('adds a threat with tags and keeps them on a put that leaves them out', () => {
    const attempted = attempt();
    const added = secondThreatWith([]);
    attempted.edit(modelFile, revisionIn(attempted, modelFile), [
      added.op === 'add_threat'
        ? { ...added, threat: { ...added.threat, tags: ['team', ' team'] } }
        : added,
      {
        op: 'put',
        record: 'threat',
        id: 'threat-replayed-order',
        title: 'Replayed order, reworded',
      },
    ]);
    const replayed = () =>
      heldModel(attempted)?.threats.find(
        ({ id }) => id === 'threat-replayed-order',
      );
    expect(replayed()).toMatchObject({
      title: 'Replayed order, reworded',
      tags: ['team'],
    });
  });

  it.each([
    ['white space alone', '  '],
    ['two lines', 'one\ntwo'],
    ['more than 64 characters', 'a'.repeat(65)],
  ])('refuses a tag of %s before anything runs', (_, tag) => {
    expect(
      refusalOf(
        readChanges([
          {
            op: 'put',
            record: 'element',
            id: 'element-db',
            tags: [tag],
          },
        ]),
      )[1],
    ).toMatch(/^tags\.0: /u);
  });

  it('refuses tags in a Threat Dragon file', () => {
    expect(
      refusedAsNotKept(attempt(), [
        { op: 'set_element_details', element: 'store-archive', tags: ['v2'] },
      ])[0],
    ).toContain('makes the model hold: tags.');
  });
});
