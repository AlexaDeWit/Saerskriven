import { DetectionFailure, ReadFailure } from '@saerskriven/formats';
import {
  ShareLinkFailure,
  shareLinkLimit,
} from '@saerskriven/formats/share-link';
import { OperationFailure } from '@saerskriven/model';
import {
  assumptionId,
  diagramId,
  elementId,
  mitigationId,
  threatId,
} from '@saerskriven/model/fixtures';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { locales } from '@saerskriven/i18n';
import { AssetFailure } from '../asset-failure.js';
import { activeTranslator, chooseLanguage } from '../messages/locale.js';
import { Action } from '../store/actions.js';
import { RecoveryProblem } from '../store/recovery-storage.js';
import { isDirty } from '../store/selectors.js';
import { LinkFailure, StudioFailure, initialState } from '../store/state.js';
import { sampleModel } from '../store/store.fixtures.js';
import { dispatch, modelStore, useModelStore } from '../store/store.js';
import { FailureNotice, describeFailure } from './failure-notice.js';

function StoredFailureNotice() {
  return (
    <FailureNotice failure={useModelStore((state) => state.lastFailure)} />
  );
}

const dirtyStart = {
  ...initialState(sampleModel),
  saved: { ...sampleModel },
};

type ByTag<Union extends { readonly _tag: string }> = {
  readonly [Tag in Union['_tag']]: Extract<Union, { readonly _tag: Tag }>;
};

const issue = {
  path: ['detail', 'diagrams', 0],
  detail: {
    code: 'type-mismatch',
    parameters: { expected: 'array', received: 'undefined' },
  },
} as const;

const readFailures: ByTag<ReadFailure> = {
  ExceededReadLimit: ReadFailure.ExceededReadLimit({
    limit: 'maxTextBytes',
    bound: 4,
    observed: 40,
  }),
  MalformedText: ReadFailure.MalformedText({ message: 'unexpected token' }),
  LaterFormatVersion: ReadFailure.LaterFormatVersion({
    stated: 4,
    read: [1, 2, 3],
  }),
  InvalidWireDocument: ReadFailure.InvalidWireDocument({ issues: [issue] }),
  InvalidModel: ReadFailure.InvalidModel({ issues: [issue] }),
};

