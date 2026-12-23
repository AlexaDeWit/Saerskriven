import { defaultRenderTheme } from '@saerskriven/canvas';
import type { Assumption, Model } from '@saerskriven/model';
import {
  assumptionOf,
  elementId,
  mitigationOf,
  modelFrom,
  repositoryRoot,
  threatOf,
} from '@saerskriven/model/fixtures';
import { join } from 'node:path';
import { exportText } from '../messages/catalogues.js';
import {
  everyGlyphModel,
  translatedLocales,
  twoDiagramsModel,
} from '../render.fixtures.js';
import { renderRegister } from './markdown-register.js';
import { badgeLabel, renderTerms } from './terms.js';
import { deepestProse } from './register-tree.js';
import { renderSvg } from './svg-document.js';
import { renderTypst } from './typst-document.js';

const goldenPath = join(
  repositoryRoot,
  'test-data/render/two-diagrams.snapshot.typ',
);

const sourceOf = (model: Model): string => renderTypst(model, 'en-CA').typst;

const recordsModel = (
  mitigations: readonly {
    readonly prose: string;
    readonly threats?: readonly string[];
  }[],
  assumptions: readonly {
    readonly prose: string;
    readonly status?: Assumption['status'];
    readonly threats?: readonly string[];
    readonly appliesToModel?: boolean;
  }[] = [],
): Model => ({
  ...modelFrom({ threats: [threatOf({ number: 1 }), threatOf({ number: 2 })] }),
  mitigations: mitigations.map((fields, index) =>
    mitigationOf({
      id: `mitigation-${String(index)}`,
      threats: ['threat-1'],
      ...fields,
    }),
  ),
  assumptions: assumptions.map((fields, index) =>
    assumptionOf({
      id: `assumption-${String(index)}`,
      status: 'valid',
      threats: ['threat-1'],
      ...fields,
    }),
  ),
});

const modelScoped = { threats: [], appliesToModel: true } as const;

const modelSectionOf = (source: string): string => {
  const [, section = '', next = ''] = source.split('#heading(level: 2)[');
  return next.startsWith('#"Threat 1: ') ? section : '';
};

const callsOutsideLiterals = (source: string): Set<string> =>
  new Set(
    [...withoutLiterals(source).matchAll(/#(""|[a-z-]+|.)/gu)].map(
      (found) => found[1],
    ),
  );

const between = (source: string, from: string, to: string): string =>
  source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));

const proseOf = (written: string): string =>
  sourceOf(
    modelFrom({ threats: [threatOf({ number: 1, description: written })] }),
  );

const nested = (levels: number): string => `${'> '.repeat(levels)}bottom`;

const quotesIn = (source: string): number =>
  source.split('#quote(block: true)[').length - 1;

const withoutLiterals = (source: string): string =>
  source.replace(/"(?:[^"\\]|\\[\s\S])*"/gu, '""');

describe('the Typst document', () => {
  it('matches the golden file committed under test-data, on a second run too', async () => {
    const first = sourceOf(twoDiagramsModel);
    const second = sourceOf(twoDiagramsModel);
    expect(second).toBe(first);
    await expect(second).toMatchFileSnapshot(goldenPath);
  });

  it('keeps Markdown navigation out of the PDF text', () => {
    const source = sourceOf(modelFrom({ threats: [threatOf({ number: 7 })] }));
    expect(source).not.toContain('<a name="threat-7">');
    expect(source).not.toContain('(#threat-7)');
  });

  it('draws every diagram of the model, ahead of the register', () => {
    const source = sourceOf(twoDiagramsModel);
    const images = source.split('#image(bytes(').length - 1;
    expect(images).toBe(twoDiagramsModel.diagrams.length);
    expect(source.indexOf('#image(bytes(')).toBeLessThan(
      source.indexOf('threat register'),
    );
  });

  it('reports a flow endpoint no diagram could draw', () => {
    expect(renderTypst(everyGlyphModel, 'en-CA').unplaced).toEqual([
      { flow: 'el-replay', side: 'source', element: 'el-request' },
    ]);
  });
});

