import { smallYaml, unplacedFlowYaml } from '@saerskriven/mcp/fixtures';
import { renderUndrawnWarning } from '@saerskriven/render';
import {
  committedText,
  repositoryRoot,
  sha256Of,
  testDataPath,
} from '@saerskriven/model/fixtures';
import { copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  builtAssets,
  danglingReferenceYaml,
  fixtureFile,
  renderGolden,
  scratchDirectory,
} from './cli.fixtures.js';
import { compileTimeout, outlineTitles, pageCount } from './pdf.fixtures.js';
import { runCli } from './cli.js';
import { render, type RenderOptions } from './render.js';

const directory = scratchDirectory('render');

const twoDiagrams = testDataPath('saerskriven/two-diagrams.yaml');

const golden = (name: string): string => renderGolden(name).toString('utf8');

const pdfDigest = golden('two-diagrams.snapshot.pdf.sha256').trim();

const storefront = { diagram: 'storefront' };

const options = (given: Partial<RenderOptions>): RenderOptions => ({
  format: 'svg',
  out: '-',
  ...given,
});

const bytesOf = (out: string | Uint8Array): Uint8Array =>
  typeof out === 'string' ? Buffer.from(out, 'utf8') : out;

const written = async (
  name: string,
  file: string,
  given: Partial<RenderOptions>,
) => {
  const out = join(directory, name);
  return {
    outcome: await render(file, options({ ...given, out }), builtAssets),
    bytes: () => readFileSync(out),
    text: () => readFileSync(out, 'utf8'),
  };
};

const threatSections = (text: unknown): number =>
  typeof text === 'string' ? text.split('\n<a name="threat-').length : 0;