const operationFailures: ByTag<OperationFailure> = {
  InvalidElementProperties: OperationFailure.InvalidElementProperties({
    elementId: elementId('element-api'),
    issues: [{ path: ['kind'], detail: { code: 'element-kind-changed' } }],
  }),
  InvalidElementRelationship: OperationFailure.InvalidElementRelationship({
    elementId: elementId('element-api'),
    issues: [
      {
        path: ['trustBoundaryIds', 0],
        detail: {
          code: 'related-boundary-unknown',
          parameters: { id: 'element-perimeter' },
        },
      },
    ],
  }),
  InvalidFragment: OperationFailure.InvalidFragment({
    issues: [
      {
        path: ['diagrams'],
        detail: {
          code: 'duplicate-element-id',
          parameters: { id: 'element-api' },
        },
      },
    ],
  }),
  DuplicateDiagramId: OperationFailure.DuplicateDiagramId({
    diagramId: diagramId('diagram-main'),
  }),
  EmptyTitle: OperationFailure.EmptyTitle({
    diagramId: diagramId('diagram-main'),
  }),
  RefusedTitleCharacter: OperationFailure.RefusedTitleCharacter({
    diagramId: diagramId('diagram-main'),
    at: 2,
  }),
  UnknownDiagram: OperationFailure.UnknownDiagram({
    diagramId: diagramId('diagram-missing'),
  }),
  DiagramNotEmpty: OperationFailure.DiagramNotEmpty({
    diagramId: diagramId('diagram-main'),
    elements: 3,
  }),
  UnknownElement: OperationFailure.UnknownElement({
    elementId: elementId('element-missing'),
  }),
  ElementNotOnDiagram: OperationFailure.ElementNotOnDiagram({
    elementId: elementId('element-api'),
    diagramId: diagramId('diagram-main'),
  }),
  ElementAlreadyOnDiagram: OperationFailure.ElementAlreadyOnDiagram({
    elementId: elementId('element-api'),
    diagramId: diagramId('diagram-main'),
  }),
  LastPlacement: OperationFailure.LastPlacement({
    elementId: elementId('element-api'),
    diagramId: diagramId('diagram-main'),
  }),
  InvalidPlacement: OperationFailure.InvalidPlacement({
    elementId: elementId('element-api'),
    diagramId: diagramId('diagram-main'),
  }),
  ElementOnSeveralDiagrams: OperationFailure.ElementOnSeveralDiagrams({
    elementId: elementId('element-api'),
    diagramIds: [diagramId('diagram-main'), diagramId('diagram-second')],
  }),
  MergeIntoItself: OperationFailure.MergeIntoItself({
    elementId: elementId('element-api'),
  }),
  MergeKindsDiffer: OperationFailure.MergeKindsDiffer({
    elementId: elementId('element-db'),
    elementKind: 'store',
    intoId: elementId('element-api'),
    intoKind: 'process',
  }),
  MergeJoinedByFlow: OperationFailure.MergeJoinedByFlow({
    elementId: elementId('element-api'),
    intoId: elementId('element-db'),
    flowId: elementId('element-flow'),
  }),
  MergeFlowEndsDiffer: OperationFailure.MergeFlowEndsDiffer({
    elementId: elementId('element-flow'),
    intoId: elementId('element-flow-copy'),
  }),
  UnknownThreat: OperationFailure.UnknownThreat({
    threatId: threatId('threat-missing'),
  }),
  UnknownMitigation: OperationFailure.UnknownMitigation({
    mitigationId: mitigationId('mitigation-missing'),
  }),
  UnknownAssumption: OperationFailure.UnknownAssumption({
    assumptionId: assumptionId('assumption-missing'),
  }),
  DuplicateElementId: OperationFailure.DuplicateElementId({
    elementId: elementId('element-twice'),
  }),
  DuplicateThreatId: OperationFailure.DuplicateThreatId({
    threatId: threatId('threat-twice'),
  }),
  DuplicateMitigationId: OperationFailure.DuplicateMitigationId({
    mitigationId: mitigationId('mitigation-twice'),
  }),
  DuplicateAssumptionId: OperationFailure.DuplicateAssumptionId({
    assumptionId: assumptionId('assumption-twice'),
  }),
  RecordWithoutThreat: OperationFailure.RecordWithoutThreat({
    record: { kind: 'mitigation', id: mitigationId('mitigation-alone') },
  }),
  AssumptionWithoutReference: OperationFailure.AssumptionWithoutReference({
    assumptionId: assumptionId('assumption-alone'),
  }),
  ReusedThreatNumber: OperationFailure.ReusedThreatNumber({ number: 1 }),
  ChangedThreatNumber: OperationFailure.ChangedThreatNumber({
    threatId: threatId('threat-moved'),
    number: 2,
  }),
  InvalidFlowEndpoint: OperationFailure.InvalidFlowEndpoint({
    side: 'source',
    reference: elementId('element-missing'),
  }),
  FlowEndNotAway: OperationFailure.FlowEndNotAway({
    elementId: elementId('element-order-flow'),
    diagramId: diagramId('diagram-main'),
    side: 'source',
  }),
  NotResizable: OperationFailure.NotResizable({
    elementId: elementId('element-curve'),
  }),
  NotTextElement: OperationFailure.NotTextElement({
    elementId: elementId('element-process'),
  }),
  NotFlowElement: OperationFailure.NotFlowElement({
    elementId: elementId('element-process'),
  }),
  NotFlowAnchor: OperationFailure.NotFlowAnchor({
    elementId: elementId('element-flow'),
  }),
  NotBoxElement: OperationFailure.NotBoxElement({
    elementId: elementId('element-flow'),
    diagramId: diagramId('diagram-main'),
  }),
  NotTrustBoundaryElement: OperationFailure.NotTrustBoundaryElement({
    elementId: elementId('element-process'),
  }),
  EmptyName: OperationFailure.EmptyName({
    elementId: elementId('element-unnamed'),
  }),
  RefusedCharacter: OperationFailure.RefusedCharacter({
    elementId: elementId('element-unnamed'),
    at: 3,
  }),
  RefusedMetadataCharacter: OperationFailure.RefusedMetadataCharacter({
    field: 'title',
    at: 3,
  }),
  RefusedContributorCharacter: OperationFailure.RefusedContributorCharacter({
    contributor: 0,
    at: 3,
  }),
};

