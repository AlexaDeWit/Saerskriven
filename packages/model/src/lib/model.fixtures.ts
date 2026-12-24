import { Result } from 'effect';
import type { DrawnModelInput, ModelInput } from './model.js';
import { parseDrawnModel } from './parse-drawn.js';
import type { ParseIssue } from './parse-issue.js';
import { parseModel, type Model, type ParseFailure } from './parse.js';

/**
 * The valid fixture with one edit applied, parsed through
 * `parseDrawnModel`. The draft is a deep copy, so a spec that plants a
 * violation hands the next spec the fixture it expects.
 */
export function seededModel(
  mutate: (draft: typeof validModelFixture) => void,
): Result.Result<Model, ParseFailure> {
  const draft = structuredClone(validModelFixture);
  mutate(draft);
  return parseDrawnModel(draft, 'diagram');
}

/**
 * The valid fixture as the model's own shape with one edit applied, parsed
 * through `parseModel`. The draft is a deep copy, as for
 * {@link seededModel}.
 */
export function seededPlacedModel(
  mutate: (draft: ModelInput) => void,
): Result.Result<Model, ParseFailure> {
  const draft: ModelInput = structuredClone(
    Result.getOrThrow(parseDrawnModel(validModelFixture, 'diagram')),
  );
  mutate(draft);
  return parseModel(draft);
}

/**
 * Leaves every element of the draft unnamed and attaches its flow to one
 * trust boundary at both ends, which parse accepts and the edit operations
 * refuse: a draft for {@link seededModel}.
 */
export function unnamedWithLoopedFlow(draft: typeof validModelFixture): void {
  for (const element of draft.diagrams[0].elements) {
    element.name = '';
    if (element.kind === 'flow') {
      element.source = { kind: 'attached', element: 'element-perimeter' };
      element.target = { kind: 'attached', element: 'element-perimeter' };
    }
  }
}

/**
 * The issues a parse reported, each as its path and detail, empty where it
 * reported none.
 */
export function issuesOf(
  result: Result.Result<Model, ParseFailure>,
): readonly ParseIssue[] {
  return Result.isFailure(result)
    ? result.failure.issues.map(({ path, detail }) => ({ path, detail }))
    : [];
}

/**
 * Hand-authored valid model of one diagram: an actor, a process, an
 * out-of-scope store, a flow anchored at its source and free at its target,
 * a box and a curve trust boundary, one threat attached to two elements, one
 * mitigation, and one assumption. Its diagram owns its elements, the shape
 * `parseDrawnModel` takes, and specs feed it through that.
 */
export const validModelFixture: DrawnModelInput = {
  metadata: {
    title: 'Order service',
    owner: 'Alexandra de Wit',
    description: 'Sample model exercising every record kind.',
    contributors: ['Alexandra de Wit'],
  },
  diagrams: [
    {
      id: 'diagram-main',
      title: 'Main data flow',
      elements: [
        {
          kind: 'actor',
          id: 'element-customer',
          name: 'Customer',
          description: 'Places orders from a browser.',
          outOfScope: false,
          reasonOutOfScope: '',
          position: { x: 40, y: 120 },
          size: { width: 160, height: 80 },
        },
        {
          kind: 'process',
          id: 'element-api',
          name: 'Order API',
          description: 'Accepts and validates orders.',
          outOfScope: false,
          reasonOutOfScope: '',
          position: { x: 320, y: 120 },
          size: { width: 160, height: 80 },
        },
        {
          kind: 'store',
          id: 'element-db',
          name: 'Order database',
          description: 'Persists orders.',
          outOfScope: true,
          reasonOutOfScope: 'Managed by the cloud provider.',
          position: { x: 600, y: 120 },
          size: { width: 160, height: 80 },
        },
        {
          kind: 'flow',
          id: 'element-order-flow',
          name: 'Submit order',
          description: '',
          outOfScope: false,
          reasonOutOfScope: '',
          source: { kind: 'attached', element: 'element-customer' },
          target: { kind: 'free', position: { x: 280, y: 160 } },
          waypoints: [{ x: 200, y: 140 }],
          bidirectional: false,
        },
        {
          kind: 'trust-boundary',
          id: 'element-perimeter',
          name: 'Service perimeter',
          description: '',
          outOfScope: false,
          reasonOutOfScope: '',
          shape: {
            kind: 'box',
            position: { x: 280, y: 60 },
            size: { width: 520, height: 220 },
          },
        },
        {
          kind: 'trust-boundary',
          id: 'element-billing-zone',
          name: 'Billing zone',
          description: '',
          outOfScope: false,
          reasonOutOfScope: '',
          shape: {
            kind: 'curve',
            waypoints: [
              { x: 40, y: 320 },
              { x: 400, y: 300 },
              { x: 760, y: 340 },
            ],
          },
        },
      ],
    },
  ],
  threats: [
    {
      id: 'threat-tamper-order',
      number: 1,
      title: 'Order tampering in transit',
      category: { methodology: 'STRIDE', category: 'tampering' },
      severity: 'high',
      status: 'open',
      description: 'An order can be altered between the customer and the API.',
      elements: ['element-api', 'element-order-flow'],
      appliesToModel: false,
    },
  ],
  lastIssuedThreatNumber: 1,
  mitigations: [
    {
      id: 'mitigation-tls',
      title: 'TLS on the order flow',
      prose: 'Terminate TLS at the perimeter and pin the certificate.',
      status: 'proposed',
      threats: ['threat-tamper-order'],
    },
  ],
  assumptions: [
    {
      id: 'assumption-managed-db',
      prose: 'The order database encrypts its disks.',
      status: 'valid',
      threats: ['threat-tamper-order'],
      elements: [],
      appliesToModel: false,
    },
  ],
};