describe('a value out of the model', () => {
  it('reaches the source inside a string literal and nowhere else', () => {
    const source = proseOf(
      '#eval("1+1") #include "/etc/passwd" #read("/etc/passwd")',
    );
    expect(source).toContain('#eval(\\"1+1\\")');
    expect(withoutLiterals(source)).not.toContain('#eval');
    expect(withoutLiterals(source)).not.toContain('#read');
    expect(withoutLiterals(source)).not.toContain('#include');
  });

  it('cannot close the literal it is written in', () => {
    const source = proseOf('a" + read("/etc/passwd") + "b');
    expect(source).toContain('a\\" + read(\\"/etc/passwd\\") + \\"b');
    expect(withoutLiterals(source)).not.toContain('read');
  });

  it('cannot escape the literal with a trailing backslash', () => {
    expect(proseOf('trailing \\')).toContain('"trailing \\\\"');
  });

  it('carries markup characters through as text', () => {
    const source = proseOf('stars \\*not bold\\* and \\_not italic\\_');
    expect(source).toContain('stars *not bold* and _not italic_');
    expect(withoutLiterals(source)).not.toContain('*');
    expect(withoutLiterals(source)).not.toContain('_');
  });

  it('writes a control character as a Typst escape', () => {
    const title = `bell${String.fromCodePoint(7)}end`;
    expect(sourceOf(modelFrom({ threats: [], title: title }))).toContain(
      'bell\\u{7}end',
    );
  });
});

describe('threat prose', () => {
  it('writes a raw HTML node as the text the author wrote', () => {
    const source = proseOf('Set <span onclick="boom()">the flag</span> first.');
    expect(source).toContain('#"<span onclick=\\"boom()\\">"');
    expect(source).toContain('the flag');
    expect(withoutLiterals(source)).not.toContain('<span');
    expect(withoutLiterals(source)).not.toContain('onclick');
  });

  it('keeps a mitigation an author wrote as HTML alone', () => {
    const model = recordsModel([{ prose: '<img src=x onerror="alert(1)">' }]);
    expect(sourceOf(model)).toContain('<img src=x onerror=');
    expect(renderRegister(model, 'en-CA')).toContain('<img src=x onerror=');
  });

  it('writes a list as a Typst list', () => {
    expect(proseOf('- one\n- two')).toContain('#list([#"one"], [#"two"])');
  });

  it('writes a numbered list as a Typst enumeration', () => {
    expect(proseOf('3. one\n4. two')).toContain(
      '#enum(start: 3, [#"one"], [#"two"])',
    );
  });

  it('writes emphasis, strong and code through Typst functions', () => {
    const source = proseOf('*a* **b** `c`');
    expect(source).toContain('#emph[#"a"]');
    expect(source).toContain('#strong[#"b"]');
    expect(source).toContain('#raw("c")');
  });

  it('keeps the lines of a fenced code block', () => {
    expect(proseOf('```\nfirst\nsecond\n```')).toContain(
      '#raw(block: true, "first\nsecond")',
    );
  });

  it('writes a link as its own text with the address beside it', () => {
    const source = proseOf('A [link](https://example.invalid/x).');
    expect(source).toContain('#"link"');
    expect(source).toContain('#" (https://example.invalid/x)"');
    expect(withoutLiterals(source)).not.toContain('#link("');
  });

  it('writes an autolink once, not as its own address twice', () => {
    const source = proseOf('See <https://example.invalid/x> for more.');
    expect(source).toContain('#"https://example.invalid/x"');
    expect(source).not.toContain('#" (https://example.invalid/x)"');
  });

  it('keeps the address of a link definition and of an image', () => {
    expect(proseOf('![a picture](https://example.invalid/p.png)')).toContain(
      '#" (https://example.invalid/p.png)"',
    );
    expect(proseOf('[cite]: https://example.invalid/d')).toContain(
      '#"[cite]: https://example.invalid/d"',
    );
  });

  it('writes a quote, a rule, a break and a strikethrough', () => {
    expect(proseOf('> quoted')).toContain('#quote(block: true)[');
    expect(proseOf('a\n\n---\n\nb')).toContain('#line(length: 100%)');
    expect(proseOf('a\\\nb')).toContain('#linebreak()');
    expect(proseOf('~~gone~~')).toContain('#strike[#"gone"]');
  });

  it('writes a table and a heading inside prose', () => {
    const source = proseOf('| a | b |\n| - | - |\n| 1 | 2 |\n\n## Inside');
    expect(source).toContain('#table(columns: 2,');
    expect(source).toContain('#heading(level: 4)[#"Inside"]');
  });

  it('writes a footnote as its reference and its text', () => {
    const source = proseOf('A claim[^1].\n\n[^1]: The evidence.');
    expect(source).toContain('#"[1]"');
    expect(source).toContain('#"The evidence."');
  });

  it('writes a reference-style image as its alternative text', () => {
    const source = proseOf(
      '![a picture][p]\n\n[p]: https://example.invalid/p.png',
    );
    expect(source).toContain('#"a picture"');
  });

  it('writes a reference-style link as its text', () => {
    const source = proseOf(
      'See [the policy][p].\n\n[p]: https://example.invalid/p',
    );
    expect(source).toContain('#"the policy"');
    expect(source).toContain('#"[p]: https://example.invalid/p"');
  });

  it('collapses a soft line break inside a paragraph to a space', () => {
    expect(proseOf('first\nsecond')).toContain('#"first second"');
  });
});