const studioFailures: ByTag<StudioFailure> = {
  Operation: StudioFailure.Operation({
    failure: operationFailures.UnknownElement,
  }),
  Read: StudioFailure.Read({
    name: 'broken.json',
    failure: readFailures.InvalidWireDocument,
  }),
  File: StudioFailure.File({ reason: 'The folder is read only.' }),
  RecentFileGone: StudioFailure.RecentFileGone({ name: 'moved.yaml' }),
  Link: StudioFailure.Link({
    failure: LinkFailure.Codec({
      failure: ShareLinkFailure.UnknownEncoding({ prefix: '2' }),
    }),
  }),
  StoredRecoveryRejected: StudioFailure.StoredRecoveryRejected({
    problem: RecoveryProblem.Unsupported(),
  }),
  RecoveryUnavailable: StudioFailure.RecoveryUnavailable({
    problem: RecoveryProblem.Thrown({ reason: 'The browser refused storage.' }),
  }),
};

const { t } = activeTranslator();

describe('describeFailure', () => {
  for (const failure of Object.values(studioFailures)) {
    it(`words ${failure._tag} rather than showing its tag`, () => {
      const described = describeFailure(t, failure);

      expect(described.headline.length > 0).toBe(true);
      expect(described.headline).not.toContain(failure._tag);
    });
  }

  for (const failure of Object.values(readFailures)) {
    it(`words the read that stopped at ${failure._tag}, naming the file`, () => {
      const described = describeFailure(
        t,
        StudioFailure.Read({ name: 'model.json', failure }),
      );

      expect(described.headline).toContain('model.json');
      expect(described.details).toHaveLength(1);
    });
  }

  for (const failure of Object.values(operationFailures)) {
    it(`words the model refusing ${failure._tag}`, () => {
      const described = describeFailure(
        t,
        StudioFailure.Operation({ failure }),
      );

      expect(described.details[0].length > 0).toBe(true);
      expect(described.details[0]).not.toContain(failure._tag);
    });
  }

  it('names every format Open reads where none claimed the file, by its name', () => {
    const described = describeFailure(
      t,
      StudioFailure.Read({
        name: 'notes.txt',
        failure: DetectionFailure.NoFormatClaimed({
          tried: ['threat-dragon', 'saerskriven-yaml'],
        }),
      }),
    );

    expect(described.headline).toContain('notes.txt');
    expect(described.details).toEqual([
      t('notice.formats-tried', {
        formats: ['Threat Dragon JSON', 'Saerskriven YAML', 'OTM', 'TM-BOM'],
      }),
    ]);
  });

  it('distinguishes rejected recovery data from unavailable storage', () => {
    const rejected = describeFailure(
      t,
      studioFailures.StoredRecoveryRejected,
    ).headline;
    const unavailable = describeFailure(
      t,
      studioFailures.RecoveryUnavailable,
    ).headline;

    for (const headline of [rejected, unavailable]) {
      expect(headline.trim()).not.toBe('');
      expect(headline).not.toContain('StoredRecoveryRejected');
      expect(headline).not.toContain('RecoveryUnavailable');
    }
    expect(rejected).not.toBe(unavailable);
  });

  it('renders a path into the document a codec refused', () => {
    const [line] = describeFailure(t, studioFailures.Read).details;

    expect(line).toContain('detail.diagrams.0');
    expect(line).toContain(t('issues.kind-array'));
  });

  it('says the root where an issue names no path at all', () => {
    const described = describeFailure(
      t,
      StudioFailure.Read({
        name: 'model.json',
        failure: ReadFailure.InvalidModel({
          issues: [{ path: [], detail: { code: 'issue-flood' } }],
        }),
      }),
    );

    expect(described.details).toEqual([
      t('issues.line-root', { detail: t('issues.issue-flood') }),
    ]);
  });
});

