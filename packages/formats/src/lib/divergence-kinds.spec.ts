import { elementIdSchema, threatIdSchema } from '@saerskriven/model';
import {
  boxAt,
  mitigationOf,
  modelWith,
  sharedModel,
  testDataPath,
  threatOf,
} from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import { readFileSync } from 'node:fs';
import type { DivergenceDetail } from './divergence-detail.js';
import { divergenceKinds, groupsAny } from './divergence-kinds.js';
import {
  divergenceLines,
  type Divergence,
  type DivergenceReason,
} from './divergence.js';
import { readOrImport } from './import.js';
import { readThreatDragon } from './threat-dragon-read.js';
import { writeThreatDragon } from './threat-dragon-write.js';

const entry = (
  detail: DivergenceDetail,
  reason: DivergenceReason = 'unrepresentable',
  subject: Divergence['subject'] = { kind: 'model' },
): Divergence => ({ subject, detail, reason });

const field = (name: string): Divergence =>
  entry({ code: 'field-not-retained', parameters: { path: [name] } });

const key = (path: string, reason?: DivergenceReason): Divergence =>
  entry({ code: 'key-undeclared', parameters: { path } }, reason);

const named = (id: string): Divergence =>
  entry(
    { code: 'note-name-dropped', parameters: { name: id } },
    'unrepresentable',
    { kind: 'element', id: elementIdSchema.parse(id) },
  );

const copied = (id: string): Divergence =>
  entry(
    { code: 'threat-split-across-elements', parameters: { count: 2 } },
    'split',
    { kind: 'threat', id: threatIdSchema.parse(id) },
  );

const textsOf = (divergences: readonly Divergence[]): readonly string[] =>
  divergenceKinds(divergences, 'kinds').map(({ text }) => text);

describe('divergenceKinds', () => {
  it('gives no line where nothing diverged', () => {
    expect(divergenceKinds([], 'kinds')).toEqual([]);
    expect(divergenceKinds([], 'full')).toEqual([]);
  });

  it('counts each kind on one line, in the order each first appears', () => {
    expect(
      divergenceKinds(
        [field('a'), copied('threat-1'), field('b'), copied('threat-2')],
        'kinds',
      ),
    ).toEqual([
      {
        code: 'field-not-retained',
        count: 2,
        text: '2 source fields the import does not retain (no place in the format)',
      },
      {
        code: 'threat-split-across-elements',
        count: 2,
        text: '2 threats, each written once under each of several elements (split by the format)',
      },
    ]);
  });

  it('keeps the whole line of an entry alone of its kind, naming its record', () => {
    const alone = named('note-1');
    expect(textsOf([field('a'), alone, field('b')])[1]).toBe(
      divergenceLines([alone])[0],
    );
  });

  it('keeps one code apart by its reason', () => {
    const divergences = [
      key('a', 'undeclared'),
      key('b', 'overridden'),
      key('c', 'undeclared'),
    ];
    expect(
      divergenceKinds(divergences, 'kinds').map(({ count }) => count),
    ).toEqual([2, 1]);
  });

  it('says of several keys that this version cannot keep them', () => {
    expect(textsOf([key('a', 'undeclared'), key('b', 'undeclared')])).toEqual([
      '2 keys the format does not declare (this version of saer cannot keep them, and rewriting the file refuses to drop them unless told to)',
    ]);
  });

  it('gives every entry its own line under full, in the recorded order', () => {
    const divergences = [field('a'), copied('threat-1'), field('b')];
    const kinds = divergenceKinds(divergences, 'full');
    expect(kinds.map(({ text }) => text)).toEqual(divergenceLines(divergences));
    expect(kinds.map(({ count }) => count)).toEqual([1, 1, 1]);
  });
});

const codeOf = (
  divergences: readonly Divergence[],
  code: DivergenceDetail['code'],
) => divergenceKinds(divergences, 'kinds').find((kind) => kind.code === code);