describe("a threat's records", () => {
  it('lists the linked records with their status badges, in model order', () => {
    const source = sourceOf(
      recordsModel(
        [
          { prose: 'alpha' },
          { prose: 'elsewhere', threats: ['threat-2'] },
          { prose: 'beta' },
        ],
        [{ prose: 'gamma' }],
      ),
    );
    const threatOne = between(source, '#"Threat 1: ', '#"Threat 2: ');
    const mitigations = between(
      threatOne,
      '#strong[#"Mitigations"]',
      '#strong[#"Assumptions"]',
    );
    const assumptions = threatOne.slice(
      threatOne.indexOf('#strong[#"Assumptions"]'),
    );
    expect(mitigations.split('#saer-badge(').length - 1).toBe(2);
    expect(mitigations.indexOf('#"alpha"')).toBeLessThan(
      mitigations.indexOf('#"beta"'),
    );
    expect(mitigations.indexOf('#"alpha"')).toBeGreaterThan(-1);
    expect(assumptions.split('#saer-badge(').length - 1).toBe(1);
    expect(assumptions).toContain('#"gamma"');
    expect(threatOne).not.toContain('elsewhere');
  });

  it('writes record prose under the promises threat prose keeps', () => {
    const source = sourceOf(
      recordsModel([
        { prose: '# Rollout\n\n- one\n- two\n\n<b onclick="x()">bold</b>' },
      ]),
    );
    expect(source).toContain('#heading(level: 3)[#"Rollout"]');
    expect(source).toContain('#list([#"one"], [#"two"])');
    expect(source).toContain('#"<b onclick=\\"x()\\">"');
    expect(withoutLiterals(source)).not.toContain('<b');
  });
});

describe('the layout of the register', () => {
  const source = sourceOf(recordsModel([{ prose: 'alpha' }]));

  it('links a number in the overview to its section', () => {
    expect(source).toContain('[#link(<threat-2>)[#"2"]]');
    expect(source).toMatch(
      /#heading\(level: 2\)\[#"Threat 2: [^\n]*\] <threat-2>/u,
    );
  });

  it('repeats the names of the overview columns, as a header', () => {
    expect(source).toContain(
      `table.header([#"${exportText('en-CA').t('register.number')}"]`,
    );
  });

  it("leaves an author's table without a header that must fit on one page", () => {
    expect(proseOf('| a | b |\n| - | - |\n| 1 | 2 |')).toContain(
      '#table(columns: 2,\n[#"a"], [#"b"],\n[#"1"], [#"2"],\n)',
    );
  });

  it("keeps a section's label, and a record's status, with what follows", () => {
    const lead = '#saer-lead[';
    expect(source).toContain(`${lead}#strong[#"Mitigations"]]`);
    expect(source).toContain(`${lead}#saer-badge(`);
  });

  it("keeps a threat's facts together, and an author's list as it is", () => {
    expect(source.split('#saer-facts(list(').length - 1).toBe(2);
    expect(proseOf('- one\n- two')).toContain('#list([#"one"], [#"two"])');
  });

  it('spaces the items of a loose list', () => {
    expect(proseOf('- one\n\n- two')).toContain(
      '#list(tight: false, [#"one"], [#"two"])',
    );
    expect(proseOf('3. one\n\n4. two')).toContain(
      '#enum(start: 3, tight: false, [#"one"], [#"two"])',
    );
  });

  it("draws tables and rules in the theme's muted colour", () => {
    const { typst } = renderTypst(twoDiagramsModel, 'en-CA', {
      ...defaultRenderTheme,
      colours: { ...defaultRenderTheme.colours, muted: '#A0A0B8' },
    });
    expect(typst).toContain(
      '#set table(inset: 5pt, stroke: 0.5pt + rgb("#A0A0B8"))',
    );
    expect(typst).toContain('#set line(stroke: 0.5pt + rgb("#A0A0B8"))');
  });

  it("gives each drawing its diagram's title as alternative text", () => {
    const { typst } = renderTypst(twoDiagramsModel, 'en-CA');
    for (const { title } of twoDiagramsModel.diagrams) {
      expect(typst).toContain(`format: "svg", alt: "${title}"`);
    }
  });
});