/**
 * Hand-authored valid model for the threat register: two diagrams, threats
 * numbered with gaps and spread over severities and statuses, an element
 * two threats reference, an element no threat references, and a threat
 * linked to no element. The last issued number sits above every number the
 * register still holds, the state a register reaches once its
 * highest-numbered threat is removed. The coverage query specs compute
 * their expected results from it by hand. Its diagrams own their elements,
 * the shape `parseDrawnModel` takes, and specs feed it through that.
 */
export const threatRegisterFixture: DrawnModelInput = {
  metadata: {
    title: 'Payment gateway',
    owner: 'Alexandra de Wit',
    description: 'Sample model with a threat register worth querying.',
    contributors: [],
  },
  diagrams: [
    {
      id: 'diagram-front',
      title: 'Front of house',
      elements: [
        {
          kind: 'actor',
          id: 'element-shopper',
          name: 'Shopper',
          description: 'Pays for a basket.',
          outOfScope: false,
          reasonOutOfScope: '',
          position: { x: 40, y: 40 },
          size: { width: 160, height: 80 },
        },
        {
          kind: 'process',
          id: 'element-checkout',
          name: 'Checkout',
          description: 'Takes payment details.',
          outOfScope: false,
          reasonOutOfScope: '',
          position: { x: 320, y: 40 },
          size: { width: 160, height: 80 },
        },
        {
          kind: 'flow',
          id: 'element-pay-flow',
          name: 'Pay',
          description: '',
          outOfScope: false,
          reasonOutOfScope: '',
          source: { kind: 'attached', element: 'element-shopper' },
          target: { kind: 'attached', element: 'element-checkout' },
          waypoints: [],
          bidirectional: false,
        },
      ],
    },
    {
      id: 'diagram-back',
      title: 'Back of house',
      elements: [
        {
          kind: 'process',
          id: 'element-ledger',
          name: 'Ledger',
          description: 'Records settled payments.',
          outOfScope: false,
          reasonOutOfScope: '',
          position: { x: 40, y: 240 },
          size: { width: 160, height: 80 },
        },
        {
          kind: 'store',
          id: 'element-vault',
          name: 'Card vault',
          description: 'Holds tokenized cards.',
          outOfScope: false,
          reasonOutOfScope: '',
          position: { x: 320, y: 240 },
          size: { width: 160, height: 80 },
        },
      ],
    },
  ],
  threats: [
    {
      id: 'threat-spoof-shopper',
      number: 2,
      title: 'Shopper impersonation',
      category: { methodology: 'STRIDE', category: 'spoofing' },
      severity: 'high',
      status: 'open',
      description: 'A stolen session cookie passes as the shopper.',
      elements: ['element-shopper'],
      appliesToModel: false,
    },
    {
      id: 'threat-tamper-payment',
      number: 5,
      title: 'Payment amount tampering',
      category: { methodology: 'STRIDE', category: 'tampering' },
      severity: 'critical',
      status: 'open',
      description: 'The basket total is altered on its way to checkout.',
      elements: ['element-pay-flow', 'element-checkout'],
      appliesToModel: false,
    },
    {
      id: 'threat-leak-vault',
      number: 9,
      title: 'Card vault disclosure',
      category: {
        methodology: 'STRIDE',
        category: 'information-disclosure',
      },
      severity: 'high',
      status: 'mitigated',
      description: 'A backup of the vault leaves the trust boundary.',
      elements: ['element-vault'],
      appliesToModel: false,
    },
    {
      id: 'threat-flood-checkout',
      number: 4,
      title: 'Checkout flooding',
      category: { methodology: 'STRIDE', category: 'denial-of-service' },
      severity: 'low',
      status: 'open',
      description: 'Repeated basket submissions exhaust checkout capacity.',
      elements: ['element-checkout'],
      appliesToModel: false,
    },
    {
      id: 'threat-model-drift',
      number: 7,
      title: 'Model drift from the deployed system',
      category: {
        methodology: 'custom',
        methodologyName: 'Process',
        category: 'documentation',
      },
      severity: 'undecided',
      status: 'accepted-risk',
      description: 'The diagrams fall behind the system they describe.',
      elements: [],
      appliesToModel: false,
    },
  ],
  lastIssuedThreatNumber: 12,
  mitigations: [
    {
      id: 'mitigation-bind-session',
      title: 'Bind sessions to a device',
      prose: 'Reject a session cookie replayed from another device.',
      status: 'proposed',
      threats: ['threat-spoof-shopper', 'threat-tamper-payment'],
    },
  ],
  assumptions: [
    {
      id: 'assumption-pci-scope',
      prose: 'The card vault is audited under PCI DSS every year.',
      status: 'valid',
      threats: ['threat-spoof-shopper'],
      elements: [],
      appliesToModel: false,
    },
  ],
};

/**
 * The threat register fixture before any analysis: its diagrams with no
 * threats, mitigations, or assumptions, and no threat number yet issued.
 * Its diagrams own their elements, as {@link threatRegisterFixture}'s do.
 */
export const emptyRegisterFixture: DrawnModelInput = {
  ...threatRegisterFixture,
  threats: [],
  lastIssuedThreatNumber: 0,
  mitigations: [],
  assumptions: [],
};
