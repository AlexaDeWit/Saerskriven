import { threatDragonCodec, type RetainedSource } from '@saerskriven/formats';
import {
  elementOf,
  type DiagramId,
  type DrawnElement,
  type DrawnModelInput,
  type Element,
  type ElementId,
  type Model,
  type Point,
  type Threat,
} from '@saerskriven/model';
import {
  assumptionId,
  diagramId,
  elementId,
  drawnAt,
  heldElement,
  drawnFixture,
  mitigationId,
  threatId,
  validModel,
} from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import {
  recoverySnapshot,
  recoverySnapshotSchema,
  type RecoverySnapshot,
  type RestoreMark,
} from './recovery-storage.js';
import { Action } from './actions.js';
import { placeholderIn, type FileLifecycle, type State } from './state.js';
import { modelStore } from './store.js';

/** The model a new session starts on in the language the specs run in. */
export const placeholderModel = placeholderIn('en-CA');

/**
 * A file in the native format that retained no document, which is what a
 * save into a format a model was not read from has to merge onto.
 */
export const nativeSource: RetainedSource = {
  format: 'saerskriven-yaml',
  document: undefined,
};

const foreignText = JSON.stringify({
  version: '2.0',
  summary: { title: 'Store fixture' },
  detail: {
    diagrams: [
      {
        id: 0,
        title: 'Main',
        diagramType: 'STRIDE',
        cells: [
          {
            id: 'actor-reader',
            shape: 'actor',
            position: { x: 0, y: 0 },
            size: { width: 120, height: 60 },
            data: {
              type: 'tm.Actor',
              name: 'Reader',
              threats: [
                {
                  id: 'threat-tampering',
                  number: 1,
                  title: 'A reader edits a model they may only read',
                  modelType: 'STRIDE',
                  type: 'Tampering',
                  status: 'Open',
                  severity: 'Medium',
                  description: '',
                  mitigation: '',
                },
              ],
            },
          },
        ],
      },
    ],
  },
});

/** A Threat Dragon source carrying the document a real read retained. */
export const foreignSource: RetainedSource = {
  format: 'threat-dragon',
  document: Result.getOrThrowWith(
    threatDragonCodec.read(foreignText),
    () => new Error('The Threat Dragon fixture no longer reads.'),
  ).source,
};

/** The diagram every fixture element belongs to. */
export const mainDiagram = diagramId('diagram-main');

/** The actor the fixture threat is attached to. */
export const actorElement = elementId('actor-reader');

/** The process the fixture leaves unthreatened. */
export const processElement = elementId('process-studio');

/** The store the fixture leaves unthreatened. */
export const storeElement = elementId('store-models');

/** The one threat the fixture register holds. */
export const firstThreat = threatId('threat-tampering');

/** The diagram {@link twoDiagramModel} holds after {@link mainDiagram}. */
export const secondDiagram = diagramId('diagram-second');

/** The one element of {@link secondDiagram}. */
export const otherElement = elementId('actor-other');

const document: DrawnModelInput = {
  metadata: {
    title: 'Store fixture',
    owner: 'Saerskriven',
    description: '',
    contributors: [],
  },
  diagrams: [
    {
      id: mainDiagram,
      title: 'Main',
      elements: [
        {
          kind: 'actor',
          id: actorElement,
          name: 'Reader',
          description: '',
          outOfScope: false,
          reasonOutOfScope: '',
          position: { x: 0, y: 0 },
          size: { width: 120, height: 60 },
        },
        {
          kind: 'process',
          id: processElement,
          name: 'Studio',
          description: '',
          outOfScope: false,
          reasonOutOfScope: '',
          position: { x: 200, y: 0 },
          size: { width: 120, height: 60 },
        },
        {
          kind: 'store',
          id: storeElement,
          name: 'Models',
          description: '',
          outOfScope: false,
          reasonOutOfScope: '',
          position: { x: 400, y: 0 },
          size: { width: 120, height: 60 },
        },
      ],
    },
  ],
  threats: [
    {
      id: firstThreat,
      number: 1,
      title: 'A reader edits a model they may only read',
      category: { methodology: 'STRIDE', category: 'tampering' },
      severity: 'medium',
      status: 'open',
      description: '',
      elements: [actorElement],
      appliesToModel: false,
    },
  ],
  lastIssuedThreatNumber: 1,
  mitigations: [],
  assumptions: [],
};

/** The model the store specs edit: one diagram of three elements and one threat. */
export const sampleModel: Model = drawnFixture(document);

/** The fixture threat, as the register holds it. */
export const sampleThreat: Threat = sampleModel.threats[0];

/** The second threat {@link recordedModel} holds, on the process. */
export const secondThreat = threatId('threat-disclosure');

/** The mitigation {@link recordedModel} holds on the first threat. */
export const firstMitigation = mitigationId('mitigation-read-only');

/** The assumption {@link recordedModel} holds on the first threat. */
export const firstAssumption = assumptionId('assumption-signed-in');

