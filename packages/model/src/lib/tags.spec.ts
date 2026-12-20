import { Result } from 'effect';
import { elementId, registerModel } from '../fixtures.js';
import { compareModels } from './compare.js';
import { setElementDetails } from './element-operations.js';
import { mergeElements } from './merge-operations.js';
import { modelOf } from './operations.fixtures.js';
import { parseModel, type Model } from './parse.js';
import { toParseIssues } from './parse-issue.js';
import {
  isTag,
  modelTags,
  normalizedTags,
  tagLimits,
  tagRefusal,
  tagsOf,
  tagsSchema,
  taggedThreats,
  withTags,
} from './tags.js';

const checkout = elementId('element-checkout');
const ledger = elementId('element-ledger');

const elementOf = (model: Model, id: string) =>
  model.elements.find((element) => element.id === id);

const issuesOf = (tags: unknown) => {
  const parsed = tagsSchema.safeParse(tags);
  return parsed.success
    ? []
    : toParseIssues(parsed.error.issues, tags).map(({ path, detail }) => [
        path.join('.'),
        detail.code,
      ]);
};

describe('a tag', () => {
  it.each([
    ['release-2', undefined],
    ['  padded  ', undefined],
    ['*bold* [x](#y) <b>', undefined],
    ['', 'empty'],
    [' \t ', 'empty'],
    ['two\nlines', 'lines'],
    ['a'.repeat(tagLimits.length), undefined],
    ['a'.repeat(tagLimits.length + 1), 'long'],
    ['soft\u00ADhyphen', 'character-refused'],
  ])('%j is refused for %s once trimmed', (tag, refusal) => {
    expect(tagRefusal(tag)).toBe(refusal);
  });

  it('is held trimmed, so the schema refuses one with a space at either end', () => {
    expect(isTag('Team A')).toBe(true);
    expect(isTag(' Team A')).toBe(false);
    expect(issuesOf(['ok', ' padded', ''])).toEqual([
      ['1', 'tag-refused'],
      ['2', 'tag-refused'],
    ]);
  });

  it('is held once on a record, matched case and all', () => {
    expect(issuesOf(['Team', 'team'])).toEqual([]);
    expect(issuesOf(['team', 'team'])).toEqual([['', 'tag-repeated']]);
    expect(normalizedTags([' team', 'Team', 'team ', 'x'])).toEqual([
      'team',
      'Team',
      'x',
    ]);
  });

  it('is held in an absent list where a record carries none, which readers take as empty', () => {
    const [shopper] = registerModel.elements;
    expect(tagsOf(shopper)).toEqual([]);
    expect(withTags(shopper, ['web']).tags).toEqual(['web']);
    expect(withTags({ ...shopper, tags: ['web'] }, []).tags).toBeUndefined();
  });
});

describe('the tags of a record', () => {
  const tagged = {
    ...registerModel,
    elements: registerModel.elements.map((element) =>
      element.id === ledger ? { ...element, tags: ['finance', 'v2'] } : element,
    ),
    threats: registerModel.threats.map((threat, index) =>
      index === 0 ? { ...threat, tags: ['v2'] } : threat,
    ),
  };

  it('read on elements and threats, and refuse a parse at the tag that breaks a rule', () => {
    expect(Result.isSuccess(parseModel(tagged))).toBe(true);
    const refused = parseModel({
      ...tagged,
      threats: tagged.threats.map((threat, index) =>
        index === 0 ? { ...threat, tags: ['v2', 'v2'] } : threat,
      ),
    });
    expect(
      Result.isFailure(refused)
        ? refused.failure.issues.map(({ path, detail }) => [path, detail.code])
        : [],
    ).toEqual([[['threats', 0, 'tags'], 'tag-repeated']]);
  });

  it('change on an element as one details edit, trimmed and once each, and an empty list takes every tag off', () => {
    const changed = modelOf(
      setElementDetails(registerModel, checkout, {
        tags: [' web ', 'web', 'Web'],
      }),
    );
    expect(elementOf(changed, checkout)?.tags).toEqual(['web', 'Web']);
    expect(
      Result.getOrUndefined(
        setElementDetails(changed, checkout, { tags: ['web', 'Web'] }),
      ),
    ).toBe(changed);
    const cleared = modelOf(setElementDetails(changed, checkout, { tags: [] }));
    expect(elementOf(cleared, checkout)?.tags).toBeUndefined();
  });

  it('move to the element a merge keeps, after its own and once each', () => {
    const kept = modelOf(
      setElementDetails(tagged, checkout, { tags: ['v2', 'web'] }),
    );
    const merged = modelOf(mergeElements(kept, ledger, checkout));
    expect(elementOf(merged, checkout)?.tags).toEqual(['v2', 'web', 'finance']);
  });

  it('are compared by two models as a set, an absent list matching an empty one', () => {
    const one = modelOf(
      setElementDetails(registerModel, checkout, { tags: ['a', 'b'] }),
    );
    const other = modelOf(
      setElementDetails(registerModel, checkout, { tags: ['b', 'a'] }),
    );
    expect(compareModels(one, other).differences).toEqual([]);
    expect(compareModels(registerModel, one).differences).toEqual([
      {
        register: 'element',
        id: checkout,
        fields: [{ field: 'tags', first: [], second: ['a', 'b'] }],
      },
    ]);
    const emptied = {
      ...registerModel,
      threats: registerModel.threats.map((threat) => ({ ...threat, tags: [] })),
    };
    expect(compareModels(registerModel, emptied).differences).toEqual([]);
  });

  it('are offered once each across the model, and keep the threats a filter by tag keeps', () => {
    expect(modelTags(tagged)).toEqual(['finance', 'v2']);
    const onLedger = tagged.threats.filter(
      (threat) =>
        threat.elements.includes(ledger) || threat === tagged.threats[0],
    );
    expect(
      taggedThreats(tagged.threats, tagged.elements, 'v2').map(({ id }) => id),
    ).toEqual(onLedger.map(({ id }) => id));
    expect(taggedThreats(tagged.threats, tagged.elements, 'V2')).toEqual([]);
  });
});