describe('render', () => {
  it('accepts the CLI opt-out and leaves threat labels enabled by default', async () => {
    const args = [
      'render',
      twoDiagrams,
      '--diagram',
      'storefront',
      '--format',
      'svg',
      '--out',
      '-',
    ];
    const shown = await runCli(args);
    const hidden = await runCli([...args, '--no-threat-labels']);
    expect(shown.code).toBe(0);
    expect(hidden.code).toBe(0);
    expect(shown.out).toContain('<text class="saer-diagram-badge-mark"');
    expect(hidden.out).not.toContain('<text class="saer-diagram-badge-mark"');
  });
  it('includes Mermaid diagrams in Markdown files and stdout only when requested', async () => {
    const expected = golden('two-diagrams.mermaid.snapshot.md');
    const run = await written('with-diagrams.md', twoDiagrams, {
      format: 'md',
      includeDiagrams: true,
    });
    expect(run.outcome).toEqual({ code: 0, out: '', err: '' });
    expect(run.text()).toBe(expected);
    await expect(
      runCli([
        'render',
        twoDiagrams,
        '--format',
        'md',
        '--include-diagrams',
        '--out',
        '-',
      ]),
    ).resolves.toEqual({ code: 0, out: expected, err: '' });
  });

  it('reports the Markdown-only flag on SVG and still refuses diagram selection for Markdown', async () => {
    const svg = await render(
      twoDiagrams,
      options({ ...storefront, includeDiagrams: true }),
    );
    expect(svg.code).toBe(0);
    expect(svg.err).toContain('--include-diagrams');
    const md = await render(
      twoDiagrams,
      options({ format: 'md', ...storefront, includeDiagrams: true }),
    );
    expect(md.code).toBe(2);
    expect(md.out).toBe('');
  });

  it('writes the register of the two-diagram model as the golden file', async () => {
    const run = await written('two-diagrams.register.md', twoDiagrams, {
      format: 'md',
    });
    expect(run.outcome).toEqual({ code: 0, out: '', err: '' });
    expect(run.text()).toEqual(golden('two-diagrams.register.snapshot.md'));
  });

  it('draws a diagram of the two-diagram model as the golden file', async () => {
    const run = await written('storefront.svg', twoDiagrams, {
      format: 'svg',
      ...storefront,
    });
    expect(run.outcome).toEqual({ code: 0, out: '', err: '' });
    expect(run.text()).toEqual(golden('two-diagrams-storefront.snapshot.svg'));
  });

  it('writes the register to standard output for an out of -', async () => {
    await expect(
      render(twoDiagrams, options({ format: 'md', out: '-' })),
    ).resolves.toEqual({
      code: 0,
      out: golden('two-diagrams.register.snapshot.md'),
      err: '',
    });
  });

  it('rasterizes the diagram a model of several names by id', async () => {
    const run = await written('fulfilment.png', twoDiagrams, {
      format: 'png',
      diagram: 'fulfilment',
    });
    expect(run.outcome).toEqual({ code: 0, out: '', err: '' });
    expect(run.bytes()).toEqual(
      renderGolden('two-diagrams-fulfilment.snapshot.png'),
    );
  });

  it('writes a PNG to standard output as bytes, not as text', async () => {
    const outcome = await render(
      twoDiagrams,
      options({ format: 'png', out: '-', ...storefront }),
      builtAssets,
    );
    expect(outcome.code).toBe(0);
    expect(outcome.out).toBeInstanceOf(Uint8Array);
    expect(Buffer.from(bytesOf(outcome.out))).toEqual(
      renderGolden('two-diagrams-storefront.snapshot.png'),
    );
  });

  it('refuses an install with the module and no font face', async () => {
    const bare = scratchDirectory('bare');
    copyFileSync(
      join(builtAssets, 'saerskriven_resvg.wasm'),
      join(bare, 'saerskriven_resvg.wasm'),
    );
    const outcome = await render(
      twoDiagrams,
      options({ format: 'png', out: '-', ...storefront }),
      bare,
    );
    expect(outcome.code).toBe(2);
    expect(outcome.out).toBe('');
    expect(outcome.err).toBe(
      `error: cannot draw the PNG: ${bare} holds no .ttf font face\n`,
    );
  });

  it('refuses an install whose faces the drawing is not lettered in', async () => {
    const bare = scratchDirectory('mono');
    copyFileSync(
      join(builtAssets, 'saerskriven_resvg.wasm'),
      join(bare, 'saerskriven_resvg.wasm'),
    );
    copyFileSync(
      join(builtAssets, 'LiberationMono-Regular.ttf'),
      join(bare, 'LiberationMono-Regular.ttf'),
    );
    const outcome = await render(
      twoDiagrams,
      options({ format: 'png', out: '-', ...storefront }),
      bare,
    );
    expect(outcome.code).toBe(2);
    expect(outcome.err).toBe(
      `error: cannot draw the PNG: ${bare} holds no LiberationSans-Regular.ttf, which text is set in\n`,
    );
  });

  it('reports an install missing the module it rasterizes with', async () => {
    const outcome = await render(
      twoDiagrams,
      options({ format: 'png', out: '-', ...storefront }),
      join(repositoryRoot, 'apps/cli/dist/absent'),
    );
    expect(outcome.code).toBe(2);
    expect(outcome.out).toBe('');
    expect(outcome.err).toContain('error: cannot draw the PNG');
  });

  it.each([
    {
      named:
        'a diagram of the two-diagram model to standard output for an out of -',
      file: () => twoDiagrams,
      diagram: 'storefront',
      golden: 'two-diagrams-storefront.snapshot.svg',
    },
    {
      named: 'the diagram a model of several names by title',
      file: () => twoDiagrams,
      diagram: 'Shipping an order',
      golden: 'two-diagrams-fulfilment.snapshot.svg',
    },
    {
      named: 'the diagram whose id a name is before one titled with it',
      file: () =>
        fixtureFile(
          directory,
          'colliding.yaml',
          committedText('saerskriven/two-diagrams.yaml').replace(
            'title: Taking an order',
            'title: fulfilment',
          ),
        ),
      diagram: 'fulfilment',
      golden: 'two-diagrams-fulfilment.snapshot.svg',
    },
  ])('draws $named', async ({ file, diagram, golden: goldenName }) => {
    await expect(
      render(file(), options({ format: 'svg', out: '-', diagram })),
    ).resolves.toEqual({ code: 0, out: golden(goldenName), err: '' });
  });

  it('lists the diagrams where a model of several names none', async () => {
    await expect(render(twoDiagrams, options({}))).resolves.toEqual({
      code: 2,
      out: '',
      err:
        'error: --diagram chooses which diagram to draw, and the model holds several:\n' +
        '  storefront: Taking an order\n' +
        '  fulfilment: Shipping an order\n',
    });
  });

  it('lists the diagrams where the name given is none of them', async () => {
    await expect(
      render(twoDiagrams, options({ diagram: 'nope' })),
    ).resolves.toEqual({
      code: 2,
      out: '',
      err:
        'error: the model holds no diagram named "nope".\n' +
        '  storefront: Taking an order\n' +
        '  fulfilment: Shipping an order\n',
    });
  });

  it('refuses to draw a model that holds no diagram', async () => {
    const file = fixtureFile(directory, 'no-diagram.yaml', smallYaml);
    await expect(render(file, options({}))).resolves.toEqual({
      code: 2,
      out: '',
      err: 'error: the model holds no diagram, so there is nothing to draw.\n',
    });
  });

  it('reports a flow endpoint the layout left out of the drawing', async () => {
    const file = fixtureFile(directory, 'unplaced.yaml', unplacedFlowYaml);
    await expect(render(file, options({ out: '-' }))).resolves.toMatchObject({
      code: 0,
      err:
        'warning: a flow endpoint names an element the canvas draws as no box, so its flow is not in the drawing.\n' +
        '  flow "flow-2" target names "flow-1"\n',
    });
  });

  it.each(['pdf', 'png'] as const)(
    'warns of characters the bundled fonts cannot draw, and still writes the %s',
    async (format) => {
      const file = fixtureFile(
        directory,
        `undrawn-${format}.yaml`,
        readFileSync(twoDiagrams, 'utf8').replace(
          'name: Shopper',
          'name: \u6f22\u2713',
        ),
      );
      const { outcome, bytes } = await written(`undrawn.${format}`, file, {
        format,
        ...(format === 'png' ? storefront : {}),
      });
      expect(outcome).toMatchObject({
        code: 0,
        err: renderUndrawnWarning(['\u6f22', '\u2713'], 'en-CA'),
      });
      expect(bytes().length).toBeGreaterThan(0);
    },
    compileTimeout,
  );

  it('keeps the unplaced-flow warning in English however --lang is set', async () => {
    const file = fixtureFile(directory, 'unplaced-fr.yaml', unplacedFlowYaml);
    await expect(
      render(file, options({ out: '-', lang: 'fr' })),
    ).resolves.toMatchObject({
      code: 0,
      err:
        'warning: a flow endpoint names an element the canvas draws as no box, so its flow is not in the drawing.\n' +
        '  flow "flow-2" target names "flow-1"\n',
    });
  });

  it('refuses a diagram chosen for a register, which holds them all', async () => {
    await expect(
      render(twoDiagrams, options({ format: 'md', ...storefront })),
    ).resolves.toEqual({
      code: 2,
      out: '',
      err: 'error: --diagram chooses one diagram, and --format md writes the whole register.\n',
    });
  });

  it('keeps the threats a tag names in the register, and says so under its title', async () => {
    const featureComplete = testDataPath(
      'saerskriven/feature-complete-v3.yaml',
    );
    const run = await render(
      featureComplete,
      options({ format: 'md', tag: 'release-2' }),
    );
    expect(run.code).toBe(0);
    const out = typeof run.out === 'string' ? run.out : '';
    expect(out).toContain(
      'This register lists only the threats tagged "release-2" and those attached to an element tagged "release-2".',
    );
    expect(out).toContain('- **Tags**: release-2');
    const whole = await render(featureComplete, options({ format: 'md' }));
    expect(threatSections(out)).toBeLessThan(threatSections(whole.out));
  });

  it('warns where nothing carries the tag, naming the tags there are, and still writes the register', async () => {
    const file = testDataPath('saerskriven/feature-complete-v3.yaml');
    const run = await render(file, options({ format: 'md', tag: 'Release-2' }));
    expect(run.code).toBe(0);
    expect(run.err).toMatch(/^warning: .*"Release-2"/u);
    expect(run.err).toMatch(/tags: .*release-2/u);
    expect(String(run.out)).not.toContain('<a name="threat-');
    expect(String(run.out)).not.toContain('records no threats');
    const held = await render(
      file,
      options({ format: 'md', tag: 'release-2' }),
    );
    expect(held.err).not.toContain('tagged');
  });

  it.each([
    { given: { styled: true }, option: '--styled' },
    { given: { includeDiagrams: true }, option: '--include-diagrams' },
    { given: { stylesheet: false }, option: '--no-stylesheet' },
    { given: { title: false }, option: '--no-title' },
    { given: { headingLevel: 2 }, option: '--heading-level' },
    {
      given: { threatLabels: false, format: 'md' },
      option: '--no-threat-labels',
    },
  ] as const)(
    'names $option where the format takes nothing from it, and blames no theme',
    async ({ given, option }) => {
      const run = await render(
        twoDiagrams,
        options('format' in given ? given : { ...storefront, ...given }),
      );
      expect(run.code).toBe(0);
      expect(run.err).toContain(`warning: ${option} `);
      expect(run.err).not.toContain('theme');
    },
  );

  it('refuses a tag for a drawing, which draws one diagram whole', async () => {
    await expect(
      render(twoDiagrams, options({ ...storefront, tag: 'v2' })),
    ).resolves.toEqual({
      code: 2,
      out: '',
      err: 'error: --tag narrows the register, and --format svg draws one diagram.\n',
    });
  });

  it('refuses a diagram chosen for a PDF, which draws them all', async () => {
    await expect(
      render(twoDiagrams, options({ format: 'pdf', ...storefront })),
    ).resolves.toEqual({
      code: 2,
      out: '',
      err: 'error: --diagram chooses one diagram, and --format pdf writes every diagram and the register.\n',
    });
  });

  it(
    'compiles the two-diagram model to a PDF of diagrams and register',
    async () => {
      const run = await written('two-diagrams.pdf', twoDiagrams, {
        format: 'pdf',
      });
      expect(run.outcome).toEqual({ code: 0, out: '', err: '' });
      const pdf = run.bytes();
      expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
      expect(pageCount(pdf)).toBe(6);
      expect(sha256Of(pdf)).toBe(pdfDigest);
    },
    compileTimeout,
  );

  it(
    'writes a PDF to standard output for an out of -',
    async () => {
      const outcome = await render(
        twoDiagrams,
        options({ format: 'pdf', out: '-' }),
        builtAssets,
      );
      expect(outcome.code).toBe(0);
      expect(outcome.out).toBeInstanceOf(Uint8Array);
      expect(pageCount(bytesOf(outcome.out))).toBe(6);
    },
    compileTimeout,
  );

  it('reports an install missing the files it typesets with, and exits 2', async () => {
    const outcome = await render(
      twoDiagrams,
      options({ format: 'pdf', out: '-' }),
      join(repositoryRoot, 'apps/cli/dist/absent'),
    );
    expect(outcome.code).toBe(2);
    expect(outcome.out).toBe('');
    expect(outcome.err).toContain('error: cannot compile the PDF');
    expect(outcome.err).toContain('typst_ts_web_compiler_bg.wasm');
  });

  it('refuses an install with the module and no font face, and writes nothing', async () => {
    const bareAssets = scratchDirectory('render-no-font');
    copyFileSync(
      join(builtAssets, 'typst_ts_web_compiler_bg.wasm'),
      join(bareAssets, 'typst_ts_web_compiler_bg.wasm'),
    );
    const outcome = await render(
      twoDiagrams,
      options({ format: 'pdf', out: '-' }),
      bareAssets,
    );
    expect(outcome).toEqual({
      code: 2,
      out: '',
      err: `error: cannot compile the PDF: ${bareAssets} holds no .ttf font face\n`,
    });
  });

  it('reports an out it cannot write as the invocation being wrong', async () => {
    const out = join(directory, 'absent', 'storefront.svg');
    await expect(
      render(twoDiagrams, options({ out, ...storefront })),
    ).resolves.toEqual({
      code: 2,
      out: '',
      err: `error: cannot write ${out}: it, or the folder it goes in, does not exist\n`,
    });
  });

  it('reports a file it read and refused before drawing anything', async () => {
    const file = fixtureFile(directory, 'dangling.yaml', danglingReferenceYaml);
    await expect(render(file, options({}))).resolves.toMatchObject({
      code: 1,
      out: '',
    });
  });

  describe('--lang', () => {
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it('writes the register in French for a French tag', async () => {
      const outcome = await render(
        twoDiagrams,
        options({ format: 'md', lang: 'fr-FR' }),
      );
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain('# Registre des menaces : Two diagrams');
    });

    it('writes the register in Swedish for a Swedish tag', async () => {
      const outcome = await render(
        twoDiagrams,
        options({ format: 'md', lang: 'sv-SE' }),
      );
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain('# Hotregister för Two diagrams');
    });

    it('writes the register in English by default, with no --lang', async () => {
      const outcome = await render(twoDiagrams, options({ format: 'md' }));
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain('# Two diagrams threat register');
    });

    it('ignores a French environment and stays in English with no --lang', async () => {
      vi.stubEnv('LANG', 'fr_FR.UTF-8');
      vi.stubEnv('LC_ALL', 'fr_FR.UTF-8');
      vi.stubEnv('LANGUAGE', 'fr');
      const outcome = await render(twoDiagrams, options({ format: 'md' }));
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain('# Two diagrams threat register');
    });

    it('draws the diagram with the badge marks of the given language', async () => {
      const run = await written('storefront.fr.svg', twoDiagrams, {
        format: 'svg',
        lang: 'fr',
        ...storefront,
      });
      expect(run.outcome).toEqual({ code: 0, out: '', err: '' });
      expect(run.text()).toMatch(
        /<text class="saer-diagram-badge-mark"[^>]*>É<\/text>/u,
      );
    });

    it('rasterizes the diagram with the given language, not the golden default', async () => {
      const run = await written('storefront.fr.png', twoDiagrams, {
        format: 'png',
        lang: 'fr',
        ...storefront,
      });
      expect(run.outcome).toEqual({ code: 0, out: '', err: '' });
      expect(run.bytes()).not.toEqual(
        renderGolden('two-diagrams-storefront.snapshot.png'),
      );
    });

    it(
      'compiles the PDF with the register title in the given language',
      async () => {
        const run = await written('two-diagrams.fr.pdf', twoDiagrams, {
          format: 'pdf',
          lang: 'fr',
        });
        expect(run.outcome).toEqual({ code: 0, out: '', err: '' });
        expect(outlineTitles(run.bytes())).toContain(
          'Registre des menaces : Two diagrams',
        );
      },
      compileTimeout,
    );

    it('refuses a tag naming no supported locale', async () => {
      await expect(
        render(twoDiagrams, options({ format: 'md', lang: 'de' })),
      ).resolves.toEqual({
        code: 2,
        out: '',
        err:
          'error: --lang names no supported locale: "de"\n' +
          '  supported locales: en-CA, fr-CA, sv\n',
      });
    });
  });
});
