import type {
  AssumptionStatus,
  Element,
  MitigationStatus,
  Severity,
  Side,
  ThreatFlag,
  ThreatStatus,
} from '@saerskriven/model';
import type { EnumeratedCategory } from '@saerskriven/render';
import type { ColourMode } from '../theme-preference.js';
import type { StudioMessageId } from './catalogues.js';

type LabelMessageId = Extract<
  StudioMessageId,
  `${'terms' | 'enums'}.${string}`
>;

export const severityMessages = {
  low: 'terms.severity-low',
  medium: 'terms.severity-medium',
  high: 'terms.severity-high',
  critical: 'terms.severity-critical',
  undecided: 'terms.severity-undecided',
} as const satisfies Record<Severity, LabelMessageId>;

export const statusMessages = {
  open: 'terms.status-open',
  mitigated: 'terms.status-mitigated',
  transferred: 'terms.status-transferred',
  avoided: 'terms.status-avoided',
  'accepted-risk': 'terms.status-accepted-risk',
  eliminated: 'terms.status-eliminated',
  'not-applicable': 'terms.status-not-applicable',
} as const satisfies Record<ThreatStatus, LabelMessageId>;

export const mitigationStatusMessages = {
  proposed: 'terms.mitigation-proposed',
  implemented: 'terms.mitigation-implemented',
  verified: 'terms.mitigation-verified',
} as const satisfies Record<MitigationStatus, LabelMessageId>;

export const assumptionStatusMessages = {
  unconfirmed: 'terms.assumption-unconfirmed',
  valid: 'terms.assumption-valid',
  invalidated: 'terms.assumption-invalidated',
} as const satisfies Record<AssumptionStatus, LabelMessageId>;

/** A record's kind and status in one label, for a line that names a record away from its group. */
export const recordKindMessages = {
  mitigation: {
    proposed: 'enums.proposed-mitigation',
    implemented: 'enums.implemented-mitigation',
    verified: 'enums.verified-mitigation',
  },
  assumption: {
    unconfirmed: 'enums.unconfirmed-assumption',
    valid: 'enums.valid-assumption',
    invalidated: 'enums.invalidated-assumption',
  },
} as const satisfies {
  readonly mitigation: Record<MitigationStatus, LabelMessageId>;
  readonly assumption: Record<AssumptionStatus, LabelMessageId>;
};

export const flagMessages = {
  'mitigated-without-implemented-work':
    'terms.flag-mitigated-without-implemented-work',
  'rests-on-invalidated-assumption':
    'terms.flag-rests-on-invalidated-assumption',
} as const satisfies Record<ThreatFlag, LabelMessageId>;

/** What an element is called in a sentence when it carries no name. */
export const articleKindMessages = {
  actor: 'enums.the-actor',
  process: 'enums.the-process',
  store: 'enums.the-store',
  text: 'enums.the-text',
  flow: 'enums.the-flow',
  'trust-boundary': 'enums.the-trust-boundary',
} as const satisfies Record<Element['kind'], LabelMessageId>;

/** What an element that carries no name is called at the head of its panel. A flow is headed by its ends. */
export const headingKindMessages = {
  actor: 'enums.heading-actor',
  process: 'enums.heading-process',
  store: 'enums.heading-store',
  text: 'enums.heading-text',
  'trust-boundary': 'enums.heading-trust-boundary',
} as const satisfies Record<Exclude<Element['kind'], 'flow'>, LabelMessageId>;

export const kindMessages = {
  actor: 'enums.kind-actor',
  process: 'enums.kind-process',
  store: 'enums.kind-store',
  text: 'enums.kind-text',
  flow: 'enums.kind-flow',
  'trust-boundary': 'enums.kind-trust-boundary',
} as const satisfies Record<Element['kind'], LabelMessageId>;

export const sideMessages = {
  top: 'enums.side-top',
  right: 'enums.side-right',
  bottom: 'enums.side-bottom',
  left: 'enums.side-left',
} as const satisfies Record<Side, LabelMessageId>;

export const colourModeMessages = {
  system: 'enums.colour-system',
  light: 'enums.colour-light',
  dark: 'enums.colour-dark',
} as const satisfies Record<ColourMode, LabelMessageId>;

export const categoryMessages = {
  spoofing: 'terms.category-spoofing',
  tampering: 'terms.category-tampering',
  repudiation: 'terms.category-repudiation',
  'information-disclosure': 'terms.category-information-disclosure',
  'denial-of-service': 'terms.category-denial-of-service',
  'elevation-of-privilege': 'terms.category-elevation-of-privilege',
  linking: 'terms.category-linking',
  identifying: 'terms.category-identifying',
  'non-repudiation': 'terms.category-non-repudiation',
  detecting: 'terms.category-detecting',
  'data-disclosure': 'terms.category-data-disclosure',
  unawareness: 'terms.category-unawareness',
  'non-compliance': 'terms.category-non-compliance',
  confidentiality: 'terms.category-confidentiality',
  integrity: 'terms.category-integrity',
  availability: 'terms.category-availability',
  distributed: 'terms.category-distributed',
  immutable: 'terms.category-immutable',
  ephemeral: 'terms.category-ephemeral',
  'accountability-and-human-oversight':
    'terms.category-accountability-and-human-oversight',
  'bias-fairness-and-discrimination':
    'terms.category-bias-fairness-and-discrimination',
  cybersecurity: 'terms.category-cybersecurity',
  'data-and-data-governance': 'terms.category-data-and-data-governance',
  'ethics-and-human-rights': 'terms.category-ethics-and-human-rights',
  'privacy-and-data-protection': 'terms.category-privacy-and-data-protection',
  'safety-and-environmental-impact':
    'terms.category-safety-and-environmental-impact',
  'transparency-and-accessibility':
    'terms.category-transparency-and-accessibility',
} as const satisfies Record<EnumeratedCategory, LabelMessageId>;
