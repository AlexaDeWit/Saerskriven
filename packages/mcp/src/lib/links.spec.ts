import { committedText } from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import { getElement, renderElementRecord } from './get-element.js';
import { getThreat, renderThreatRecord } from './get-threat.js';
import { inspect, renderInspection } from './inspect.js';
import { answerOf, treeHolding } from './read-tools.fixtures.js';
import {
  renderElementSearch,
  searchElements,
  searchElementsArgumentsSchema,
} from './search-elements.js';
import {
  renderRecordSearch,
  searchRecords,
  searchRecordsArgumentsSchema,
} from './search-records.js';
import {
  renderThreatSearch,
  searchThreats,
  searchThreatsArgumentsSchema,
} from './search-threats.js';

const workspace = treeHolding(
  committedText('saerskriven', 'feature-complete.yaml').replace(
    'label: Patient phone policy',
    'label: \'Patient "phone" policy\'',
  ),
);

const identity = {
  label: 'Identity check design',
  url: 'https://wiki.clinic.example/design/identity',
};

const threatsIn = (format: 'concise' | 'detailed') =>
  answerOf(
    searchThreats(
      workspace,
      searchThreatsArgumentsSchema.parse({
        response_format: format,
        query: 'birth date',
      }),
    ),
  );

const recordsIn = (format: 'concise' | 'detailed') =>
  answerOf(
    searchRecords(
      workspace,
      searchRecordsArgumentsSchema.parse({
        response_format: format,
        threat: 'threat-spoofing',
      }),
    ),
  );

const bookingIn = (format: 'concise' | 'detailed') =>
  answerOf(
    searchElements(
      workspace,
      searchElementsArgumentsSchema.parse({
        response_format: format,
        element: 'process-booking',
      }),
    ),
  );

describe('the links a read carries', () => {
  it('are counted on a concise threat and listed on a detailed one, in its text too', () => {
    const [concise] = threatsIn('concise').threats;
    expect(concise).toMatchObject({ id: 'threat-spoofing', linkCount: 1 });
    expect(concise).not.toHaveProperty('links');
    const detailed = threatsIn('detailed');
    expect(detailed.threats[0]).toMatchObject({ links: [identity] });
    expect(detailed.threats[0]).not.toHaveProperty('linkCount');
    expect(renderThreatSearch(threatsIn('concise')).join('\n')).toContain(
      ', links 1',
    );
    expect(renderThreatSearch(detailed)).toContain(
      `    links: "Identity check design" ${identity.url}`,
    );
  });

  it('are counted on a concise record, an assumption included, and listed on a detailed one with the label quoted', () => {
    const concise = recordsIn('concise').records;
    expect(
      concise.map((row) => [row.id, row.linkCount, 'links' in row]),
    ).toEqual([
      ['mitigation-one-time-code', 1, false],
      ['assumption-unconfirmed', 1, false],
    ]);
    expect(renderRecordSearch(recordsIn('concise'))).toContain('    links: 1');
    expect(renderRecordSearch(recordsIn('detailed'))).toEqual(
      expect.arrayContaining([
        '    links: "Patient \\"phone\\" policy" https://wiki.clinic.example/policies/phone',
        '      links: "SMS provider docs" https://sms.example/docs',
      ]),
    );
  });

  it('are counted on a concise element and listed on a detailed one', () => {
    expect(bookingIn('concise').elements[0]).toMatchObject({ linkCount: 2 });
    expect(bookingIn('detailed').elements[0]).toMatchObject({
      links: [
        {
          label: 'Booking service source',
          url: 'https://git.clinic.example/booking/blob/main/src/server.ts#L12',
        },
        { label: 'Ticket #42', url: 'http://tracker.clinic.example/42' },
      ],
    });
    expect(renderElementSearch(bookingIn('concise')).join('\n')).toContain(
      ', links 2)',
    );
    expect(renderElementSearch(bookingIn('detailed'))).toContain(
      '    links: "Booking service source" https://git.clinic.example/booking/blob/main/src/server.ts#L12, "Ticket #42" http://tracker.clinic.example/42',
    );
  });

  it('are listed by the reads of one threat and one element', () => {
    expect(
      renderThreatRecord(
        answerOf(getThreat(workspace, { ref: 'threat-spoofing' })),
      ),
    ).toContain(`links: "Identity check design" ${identity.url}`);
    expect(
      renderElementRecord(
        answerOf(
          getElement(workspace, {
            element: 'process-booking',
            depth: 1,
            offset: 0,
          }),
        ),
      ).join('\n'),
    ).toContain('links: "Booking service source"');
  });

  it('are counted on the assumptions an inspection lists, in its text too', () => {
    const modelWide = treeHolding(
      committedText('saerskriven', 'feature-complete.yaml').replace(
        '    prose: The model is reviewed when the booking service changes.\n',
        [
          '    prose: The model is reviewed when the booking service changes.',
          '    links:',
          '      - label: Review checklist',
          '        url: https://wiki.clinic.example/review',
          '      - label: Change log',
          '        url: https://git.clinic.example/booking/changes',
          '',
        ].join('\n'),
      ),
    );
    const inspection = Result.getOrThrow(inspect(modelWide, {}));
    expect(
      inspection.result.kind === 'inspected'
        ? inspection.result.assumptions
        : [],
    ).toEqual([
      expect.objectContaining({ id: 'assumption-model', linkCount: 2 }),
    ]);
    expect(
      inspection.result.kind === 'inspected'
        ? inspection.result.assumptions?.map((row) => 'links' in row)
        : [],
    ).toEqual([false]);
    const text = renderInspection(inspection).join('\n');
    expect(text).toContain('\n    links: 2\n');
    expect(text).not.toContain('Review checklist');
    expect(text).not.toContain('https://wiki.clinic.example/review');
  });
});
