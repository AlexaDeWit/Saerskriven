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
import { drawingOps } from './change.js';
import type { modelEditSchema } from './edits.js';
import { unclaimedFile, unclaimedYaml } from '../fixtures.js';

/** One edit as a client sends it, before the schema fills its defaults in. */
export type EditInput = z.input<typeof modelEditSchema>;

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

const secondThreat: EditInput = {
  op: 'add_threat',
  threat: {
    id: 'threat-replayed-order',
    title: 'Replayed order',
    category: { methodology: 'STRIDE', category: 'spoofing' },
    severity: 'medium',
    status: 'open',
    description: 'A captured order is submitted a second time.',
    elements: ['element-api'],
  },
};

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
 * One batch per `op` the edit schema declares, each against {@link
 * editableModel} and each changing the model, so a spec can call every
 * variant and hold the write to having produced a different file. The `op` a
 * batch is for is named beside it: a variant taking several edits, as adding
 * elements of different kinds does, is still one entry.
 */
export const editVariants: readonly {
  readonly op: EditInput['op'];
  readonly edits: readonly EditInput[];
}[] = [
  {
    op: 'add_element',
    edits: [
      {
        op: 'add_element',
        diagram: 'diagram-main',
        element: {
          kind: 'actor',
          id: 'element-auditor',
          name: 'Auditor',
          placement: 'auto',
        },
      },
      {
        op: 'add_element',
        diagram: 'diagram-main',
        element: {
          kind: 'text',
          id: 'element-second-note',
          name: 'Second note',
          text: 'Raised at the review.',
          placement: {
            position: { x: 320, y: 420 },
            size: { width: 180, height: 60 },
          },
        },
      },
      {
        op: 'add_element',
        diagram: 'diagram-main',
        element: {
          kind: 'trust-boundary',
          id: 'element-audit-zone',
          name: 'Audit zone',
          shape: {
            kind: 'curve',
            waypoints: [
              { x: 0, y: 500 },
              { x: 400, y: 520 },
            ],
          },
        },
      },
      {
        op: 'add_element',
        diagram: 'diagram-main',
        element: {
          kind: 'flow',
          id: 'element-audit-flow',
          name: 'Audit record',
          source: { kind: 'attached', element: 'element-api' },
          target: { kind: 'free', position: { x: 520, y: 460 } },
        },
      },
    ],
  },
  {
    op: 'set_element_properties',
    edits: [
      {
        op: 'set_element_properties',
        element: 'element-db',
        properties: {
          kind: 'store',
          isEncrypted: true,
          storesCredentials: false,
        },
      },
    ],
  },
  {
    op: 'add_relationship',
    edits: [
      {
        op: 'add_relationship',
        element: 'element-perimeter',
        list: 'containedElements',
        related: 'element-api',
      },
    ],
  },
  {
    op: 'remove_relationship',
    edits: [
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
    op: 'remove_element',
    edits: [{ op: 'remove_element', element: 'element-note' }],
  },
  {
    op: 'place_element',
    edits: [placingStore],
  },
  {
    op: 'unplace_element',
    edits: [
      placingStore,
      { op: 'unplace_element', element: 'element-db', diagram: 'diagram-main' },
    ],
  },
  {
    op: 'merge_elements',
    edits: [
      {
        op: 'merge_elements',
        element: 'element-billing-zone',
        into: 'element-perimeter',
      },
    ],
  },
  {
    op: 'move_element',
    edits: [
      { op: 'move_element', element: 'element-api', offset: { x: 40, y: -20 } },
    ],
  },
  {
    op: 'resize_element',
    edits: [
      {
        op: 'resize_element',
        element: 'element-api',
        size: { width: 220, height: 120 },
      },
    ],
  },
  {
    op: 'set_boundary_shape',
    edits: [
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
    op: 'rename_element',
    edits: [
      { op: 'rename_element', element: 'element-db', name: 'Order store' },
    ],
  },
  {
    op: 'edit_note',
    edits: [
      {
        op: 'edit_note',
        element: 'element-note',
        text: 'Checked again after the review.',
      },
    ],
  },
  {
    op: 'set_element_details',
    edits: [
      {
        op: 'set_element_details',
        element: 'element-db',
        description: 'Holds every order.',
        outOfScope: false,
      },
    ],
  },
  {
    op: 'set_accent',
    edits: [
      {
        op: 'set_accent',
        elements: ['element-api', 'element-order-flow'],
        accent: 's1',
      },
    ],
  },
  {
    op: 'set_flow_waypoints',
    edits: [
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
    op: 'set_flow_direction',
    edits: [
      {
        op: 'set_flow_direction',
        element: 'element-order-flow',
        bidirectional: true,
      },
    ],
  },
  {
    op: 'reconnect_flow',
    edits: [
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
    op: 'set_flow_end_position',
    edits: [
      {
        op: 'set_flow_end_position',
        element: 'element-order-flow',
        side: 'source',
        position: { x: 60, y: 200 },
      },
    ],
  },
  {
    op: 'reverse_flow',
    edits: [{ op: 'reverse_flow', element: 'element-order-flow' }],
  },
  {
    op: 'route_flows',
    edits: [{ op: 'route_flows', diagram: 'diagram-main' }],
  },
  {
    op: 'lay_out_diagram',
    edits: [{ op: 'lay_out_diagram', diagram: 'diagram-main' }],
  },
  { op: 'add_threat', edits: [secondThreat] },
  {
    op: 'replace_threat',
    edits: [
      {
        op: 'replace_threat',
        threat: {
          id: 'threat-tamper-order',
          title: 'Order tampering between the customer and the API',
          category: { methodology: 'STRIDE', category: 'tampering' },
          severity: 'critical',
          status: 'mitigated',
          description: 'An order can be altered in transit.',
          elements: ['element-api'],
          appliesToModel: false,
        },
      },
    ],
  },
  {
    op: 'link_threat_to_model',
    edits: [{ op: 'link_threat_to_model', threat: 'threat-tamper-order' }],
  },
  {
    op: 'unlink_threat_from_model',
    edits: [
      { op: 'link_threat_to_model', threat: 'threat-tamper-order' },
      {
        op: 'detach_threat',
        threat: 'threat-tamper-order',
        element: 'element-api',
      },
      { op: 'unlink_threat_from_model', threat: 'threat-tamper-order' },
    ],
  },
  {
    op: 'remove_threat',
    edits: [{ op: 'remove_threat', threat: 'threat-tamper-order' }],
  },
  {
    op: 'attach_threat',
    edits: [
      {
        op: 'attach_threat',
        threat: 'threat-tamper-order',
        element: 'element-db',
      },
    ],
  },
  {
    op: 'detach_threat',
    edits: [
      {
        op: 'detach_threat',
        threat: 'threat-tamper-order',
        element: 'element-api',
      },
    ],
  },
  {
    op: 'set_threat_status',
    edits: [
      {
        op: 'set_threat_status',
        threat: 'threat-tamper-order',
        status: 'mitigated',
      },
    ],
  },
  {
    op: 'set_threat_severity',
    edits: [
      {
        op: 'set_threat_severity',
        threat: 'threat-tamper-order',
        severity: 'critical',
      },
    ],
  },
  {
    op: 'set_threat_category',
    edits: [
      {
        op: 'set_threat_category',
        threat: 'threat-tamper-order',
        category: { methodology: 'LINDDUN', category: 'linking' },
      },
    ],
  },
  {
    op: 'set_threat_details',
    edits: [
      {
        op: 'set_threat_details',
        threat: 'threat-tamper-order',
        description: 'An order can be altered on its way to the API.',
      },
    ],
  },
  {
    op: 'add_mitigation',
    edits: [
      {
        op: 'add_mitigation',
        mitigation: {
          id: 'mitigation-audit-log',
          title: 'Audit log',
          prose: 'Record every write with the caller.',
          status: 'proposed',
          threats: ['threat-tamper-order'],
        },
      },
    ],
  },
  {
    op: 'replace_mitigation',
    edits: [
      {
        op: 'replace_mitigation',
        mitigation: {
          id: 'mitigation-tls',
          title: 'TLS on the order flow',
          prose: 'Terminate TLS at the perimeter and pin the certificate.',
          status: 'implemented',
          threats: ['threat-tamper-order'],
        },
      },
    ],
  },
  {
    op: 'remove_mitigation',
    edits: [{ op: 'remove_mitigation', mitigation: 'mitigation-tls' }],
  },
  {
    op: 'link_mitigation',
    edits: [
      secondThreat,
      {
        op: 'link_mitigation',
        mitigation: 'mitigation-tls',
        threat: 'threat-replayed-order',
      },
    ],
  },
  {
    op: 'unlink_mitigation',
    edits: [
      {
        op: 'unlink_mitigation',
        mitigation: 'mitigation-tls',
        threat: 'threat-tamper-order',
      },
    ],
  },
  {
    op: 'set_mitigation_status',
    edits: [
      {
        op: 'set_mitigation_status',
        mitigation: 'mitigation-tls',
        status: 'implemented',
      },
    ],
  },
  {
    op: 'set_mitigation_details',
    edits: [
      {
        op: 'set_mitigation_details',
        mitigation: 'mitigation-tls',
        title: 'TLS with a pinned certificate',
      },
    ],
  },
  {
    op: 'add_assumption',
    edits: [
      {
        op: 'add_assumption',
        assumption: {
          id: 'assumption-backups',
          prose: 'Backups are encrypted with the same key policy.',
          threats: ['threat-tamper-order'],
        },
      },
    ],
  },
  {
    op: 'replace_assumption',
    edits: [
      {
        op: 'replace_assumption',
        assumption: {
          id: 'assumption-managed-db',
          prose: 'The order database encrypts its disks.',
          status: 'invalidated',
          threats: ['threat-tamper-order'],
          appliesToModel: true,
        },
      },
    ],
  },
  {
    op: 'remove_assumption',
    edits: [{ op: 'remove_assumption', assumption: 'assumption-managed-db' }],
  },
  {
    op: 'link_assumption',
    edits: [
      secondThreat,
      {
        op: 'link_assumption',
        assumption: 'assumption-managed-db',
        threat: 'threat-replayed-order',
      },
    ],
  },
  {
    op: 'unlink_assumption',
    edits: [
      {
        op: 'unlink_assumption',
        assumption: 'assumption-managed-db',
        threat: 'threat-tamper-order',
      },
    ],
  },
  {
    op: 'link_assumption_to_element',
    edits: [
      {
        op: 'link_assumption_to_element',
        assumption: 'assumption-managed-db',
        element: 'element-db',
      },
    ],
  },
  {
    op: 'unlink_assumption_from_element',
    edits: [
      {
        op: 'link_assumption_to_element',
        assumption: 'assumption-managed-db',
        element: 'element-db',
      },
      {
        op: 'unlink_assumption',
        assumption: 'assumption-managed-db',
        threat: 'threat-tamper-order',
      },
      {
        op: 'unlink_assumption_from_element',
        assumption: 'assumption-managed-db',
        element: 'element-db',
      },
    ],
  },
  {
    op: 'link_assumption_to_model',
    edits: [
      { op: 'link_assumption_to_model', assumption: 'assumption-managed-db' },
    ],
  },
  {
    op: 'unlink_assumption_from_model',
    edits: [
      { op: 'link_assumption_to_model', assumption: 'assumption-managed-db' },
      {
        op: 'unlink_assumption',
        assumption: 'assumption-managed-db',
        threat: 'threat-tamper-order',
      },
      {
        op: 'unlink_assumption_from_model',
        assumption: 'assumption-managed-db',
      },
    ],
  },
  {
    op: 'set_assumption_status',
    edits: [
      {
        op: 'set_assumption_status',
        assumption: 'assumption-managed-db',
        status: 'invalidated',
      },
    ],
  },
  {
    op: 'set_assumption_details',
    edits: [
      {
        op: 'set_assumption_details',
        assumption: 'assumption-managed-db',
        prose: 'The order database encrypts its disks and its backups.',
      },
    ],
  },
  {
    op: 'add_diagram',
    edits: [
      { op: 'add_diagram', diagram: 'diagram-payments', title: 'Payments' },
    ],
  },
  {
    op: 'rename_diagram',
    edits: [
      { op: 'rename_diagram', diagram: 'diagram-main', title: 'Main flows' },
    ],
  },
  {
    op: 'remove_diagram',
    edits: [{ op: 'remove_diagram', diagram: 'diagram-empty' }],
  },
  {
    op: 'set_model_metadata',
    edits: [
      {
        op: 'set_model_metadata',
        owner: 'Jonas Lindqvist',
        contributors: ['Alexandra de Wit', 'Jonas Lindqvist'],
      },
    ],
  },
];

/**
 * One batch per op and record a `saer_change` takes, each against {@link
 * editableModel} and each changing the model: a `put` of each record kind,
 * new and held, a `remove` of each, and the drawing ops of
 * {@link editVariants}.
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
  ...editVariants
    .filter(({ op }) => (drawingOps as readonly string[]).includes(op))
    .map(({ op, edits }) => ({ change: op, changes: edits })),
];