/**
 * The sample model with a second threat, and one mitigation and one
 * assumption on the first threat alone, for the specs that edit records.
 */
export const recordedModel: Model = drawnFixture({
  ...document,
  threats: [
    ...document.threats,
    {
      ...document.threats[0],
      id: secondThreat,
      number: 2,
      title: 'A reader sees a model they were not shared',
      category: { methodology: 'STRIDE', category: 'information-disclosure' },
      elements: [processElement],
    },
  ],
  lastIssuedThreatNumber: 2,
  mitigations: [
    {
      id: firstMitigation,
      title: 'Read-only reader access',
      prose: '',
      status: 'proposed',
      threats: [firstThreat],
    },
  ],
  assumptions: [
    {
      id: firstAssumption,
      prose: 'Every editor is signed in.',
      status: 'unconfirmed',
      threats: [firstThreat],
      elements: [],
      appliesToModel: false,
    },
  ],
});

/**
 * The sample model with a second diagram of one actor after the first, for
 * the specs that switch between diagrams.
 */
export const twoDiagramModel: Model = drawnFixture({
  ...document,
  diagrams: [
    ...document.diagrams,
    {
      id: secondDiagram,
      title: 'Second',
      elements: [
        {
          kind: 'actor',
          id: otherElement,
          name: 'Other reader',
          description: '',
          outOfScope: false,
          reasonOutOfScope: '',
          position: { x: 0, y: 0 },
          size: { width: 120, height: 60 },
        },
      ],
    },
  ],
});

/** The sample model's element of `id`, or a process of that id where it holds none. */
export function sampleElement(id: ElementId): DrawnElement {
  return (
    drawnAt(sampleModel).find((element) => element.id === id) ??
    newProcess(id, 'Missing')
  );
}

/** A process the specs add, named by the caller so ids stay distinct. */
export function newProcess(
  id: string,
  name: string,
  position: Point = { x: 0, y: 200 },
): DrawnElement {
  return {
    kind: 'process',
    id: elementId(id),
    name,
    description: '',
    outOfScope: false,
    reasonOutOfScope: '',
    position,
    size: { width: 120, height: 60 },
  };
}

/** A text note the specs add, which draws prose rather than a name. */
export function newNote(id: string, text: string): DrawnElement {
  return {
    kind: 'text',
    id: elementId(id),
    name: 'Note',
    description: '',
    outOfScope: false,
    reasonOutOfScope: '',
    text,
    position: { x: 0, y: 320 },
    size: { width: 200, height: 40 },
  };
}

/**
 * A nameless process and a nameless trust boundary, each under the words a
 * spec title gives it: a masculine and a feminine kind in French, which a
 * message putting "de" or "à" before an element words apart.
 */
export const namelessElements: readonly (readonly [string, Element])[] = [
  ['nameless process', elementOf(newProcess('process-unnamed', ''))],
  [
    'nameless trust boundary',
    { ...heldElement(validModel, 'element-perimeter'), name: '' },
  ],
];

/**
 * {@link namelessElements} named, and a store whose name starts with a vowel,
 * which French would elide "de" before.
 */
export const namedElements: readonly (readonly [string, Element])[] = [
  ['named process', elementOf(newProcess('process-named', 'Studio'))],
  ['named trust boundary', heldElement(validModel, 'element-perimeter')],
  [
    'store whose name starts with a vowel',
    {
      ...elementOf(sampleElement(storeElement)),
      name: 'Entrepôt de commandes',
    },
  ],
];

/** A snapshot as recovery storage hands one back, parsed through the load path's schema. */
export function restorableSnapshot(
  present: Model,
  dirty: boolean,
  file: FileLifecycle,
  activeDiagram?: DiagramId,
): RecoverySnapshot {
  const parsed = recoverySnapshotSchema.safeParse(
    recoverySnapshot(present, dirty, file, activeDiagram),
  );
  if (!parsed.success) {
    throw new Error(
      `Snapshot fixture does not parse: ${parsed.error.issues
        .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
        .join('; ')}`,
    );
  }
  return parsed.data;
}

/** A restore mark held in memory, lowered unless `raised` says otherwise. */
export function memoryRestoreMark(raised = false): RestoreMark {
  let up = raised;
  return {
    raised: () => up,
    raise: () => {
      up = true;
    },
    lower: () => {
      up = false;
    },
  };
}

/** The model the store holds now. */
export const present = (): Model => modelStore.getState().present;

/** How many edits the store can undo. */
export const undoable = (): number => modelStore.getState().past.length;

/** How many elements a state's model holds, across all of its diagrams. */
export const elementCount = (state: State): number =>
  state.present.elements.length;

/** How many elements the store's model holds, across its diagrams. */
export const heldElements = (): number => elementCount(modelStore.getState());

/** Adds {@link newProcess} `process-added` to {@link mainDiagram}. */
export const addedProcess = Action.AddElement({
  diagramId: mainDiagram,
  element: newProcess('process-added', 'Added'),
  decimals: undefined,
});