describe("a threat's flags", () => {
  it('carry the badge of a mitigated threat with only proposed work in its Flags field', () => {
    const source = sourceOf({
      ...recordsModel([{ prose: 'alpha' }]),
      threats: [
        threatOf({ number: 1, status: 'mitigated' }),
        threatOf({ number: 2 }),
      ],
    });
    expect(source).toContain('#"Threat 1: ');
    expect(source).toContain('#"Threat 2: ');
    const flagsOf = (heading: string): string =>
      between(source.slice(source.indexOf(heading)), '#strong[#"Flags"]', '\n');
    const flagged = flagsOf('#"Threat 1: ');
    expect(flagged.split('#saer-badge(').length - 1).toBe(1);
    expect(flagged).toContain(
      `#saer-badge("${badgeLabel({ kind: 'flag', value: 'mitigated-without-implemented-work' }, renderTerms('en-CA'))}"`,
    );
    expect(flagsOf('#"Threat 2: ')).not.toContain('#saer-badge(');
  });
});

describe('a threat that applies to the model', () => {
  it.each([
    ['alone where it attaches to no element', [], ''],
    ['ahead of its elements where it has both', ['el-gone'], ', el-gone'],
  ] as const)(
    'names the whole model, %s, in the overview and in its section',
    (_, elements, others) => {
      const source = sourceOf(
        modelFrom({
          threats: [
            threatOf({
              number: 1,
              elements: [...elements],
              appliesToModel: true,
            }),
          ],
        }),
      );
      const named = `#"${exportText('en-CA').t('register.whole-model')}${others}"`;
      expect(source.split(named).length - 1).toBe(2);
    },
  );
});