const sharedBy = (
  threats: readonly number[],
  fields: { readonly title?: string; readonly prose?: string },
): readonly Divergence[] =>
  writeThreatDragon(
    modelWith({
      elements: [boxAt('box', 0, 0)],
      threats: threats.map((number) => threatOf({ number, elements: ['box'] })),
      mitigations: [
        mitigationOf({
          id: 'shared',
          status: 'implemented',
          threats: threats.map((number) => `threat-${String(number)}`),
          ...fields,
        }),
      ],
    }),
  ).divergences;

describe('a kind recorded several times for one record', () => {
  it('counts the threats a titled mitigation is written into, not mitigations', () => {
    const divergences = sharedBy([1, 2, 3], { title: 'TLS', prose: 'Use it' });

    expect(codeOf(divergences, 'mitigation-title-merged')?.text).toMatch(
      /^3 threats whose mitigation title /u,
    );
    expect(codeOf(divergences, 'mitigation-status-dropped')?.text).toMatch(
      /^3 mitigation statuses under a threat, /u,
    );
  });

  it('counts the links to an empty mitigation, not mitigations', () => {
    expect(
      codeOf(sharedBy([1, 2, 3], {}), 'mitigation-empty-dropped')?.text,
    ).toMatch(/^3 links from a threat to a mitigation /u);
  });

  it('counts the drawings of a note on several diagrams, not notes', () => {
    const labelled = {
      ...sharedModel,
      elements: sharedModel.elements.map((element) =>
        element.kind === 'text'
          ? { ...element, name: 'Legend', outOfScope: true }
          : element,
      ),
    };
    const { divergences } = writeThreatDragon(labelled);

    expect(codeOf(divergences, 'note-name-dropped')?.text).toMatch(
      /^2 drawings of a note, /u,
    );
    expect(codeOf(divergences, 'scope-marking-dropped')?.text).toMatch(
      /^2 drawings of a note or a trust boundary, /u,
    );
  });

  it('counts the stamps of a release, which a file repeats on its diagrams', () => {
    const read = Result.getOrThrow(
      readThreatDragon(
        readFileSync(
          testDataPath('threat-dragon/demo/iot-device.json'),
          'utf8',
        ),
      ),
    );
    const written = writeThreatDragon(read.model, read.source);

    expect(codeOf(written.divergences, 'release-restamped')?.text).toMatch(
      /^2 release stamps in the source, /u,
    );
  });

  it('counts the further occurrences of an OTM threat and of its mitigation, not threats', () => {
    const occurrence = {
      threat: 't',
      state: 'exposed',
      mitigations: [{ mitigation: 'm', state: 'required' }],
    };
    const component = (id: string) => ({
      id,
      name: id,
      type: 'web',
      parent: { trustZone: 'z' },
      threats: [occurrence],
    });
    const imported = Result.getOrThrow(
      readOrImport(
        JSON.stringify({
          otmVersion: '0.2.0',
          project: { id: 'p', name: 'P' },
          trustZones: [{ id: 'z', name: 'Z', risk: { trustRating: 1 } }],
          components: ['a', 'b', 'c'].map(component),
          threats: [{ id: 't', name: 'T', risk: { likelihood: 1, impact: 1 } }],
          mitigations: [{ id: 'm', name: 'M', riskReduction: 1 }],
        }),
      ),
    );

    expect(imported.model.threats).toHaveLength(3);
    expect(codeOf(imported.divergences, 'otm-threat-split')?.text).toMatch(
      /^2 further occurrences of a threat, /u,
    );
    expect(codeOf(imported.divergences, 'otm-mitigation-split')?.text).toMatch(
      /^2 further occurrences of a mitigation, /u,
    );
  });
});

describe('groupsAny', () => {
  it('holds once a line stands for more than one entry', () => {
    const divergences = [field('a'), field('b')];
    expect(groupsAny(divergenceKinds(divergences, 'kinds'))).toBe(true);
    expect(groupsAny(divergenceKinds(divergences, 'full'))).toBe(false);
    expect(groupsAny(divergenceKinds([field('a')], 'kinds'))).toBe(false);
  });
});
