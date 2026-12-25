import { saerskrivenYamlCodec } from '@saerskriven/formats';
import type { Model } from '@saerskriven/model';
import {
  drawnFixture,
  testDataPath,
  validModelFixture,
} from '@saerskriven/model/fixtures';
import {
  copyFileSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import type { EditInput } from './batch.fixtures.js';
import { unclaimedFile, unclaimedYaml } from '../fixtures.js';

/** A revision no file on disk holds, so a write that quotes it is refused. */
export const staleRevision = `sha256:${'0'.repeat(64)}`;

/** A rename of the valid model's store, which every tree's model holds. */
export const renaming: EditInput = {
  op: 'rename_element',
  element: 'element-db',
  name: 'Order store',
};

/** {@link renaming} as a `saer_change` change. */
export const renamingChange = {
  op: 'put',
  record: 'element',
  id: 'element-db',
  name: 'Order store',
} as const;

/** The native model a tree holds, named by the spec that edits it. */
export const modelFile = 'model.yaml';

/** The Threat Dragon model a tree holds: the feature-complete file, copied. */
export const dragonFile = 'dragon.json';

/** The OTM example a tree holds, for the conversion tools. */
export const otmFile = 'source-otm.json';

/** The TM-BOM example a tree holds, for the conversion tools. */
export const tmbomFile = 'source-tmbom.json';

const draft = structuredClone(validModelFixture);

draft.diagrams[0].elements.push({
  kind: 'text',
  id: 'element-note',
  name: 'Reviewer note',
  description: '',
  outOfScope: false,
  reasonOutOfScope: '',
  position: { x: 40, y: 420 },
  size: { width: 200, height: 80 },
  text: 'Checked against the deployment diagram.',
});

draft.diagrams.push({
  id: 'diagram-empty',
  title: 'Nothing drawn yet',
  elements: [],
});

/**
 * The model the edit specs work over: the model package's own fixture with a
 * canvas note and an empty diagram beside it, which are what the note and
 * diagram edits need and what no other fixture holds.
 */
export const editableModel: Model = drawnFixture(draft);

const editableYaml = saerskrivenYamlCodec.write(editableModel).output;

const onElementNamed = (name: string, line: string): string =>
  editableYaml.replace(
    `        name: ${name}\n`,
    `        name: ${name}\n        ${line}\n`,
  );

/**
 * {@link editableModel} as a native file holding a key on its actor that the
 * wire schema does not declare, as a file a later release wrote can.
 */
export const undeclaredYaml = onElementNamed('Customer', 'glow: amber');

/** Where the key {@link undeclaredYaml} holds sits in its document. */
export const undeclaredPath = 'diagrams.0.elements.0.glow';

/**
 * {@link editableModel} as a native file whose actor holds an accent the
 * model has no key for, as a file a later release wrote can.
 */
export const unknownAccentYaml = onElementNamed('Customer', 'accent: q9');

/**
 * {@link editableModel} as a native file whose canvas note holds an accent
 * the model has no key for.
 */
export const unknownNoteAccentYaml = onElementNamed(
  'Reviewer note',
  'accent: q9',
);

const featureCompleteDragon = readFileSync(
  testDataPath('threat-dragon/feature-complete.json'),
  'utf8',
);

/**
 * The Threat Dragon fixture holding a root key its wire schema does not
 * declare.
 */
export const undeclaredDragonJson = JSON.stringify({
  ...z
    .record(z.string(), z.unknown())
    .parse(JSON.parse(featureCompleteDragon) as unknown),
  glow: 'amber',
});

type EditableTree = {
  readonly root: string;
  readonly copy: (name: string) => string;
};

/**
 * A disposable root with the native model, the Threat Dragon fixture, a text
 * no codec claims, and the OTM and TM-BOM examples. Every spec here writes,
 * so each takes its own tree rather than sharing one. `copy` puts another
 * copy of the native model under a name of its own and answers with that
 * name, which is how one tree serves a run of edits that each need an
 * untouched file.
 */
export function editableTree(): EditableTree {
  const root = realpathSync(
    mkdtempSync(join(tmpdir(), 'saerskriven-mcp-edit-')),
  );
  writeFileSync(join(root, modelFile), editableYaml);
  writeFileSync(join(root, unclaimedFile), unclaimedYaml);
  copyFileSync(
    testDataPath('threat-dragon/feature-complete.json'),
    join(root, dragonFile),
  );
  copyFileSync(testDataPath('otm/example.json'), join(root, otmFile));
  copyFileSync(testDataPath('tmbom/example.json'), join(root, tmbomFile));
  return {
    root,
    copy: (name) => {
      copyFileSync(join(root, modelFile), join(root, name));
      return name;
    },
  };
}

/**
 * A placement of the valid model's store on the empty diagram, which moves a
 * version 2 file to version 3.
 */
export const placingStore: EditInput = {
  op: 'place_element',
  element: 'element-db',
  diagram: 'diagram-empty',
  placement: 'auto',
};

/**
 * A copy of the valid model's store added on the empty diagram, then merged
 * into the store, which leaves the store on both diagrams.
 */
export const mergingCopy: readonly EditInput[] = [
  {
    op: 'add_element',
    diagram: 'diagram-empty',
    element: {
      kind: 'store',
      id: 'element-db-copy',
      name: 'Order database',
      placement: 'auto',
    },
  },
  { op: 'merge_elements', element: 'element-db-copy', into: 'element-db' },
];

/**
 * One batch per op and record a `saer_change` takes, each against {@link
 * editableModel} and each changing the model: a `put` of each record kind,
 * new and held, a `remove` of each, and each drawing op.
 */
export const changeVariants: readonly {
  readonly change: string;
  readonly changes: readonly Record<string, unknown>[];
}[] = [
  {
    change: 'put element, new',
    changes: [
      {
        op: 'put',
        record: 'element',
        id: 'element-auditor',
        kind: 'actor',
        name: 'Auditor',
        diagram: 'diagram-main',
        placement: 'auto',
      },
    ],
  },
  {
    change: 'put element, held',
    changes: [
      {
        op: 'put',
        record: 'element',
        id: 'element-db',
        name: 'Orders',
        description: 'Where orders rest.',
        isEncrypted: true,
        accent: 's2',
      },
    ],
  },
  {
    change: 'put threat, new',
    changes: [
      {
        op: 'put',
        record: 'threat',
        id: 'threat-replayed-order',
        title: 'Replayed order',
        category: 'STRIDE/spoofing',
        severity: 'medium',
        status: 'open',
        description: 'An order is sent twice.',
        elements: ['element-api'],
      },
    ],
  },
  {
    change: 'put threat, held',
    changes: [
      {
        op: 'put',
        record: 'threat',
        id: 'threat-tamper-order',
        status: 'mitigated',
        category: 'CIA/integrity',
      },
    ],
  },
  {
    change: 'put mitigation, new',
    changes: [
      {
        op: 'put',
        record: 'mitigation',
        id: 'mitigation-audit-log',
        title: 'Audit log',
        prose: 'Every order is logged.',
        status: 'proposed',
        threats: ['threat-tamper-order'],
      },
    ],
  },
  {
    change: 'put mitigation, held',
    changes: [
      {
        op: 'put',
        record: 'mitigation',
        id: 'mitigation-tls',
        status: 'verified',
      },
    ],
  },
  {
    change: 'put assumption, new',
    changes: [
      {
        op: 'put',
        record: 'assumption',
        id: 'assumption-backups',
        prose: 'Backups are taken nightly.',
        elements: ['element-db'],
      },
    ],
  },
  {
    change: 'put assumption, held',
    changes: [
      {
        op: 'put',
        record: 'assumption',
        id: 'assumption-managed-db',
        prose: 'The database is managed by the platform team.',
      },
    ],
  },
  {
    change: 'put diagram',
    changes: [
      { op: 'put', record: 'diagram', id: 'diagram-payments', title: 'Pay' },
      { op: 'put', record: 'diagram', id: 'diagram-main', title: 'Main' },
    ],
  },
  {
    change: 'put metadata',
    changes: [{ op: 'put', record: 'metadata', owner: 'Security team' }],
  },
  {
    change: 'remove',
    changes: [
      { op: 'remove', record: 'mitigation', id: 'mitigation-tls' },
      { op: 'remove', record: 'assumption', id: 'assumption-managed-db' },
      { op: 'remove', record: 'threat', id: 'threat-tamper-order' },
      { op: 'remove', record: 'element', id: 'element-note' },
      { op: 'remove', record: 'diagram', id: 'diagram-empty' },
    ],
  },
  {
    change: 'add_relationship',
    changes: [
      {
        op: 'add_relationship',
        element: 'element-perimeter',
        list: 'containedElements',
        related: 'element-api',
      },
    ],
  },
  {
    change: 'remove_relationship',
    changes: [
      {
        op: 'add_relationship',
        element: 'element-perimeter',
        list: 'containedElements',
        related: 'element-api',
      },
      {
        op: 'add_relationship',
        element: 'element-perimeter',
        list: 'containedElements',
        related: 'element-db',
      },
      {
        op: 'remove_relationship',
        element: 'element-perimeter',
        list: 'containedElements',
        related: 'element-api',
      },
    ],
  },
  {
    change: 'place_element',
    changes: [placingStore],
  },
  {
    change: 'unplace_element',
    changes: [
      placingStore,
      { op: 'unplace_element', element: 'element-db', diagram: 'diagram-main' },
    ],
  },
  {
    change: 'merge_elements',
    changes: [
      {
        op: 'merge_elements',
        element: 'element-billing-zone',
        into: 'element-perimeter',
      },
    ],
  },
  {
    change: 'move_element',
    changes: [
      { op: 'move_element', element: 'element-api', offset: { x: 40, y: -20 } },
    ],
  },
  {
    change: 'resize_element',
    changes: [
      {
        op: 'resize_element',
        element: 'element-api',
        size: { width: 220, height: 120 },
      },
    ],
  },
  {
    change: 'set_boundary_shape',
    changes: [
      {
        op: 'set_boundary_shape',
        element: 'element-perimeter',
        shape: {
          kind: 'curve',
          waypoints: [
            { x: 280, y: 40 },
            { x: 800, y: 60 },
          ],
        },
      },
    ],
  },
  {
    change: 'set_accent',
    changes: [
      {
        op: 'set_accent',
        elements: ['element-api', 'element-order-flow'],
        accent: 's1',
      },
    ],
  },
  {
    change: 'set_flow_waypoints',
    changes: [
      {
        op: 'set_flow_waypoints',
        element: 'element-order-flow',
        waypoints: [
          { x: 220, y: 150 },
          { x: 260, y: 170 },
        ],
      },
    ],
  },
  {
    change: 'set_flow_direction',
    changes: [
      {
        op: 'set_flow_direction',
        element: 'element-order-flow',
        bidirectional: true,
      },
    ],
  },
  {
    change: 'reconnect_flow',
    changes: [
      {
        op: 'reconnect_flow',
        element: 'element-order-flow',
        side: 'target',
        endpoint: 'element-api',
        anchor: 'left',
      },
    ],
  },
  {
    change: 'set_flow_end_position',
    changes: [
      {
        op: 'set_flow_end_position',
        element: 'element-order-flow',
        side: 'source',
        position: { x: 60, y: 200 },
      },
    ],
  },
  {
    change: 'reverse_flow',
    changes: [{ op: 'reverse_flow', element: 'element-order-flow' }],
  },
  {
    change: 'route_flows',
    changes: [{ op: 'route_flows', diagram: 'diagram-main' }],
  },
  {
    change: 'lay_out_diagram',
    changes: [
      {
        op: 'lay_out_diagram',
        diagram: 'diagram-main',
        contain: [{ boundary: 'element-perimeter', elements: ['element-api'] }],
      },
    ],
  },
];