describe('the assumptions that apply to the model', () => {
  it('sit in one section after the overview table and before the first threat, with their badges in model order', () => {
    const source = sourceOf(
      recordsModel(
        [],
        [
          { ...modelScoped, prose: 'alpha', status: 'invalidated' },
          { prose: 'threat only' },
          {
            ...modelScoped,
            prose: 'beta',
            threats: ['threat-1'],
            status: 'unconfirmed',
          },
        ],
      ),
    );
    const section = modelSectionOf(source);
    expect(source.indexOf('#table(')).toBeLessThan(source.indexOf(section));
    expect(section.split('#saer-badge(').length - 1).toBe(2);
    const invalidated = section.indexOf(
      `#saer-badge("${badgeLabel({ kind: 'assumption', value: 'invalidated' }, renderTerms('en-CA'))}"`,
    );
    const unconfirmed = section.indexOf(
      `#saer-badge("${badgeLabel({ kind: 'assumption', value: 'unconfirmed' }, renderTerms('en-CA'))}"`,
    );
    expect(invalidated).toBeGreaterThan(-1);
    expect(invalidated).toBeLessThan(section.indexOf('#"alpha"'));
    expect(section.indexOf('#"alpha"')).toBeLessThan(unconfirmed);
    expect(unconfirmed).toBeLessThan(section.indexOf('#"beta"'));
    expect(section).not.toContain('threat only');
  });

  it('share their section with the assumptions on elements, grouped under each element by name', () => {
    const model = recordsModel([], [{ ...modelScoped, prose: 'alpha' }]);
    const named: Model = {
      ...model,
      elements: [
        {
          kind: 'store',
          id: elementId('el-ledger'),
          name: 'Ledger "main"',
          description: '',
          outOfScope: false,
          reasonOutOfScope: '',
        },
      ],
      assumptions: [
        ...model.assumptions,
        assumptionOf({
          id: 'assumption-ledger',
          threats: [],
          elements: ['el-ledger'],
          prose: 'gamma',
        }),
      ],
    };
    const section = modelSectionOf(sourceOf(named));
    expect(section).toContain(
      `#"${exportText('en-CA').t('terms.model-and-element-assumptions')}"`,
    );
    expect(section.indexOf('#"alpha"')).toBeLessThan(
      section.indexOf('#"Ledger \\"main\\""'),
    );
    expect(section.indexOf('#"Ledger \\"main\\""')).toBeLessThan(
      section.indexOf('#"gamma"'),
    );
  });

  it('write no section where no assumption applies to the model', () => {
    const source = sourceOf(recordsModel([], [{ prose: 'threat only' }]));
    expect(source.split('#heading(level: 2)[').length - 1).toBe(2);
  });

  it('write their prose under the promises threat prose keeps', () => {
    const source = modelSectionOf(
      sourceOf(
        recordsModel(
          [],
          [
            {
              ...modelScoped,
              prose: '# Premise\n\n- one\n- two\n\n<b onclick="x()">bold</b>',
            },
          ],
        ),
      ),
    );
    expect(source).toContain('#heading(level: 3)[#"Premise"]');
    expect(source).toContain('#list([#"one"], [#"two"])');
    expect(source).toContain('#"<b onclick=\\"x()\\">"');
    expect(withoutLiterals(source)).not.toContain('<b');
  });

  it("write a hostile assumption's prose with no # but the package's own", () => {
    const hostile = sourceOf(
      recordsModel(
        [],
        [
          {
            ...modelScoped,
            prose:
              '# Heading #eval("1+1")\n\n- #read("/etc/passwd")\n\n<script>alert(5)</script> a" + read("/etc/passwd") + "b #include "/etc/passwd" \\',
          },
        ],
      ),
    );
    const benign = sourceOf(
      recordsModel(
        [],
        [{ ...modelScoped, prose: '# Heading\n\n- item\n\nplain text' }],
      ),
    );
    expect(modelSectionOf(hostile)).toContain('#read(\\"/etc/passwd\\")');
    expect(callsOutsideLiterals(hostile)).toEqual(callsOutsideLiterals(benign));
  });
});

describe('the prose depth bound', () => {
  it.each([
    {
      named: 'a record under a threat',
      modelOf: (prose: string) => recordsModel([{ prose }]),
      section: (source: string) => source,
    },
    {
      named: 'an assumption that applies to the model',
      modelOf: (prose: string) => recordsModel([], [{ ...modelScoped, prose }]),
      section: modelSectionOf,
    },
  ])(
    'writes the prose of $named past it, counted from the register root, as the bytes the author wrote',
    ({ modelOf, section }) => {
      const admitted = section(sourceOf(modelOf(nested(deepestProse - 4))));
      const refused = section(sourceOf(modelOf(nested(deepestProse - 3))));
      expect(quotesIn(admitted)).toBe(deepestProse - 4);
      expect(quotesIn(refused)).toBe(0);
      expect(refused).toContain('bottom');
    },
  );

  it('is the depth both writers survive, counted from the root', () => {
    expect(deepestProse).toBe(16);
  });

  it('writes the deepest prose it admits as the nesting the author wrote', () => {
    const admitted = deepestProse - 2;
    const source = proseOf(nested(admitted));
    expect(quotesIn(source)).toBe(admitted);
    expect(
      renderRegister(
        modelFrom({
          threats: [threatOf({ number: 1, description: nested(admitted) })],
        }),
        'en-CA',
      ),
    ).toContain('bottom');
  });

  it("writes prose one level past the bound as the author's own bytes", () => {
    const source = proseOf(nested(deepestProse - 1));
    expect(quotesIn(source)).toBe(0);
    expect(source).toContain('bottom');
  });
});

