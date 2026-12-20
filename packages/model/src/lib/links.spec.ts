import { Result } from 'effect';
import { elementId, registerModel } from '../fixtures.js';
import { compareModels } from './compare.js';
import { setElementDetails } from './element-operations.js';
import {
  linkHost,
  linkLimits,
  linkRefusal,
  linksOf,
  linkSchema,
  withLinks,
  type Link,
} from './links.js';
import { mergeElements } from './merge-operations.js';
import { modelOf } from './operations.fixtures.js';
import { parseModel, type Model } from './parse.js';
import { toParseIssues } from './parse-issue.js';

const design: Link = {
  label: 'Design page',
  url: 'https://example.com/design#flows',
};
const ticket: Link = { label: 'Ticket 12', url: 'http://tracker.test/12' };

const checkout = elementId('element-checkout');
const ledger = elementId('element-ledger');
const pay = elementId('element-pay-flow');

const elementOf = (model: Model, id: string) =>
  model.elements.find((element) => element.id === id);

const issuesOf = (link: unknown) => {
  const parsed = linkSchema.safeParse(link);
  return parsed.success
    ? []
    : toParseIssues(parsed.error.issues, link).map(({ path, detail }) => [
        path.join('.'),
        detail.code,
      ]);
};

describe('a link', () => {
  it.each([
    ['https://example.com', undefined],
    ['HTTP://EXAMPLE.COM:8080/a?b#c', undefined],
    ['https://example.com/a(b)c', undefined],
    ['ftp://example.com/file', 'url-not-web'],
    ['javascript:alert(1)', 'url-not-web'],
    ['//example.com/relative', 'url-not-web'],
    ['example.com', 'url-not-web'],
    ['http:example.com', 'url-not-web'],
    ['https://example.com/two words', 'url-not-web'],
    [' https://example.com', 'url-not-web'],
    ['https://', 'url-not-web'],
    ['https://user:secret@example.com/', 'url-credentials'],
    ['https://user@example.com/', 'url-credentials'],
    ['https://@example.com/', 'url-credentials'],
    ['https:///user:secret@example.com/', 'url-not-web'],
    ['https:////user@example.com', 'url-not-web'],
    ['https:///example.com/', 'url-not-web'],
    ['https://\\user@example.com/', 'url-credentials'],
    ['https://example.com/a@b', undefined],
    [`https://example.com/${'a'.repeat(linkLimits.urlLength)}`, 'url-long'],
  ])('with the address %j is refused for %s', (url, refusal) => {
    expect(linkRefusal({ label: 'Source', url })).toBe(refusal);
  });

  it.each([
    ['   ', 'label-empty'],
    ['', 'label-empty'],
    ['two\nlines', 'label-lines'],
    ['carriage\rreturn', 'label-lines'],
    ['a'.repeat(linkLimits.labelLength + 1), 'label-long'],
    ['soft\u00ADhyphen', 'character-refused'],
    [' padded ', undefined],
    ['[x](javascript:alert(1)) <b>', undefined],
  ])('with the label %j is refused for %s', (label, refusal) => {
    expect(linkRefusal({ label, url: design.url })).toBe(refusal);
  });

  it('names its own parse issues, at the label and at the address', () => {
    expect(issuesOf({ label: ' \t', url: 'mailto:a@example.com' })).toEqual([
      ['label', 'link-label-refused'],
      ['url', 'link-url-refused'],
    ]);
    expect(issuesOf(design)).toEqual([]);
  });

  it('shows the host its address names, port included', () => {
    expect(linkHost('https://Example.com:8443/path?q')).toBe(
      'example.com:8443',
    );
    expect(linkHost('ftp://example.com')).toBe('');
  });

  it('is held in an absent list where a record keeps none, which readers take as empty', () => {
    const [shopper] = registerModel.elements;
    expect(linksOf(shopper)).toEqual([]);
    expect(withLinks(shopper, [design]).links).toEqual([design]);
    expect(linksOf(withLinks({ ...shopper, links: [design] }, []))).toEqual([]);
  });
});

describe('the links of a record', () => {
  it('read where every kind of record holds them, and refuse a parse at the link that breaks a rule', () => {
    const linked = {
      ...registerModel,
      elements: registerModel.elements.map((element) =>
        element.id === pay ? { ...element, links: [design] } : element,
      ),
      threats: registerModel.threats.map((threat) => ({
        ...threat,
        links: [ticket],
      })),
      mitigations: registerModel.mitigations.map((mitigation) => ({
        ...mitigation,
        links: [design, ticket],
      })),
      assumptions: registerModel.assumptions.map((assumption) => ({
        ...assumption,
        links: [ticket],
      })),
    };
    const read = parseModel(linked);
    expect(Result.isSuccess(read)).toBe(true);
    const refused = parseModel({
      ...linked,
      mitigations: [
        {
          ...linked.mitigations[0],
          links: [design, { label: 'Wiki', url: 'file:///etc/passwd' }],
        },
      ],
    });
    expect(
      Result.isFailure(refused)
        ? refused.failure.issues.map(({ path, detail }) => [path, detail.code])
        : [],
    ).toEqual([[['mitigations', 0, 'links', 1, 'url'], 'link-url-refused']]);
  });

  it('change on an element as one details edit, and an empty list takes every link off', () => {
    const linked = modelOf(
      setElementDetails(registerModel, checkout, { links: [design, ticket] }),
    );
    expect(elementOf(linked, checkout)?.links).toEqual([design, ticket]);
    expect(
      Result.getOrUndefined(
        setElementDetails(linked, checkout, {
          description: 'Takes payment details.',
        }),
      ),
    ).toBe(linked);
    const cleared = modelOf(setElementDetails(linked, checkout, { links: [] }));
    expect(linksOf(elementOf(cleared, checkout) ?? { links: [] })).toEqual([]);
  });

  it('move to the element a merge keeps, after its own and once each', () => {
    const withCard = modelOf(
      setElementDetails(registerModel, ledger, { links: [design, ticket] }),
    );
    const kept = modelOf(
      setElementDetails(withCard, checkout, { links: [ticket] }),
    );
    const merged = modelOf(mergeElements(kept, ledger, checkout));
    expect(elementOf(merged, checkout)?.links).toEqual([ticket, design]);
  });

  it('are compared by two models, an absent list matching an empty one', () => {
    const linked = modelOf(
      setElementDetails(registerModel, checkout, { links: [design] }),
    );
    expect(compareModels(registerModel, linked).differences).toEqual([
      {
        register: 'element',
        id: checkout,
        fields: [{ field: 'links', first: [], second: [design] }],
      },
    ]);
    const emptied = {
      ...registerModel,
      threats: registerModel.threats.map((threat) => ({
        ...threat,
        links: [],
      })),
    };
    expect(compareModels(registerModel, emptied).differences).toEqual([]);
  });
});