describe('a shared link that opened nothing', () => {
  const malformed = 'The link may have been cut off on the way.';

  const codecFailures: ByTag<ShareLinkFailure> = {
    TooLong: ShareLinkFailure.TooLong({
      length: shareLinkLimit + 1,
      limit: shareLinkLimit,
    }),
    PastReadBound: ShareLinkFailure.PastReadBound({ size: 9_000_000 }),
    NotAShareLink: ShareLinkFailure.NotAShareLink(),
    UnknownEncoding: ShareLinkFailure.UnknownEncoding({ prefix: '2' }),
    Malformed: ShareLinkFailure.Malformed({ message: malformed }),
    Unusable: ShareLinkFailure.Unusable({ sentence: 'the module trapped' }),
  };

  const linked = (failure: LinkFailure) =>
    describeFailure(t, StudioFailure.Link({ failure }));

  it.each([
    [
      'cut off',
      LinkFailure.Codec({ failure: codecFailures.Malformed }),
      t('notice.link-cut-off'),
    ],
    [
      'too long',
      LinkFailure.Codec({ failure: codecFailures.TooLong }),
      t('notice.link-too-long', {
        length: shareLinkLimit + 1,
        limit: shareLinkLimit,
      }),
    ],
    [
      'too large',
      LinkFailure.Read({ failure: readFailures.ExceededReadLimit }),
      t('notice.link-too-large'),
    ],
    [
      'not a model',
      LinkFailure.Read({ failure: readFailures.InvalidModel }),
      t('notice.link-not-a-model'),
    ],
    [
      'a newer encoding',
      LinkFailure.Codec({ failure: codecFailures.UnknownEncoding }),
      t('notice.link-encoding', { prefix: '2' }),
    ],
    [
      'the module failing',
      LinkFailure.Codec({ failure: codecFailures.Unusable }),
      t('notice.link-module'),
    ],
    [
      'the module not loading',
      LinkFailure.Module({
        failure: AssetFailure.Answered({ url: '/brotli.wasm', status: 404 }),
      }),
      t('notice.link-module'),
    ],
  ])('names a link that is %s as its cause', (_cause, failure, line) => {
    const described = linked(failure);

    expect(described.headline).toBe(t('notice.link-refused'));
    expect(described.details[0]).toBe(line);
  });

  it("words every codec refusal from its tag and never from the codec's English message", () => {
    for (const failure of Object.values(codecFailures)) {
      const { details } = linked(LinkFailure.Codec({ failure }));

      expect(details[0]).not.toContain(failure._tag);
      expect(details).not.toContain(malformed);
    }
  });

  it("keeps the module's text, the server's answer and the read's paths under the cause", () => {
    expect(
      linked(LinkFailure.Codec({ failure: codecFailures.Unusable })).details,
    ).toEqual([t('notice.link-module'), 'the module trapped']);
    expect(
      linked(
        LinkFailure.Module({
          failure: AssetFailure.Answered({ url: '/brotli.wasm', status: 404 }),
        }),
      ).details[1],
    ).toContain('/brotli.wasm');
    expect(
      linked(LinkFailure.Read({ failure: readFailures.InvalidWireDocument }))
        .details[1],
    ).toContain('detail.diagrams.0');
  });
});

describe.each(locales)('a failure a %s reader is shown', (locale) => {
  beforeEach(() => {
    chooseLanguage(locale);
  });

  afterEach(() => {
    chooseLanguage('en-CA');
    globalThis.localStorage.clear();
  });

  it('names the version a later release wrote and the versions this one reads, from the catalogue', () => {
    const said = activeTranslator().t;
    const described = describeFailure(
      said,
      StudioFailure.Read({
        name: 'later.yaml',
        failure: readFailures.LaterFormatVersion,
      }),
    );

    expect(described).toEqual({
      headline: said('notice.later-format-version', { name: 'later.yaml' }),
      details: [
        said('notice.later-format-version-detail', {
          stated: 4,
          first: 1,
          last: 3,
        }),
      ],
    });
    expect(described.headline).toContain('later.yaml');
    expect(described.details[0]).toMatch(/4.*1.*3/u);
  });

  it('keeps the file name and the schema path, and words the issue from the catalogue', () => {
    const said = activeTranslator().t;
    const described = describeFailure(said, studioFailures.Read);

    expect(described.headline).toContain('broken.json');
    expect(described.details).toEqual([
      said('issues.line', {
        path: 'detail.diagrams.0',
        detail: said('issues.type-mismatch', {
          expected: said('issues.kind-array'),
          received: said('issues.kind-undefined'),
        }),
      }),
    ]);
  });

  it("keeps the ids an operation names, under a sentence in the reader's language", () => {
    const described = describeFailure(
      activeTranslator().t,
      StudioFailure.Operation({
        failure: operationFailures.ChangedThreatNumber,
      }),
    );

    expect(described.details[0]).toContain('threat-moved');
    expect(described.details[0]).not.toBe(
      describeFailure(
        activeTranslator().t,
        StudioFailure.Operation({
          failure: operationFailures.DuplicateThreatId,
        }),
      ).details[0],
    );
  });

  it('words a shape edit on an element that is not a trust boundary by its own sentence, keeping the id', () => {
    const said = activeTranslator().t;
    const described = describeFailure(
      said,
      StudioFailure.Operation({
        failure: operationFailures.NotTrustBoundaryElement,
      }),
    );

    expect(described.details).toEqual([
      said('notice.op-not-trust-boundary', { id: 'element-process' }),
    ]);
    expect(described.details[0]).toContain('element-process');
  });

  it('keeps the text a browser raised, and the release that wrote a snapshot', () => {
    const { t: speak } = activeTranslator();

    expect(
      describeFailure(speak, studioFailures.RecoveryUnavailable).details,
    ).toEqual(['The browser refused storage.']);
    expect(
      describeFailure(
        speak,
        StudioFailure.StoredRecoveryRejected({
          problem: RecoveryProblem.EarlierRelease({ writer: '0.1.4' }),
        }),
      ).details[0],
    ).toContain('0.1.4');
  });

  it('words a session whose last restore never finished drawing in a sentence of its own', () => {
    const { t: speak } = activeTranslator();
    const unfinished = describeFailure(
      speak,
      StudioFailure.StoredRecoveryRejected({
        problem: RecoveryProblem.RestoreUnfinished(),
      }),
    );

    expect(unfinished.details).toEqual([
      speak('notice.snapshot-restore-unfinished'),
    ]);
    expect(unfinished.details).not.toEqual(
      describeFailure(speak, studioFailures.StoredRecoveryRejected).details,
    );
  });

  it('heads a session left unrestored with a line of its own, apart from a rejected snapshot', () => {
    const { t: speak } = activeTranslator();
    const { headline } = describeFailure(
      speak,
      StudioFailure.StoredRecoveryRejected({
        problem: RecoveryProblem.RestoreUnfinished(),
      }),
    );

    expect(headline).toBe(speak('notice.recovery-not-restored'));
    expect(headline).not.toBe(
      describeFailure(speak, studioFailures.StoredRecoveryRejected).headline,
    );
  });
});