describe.each(translatedLocales)('the Typst document in %s', (locale) => {
  const { t } = exportText(locale);
  const terms = renderTerms(locale);
  const source = renderTypst(twoDiagramsModel, locale).typst;

  it("frames the register in the locale's words", () => {
    const [threat] = twoDiagramsModel.threats;
    expect(source).toContain(
      `#"${t('register.threat', { number: String(threat.number), title: threat.title })}"`,
    );
    expect(source).toContain(
      `#saer-badge("${terms.severity(threat.severity)}"`,
    );
    expect(source).toContain(`#strong[#"${t('register.severity')}"]`);
  });

  it('declares the text language of the locale', () => {
    expect(source).toContain(`#set text(lang: "${locale.slice(0, 2)}"`);
  });

  it("embeds each diagram as the locale's drawing", () => {
    for (const diagram of twoDiagramsModel.diagrams) {
      const svg = renderSvg(diagram, twoDiagramsModel, locale).svg;
      expect(source).toContain(svg.replace(/["\\]/gu, (quote) => `\\${quote}`));
    }
  });

  it("passes the author's text through untouched", () => {
    expect(source).toContain(
      `#set document(title: "${twoDiagramsModel.metadata.title}"`,
    );
    for (const threat of twoDiagramsModel.threats) {
      expect(source).toContain(threat.title);
    }
  });
});

describe('the links of a record', () => {
  const tricky = {
    label: '"quoted" #set [x] \\ $math$',
    url: 'https://example.com/a"b?c=1#d',
  };
  const linked: Model = (() => {
    const model = recordsModel([{ prose: 'mitigated' }], [{ prose: 'held' }]);
    return {
      ...model,
      threats: model.threats.map((threat) => ({ ...threat, links: [tricky] })),
      mitigations: model.mitigations.map((mitigation) => ({
        ...mitigation,
        links: [{ label: 'Runbook', url: 'http://wiki.test:8080/run' }],
      })),
      assumptions: model.assumptions.map((assumption) => ({
        ...assumption,
        links: [{ label: 'Audit', url: 'https://audit.test/2026' }],
      })),
    };
  })();
  const source = sourceOf(linked);

  it('link each label to its address as a literal, with the host beside it', () => {
    expect(source).toContain(
      '#link("https://example.com/a%22b?c=1#d")[#"\\"quoted\\" #set [x] \\\\ $math$"]#" (example.com)"',
    );
    expect(source).toContain(
      '#link("http://wiki.test:8080/run")[#"Runbook"]#" (wiki.test:8080)"',
    );
    expect(source).toContain(
      '#link("https://audit.test/2026")[#"Audit"]#" (audit.test)"',
    );
  });

  it('write the address a link opens in ASCII, so no character of it is asked of a font', () => {
    const [threat] = recordsModel([]).threats;
    const written = sourceOf({
      ...recordsModel([]),
      threats: [
        {
          ...threat,
          links: [{ label: 'Kanji', url: 'https://example.invalid/\u6f22' }],
        },
      ],
    });
    expect(written).toContain('#link("https://example.invalid/%E6%BC%A2")');
    expect(written).not.toContain('\u6f22');
  });

  it('keep an address as it was written where Typst would refuse it in ASCII', () => {
    const url = `https://example.invalid/${'\u6f22'.repeat(1000)}`;
    const [threat] = recordsModel([]).threats;
    expect(
      sourceOf({
        ...recordsModel([]),
        threats: [{ ...threat, links: [{ label: 'Kanji', url }] }],
      }),
    ).toContain(`#link("${url}")`);
  });

  it('write no line of links where a record holds none', () => {
    expect(sourceOf(recordsModel([{ prose: 'mitigated' }]))).not.toContain(
      '#link("',
    );
  });
});

describe('the tags of a threat', () => {
  const tagged: Model = (() => {
    const model = recordsModel([{ prose: 'mitigated' }]);
    return {
      ...model,
      threats: model.threats.map((threat) => ({
        ...threat,
        tags: ['"quoted" #set [x] \\ $math$'],
      })),
    };
  })();

  it('print as a literal on their own line, and keep the threats a tag filter keeps', () => {
    expect(sourceOf(tagged)).toContain('#"\\"quoted\\" #set [x] \\\\ $math$"');
    expect(
      renderTypst(tagged, 'en-CA', undefined, { tag: 'other' }).typst,
    ).toContain('This model records no threats.');
  });
});
