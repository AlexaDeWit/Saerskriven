import { elementIdSchema, threatIdSchema } from '@saerskriven/model';
import type { DivergenceDetail } from './divergence-detail.js';
import { divergenceKinds, groupsAny } from './divergence-kinds.js';
import {
  divergenceLines,
  type Divergence,
  type DivergenceReason,
} from './divergence.js';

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
        text: '2 threats, each written once under every element it names (split by the format)',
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

describe('groupsAny', () => {
  it('holds once a line stands for more than one entry', () => {
    const divergences = [field('a'), field('b')];
    expect(groupsAny(divergenceKinds(divergences, 'kinds'))).toBe(true);
    expect(groupsAny(divergenceKinds(divergences, 'full'))).toBe(false);
    expect(groupsAny(divergenceKinds([field('a')], 'kinds'))).toBe(false);
  });
});