describe('FailureNotice', () => {
  beforeEach(() => {
    modelStore.setState(dirtyStart, true);
  });

  it('holds a region in the page while there is nothing to say', () => {
    render(<FailureNotice failure={undefined} />);

    expect(screen.getByTestId('failure-notice').textContent).toBe('');
  });

  it('shows the refusal and every path under it', () => {
    render(<FailureNotice failure={studioFailures.Read} />);

    const { headline } = describeFailure(t, studioFailures.Read);

    expect(headline).toContain('broken.json');
    expect(screen.getByText(headline)).toBeDefined();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  it('leaves one detail line open beside the headline', () => {
    const { container } = render(
      <FailureNotice failure={studioFailures.Read} />,
    );

    expect(container.querySelector('details')).toBeNull();
  });

  it('folds several detail lines behind a disclosure naming their count', () => {
    const issues = [issue, { ...issue, path: ['detail', 'threats', 1] }];
    const { container } = render(
      <FailureNotice
        failure={StudioFailure.Read({
          name: 'broken.json',
          failure: ReadFailure.InvalidWireDocument({ issues }),
        })}
      />,
    );
    const summary = screen.getByText(
      new RegExp(`^${String(issues.length)}\\b`, 'u'),
    );

    expect(summary.tagName).toBe('SUMMARY');
    expect(container.querySelector('details')).not.toBeNull();
    expect(screen.getAllByRole('listitem')).toHaveLength(issues.length);
  });

  it('clears itself without moving the model, the stacks or the dirty state', async () => {
    dispatch(Action.FileRefused({ operation: 'open', reason: 'no' }));
    render(<StoredFailureNotice />);
    const before = modelStore.getState();

    await userEvent.click(
      screen.getByRole('button', { name: 'Dismiss problem' }),
    );

    const after = modelStore.getState();
    expect(after.lastFailure).toBeUndefined();
    expect(after.present).toBe(before.present);
    expect(after.past).toBe(before.past);
    expect(after.future).toBe(before.future);
    expect(isDirty(after)).toBe(isDirty(before));
    expect(screen.getByTestId('failure-notice').textContent).toBe('');
  });

  it('shows a later refusal after a dismissal', async () => {
    dispatch(Action.FileRefused({ operation: 'open', reason: 'no' }));
    render(<StoredFailureNotice />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Dismiss problem' }),
    );

    act(() => {
      dispatch(
        Action.ReadFailed({
          name: 'notes.txt',
          failure: ReadFailure.MalformedText({ message: 'not YAML' }),
        }),
      );
    });

    expect(screen.getByTestId('failure-notice').textContent).toContain(
      'notes.txt',
    );
  });
});
