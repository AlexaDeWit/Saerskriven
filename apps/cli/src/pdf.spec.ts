import { deepestProse, renderTypst } from '@saerskriven/render';
import { Result } from 'effect';
import { testDataPath } from '@saerskriven/model/fixtures';
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  builtAssets,
  fixtureFile,
  proseThreatYaml,
  scratchDirectory,
} from './cli.fixtures.js';
import { readModel } from './input.js';
import { compilePdf } from './pdf.js';
import { compileTimeout, outlineTitles, pageCount } from './pdf.fixtures.js';

const hostileFile = testDataPath('adversarial/typst-injection.yaml');

const directory = scratchDirectory('pdf');

const deepProseFile = fixtureFile(
  directory,
  'deep-prose.yaml',
  proseThreatYaml(`${'> '.repeat(deepestProse - 2)}bottom`),
);

const hostileSource = renderTypst(
  Result.getOrThrow(readModel(hostileFile)).model,
  'en-CA',
).typst;

const document = (body: string): string =>
  [
    '#set document(date: none)',
    '#set page(paper: "a4")',
    '#set text(font: "Liberation Sans")',
    body,
  ].join('\n');

const compiled = async (source: string) =>
  Result.map(await compilePdf(source, builtAssets), ({ pdf }) => pdf);

const refusal = (outcome: Result.Result<unknown, string>): string =>
  Result.match(outcome, {
    onFailure: (reason) => reason,
    onSuccess: () => 'the compile succeeded',
  });

describe('Typst source compiled to a PDF', () => {
  it(
    'gives the same bytes twice for one source, carrying no date',
    async () => {
      const source = document('#"twice"');
      const first = Result.getOrThrow(await compiled(source));
      const second = Result.getOrThrow(await compiled(source));
      expect(Buffer.from(first).toString('latin1')).not.toContain(
        'CreationDate',
      );
      expect(Buffer.from(second)).toEqual(Buffer.from(first));
    },
    compileTimeout,
  );

  it(
    'joins what the compiler refused into the one line a command prints',
    async () => {
      expect(refusal(await compiled('#no-such-function()'))).toBe(
        'cannot compile the PDF: unknown variable: no-such-function; if you meant to use subtraction, try adding spaces around the minus signs: `no - such - function`',
      );
    },
    compileTimeout,
  );

  it(
    'compiles the deepest prose the register admits',
    async () => {
      const source = renderTypst(
        Result.getOrThrow(readModel(deepProseFile)).model,
        'en-CA',
      ).typst;
      expect(source.split('#quote(block: true)[').length - 1).toBe(
        deepestProse - 2,
      );
      expect(pageCount(Result.getOrThrow(await compiled(source)))).toBe(1);
    },
    compileTimeout,
  );
});

describe('characters no bundled face holds', () => {
  it(
    'are named beside the PDF, each once',
    async () => {
      const { undrawn } = Result.getOrThrow(
        await compilePdf(document('#"Å → \u6f22 \u2713 \u6f22"'), builtAssets),
      );
      expect(undrawn).toEqual(['\u6f22', '\u2713']);
    },
    compileTimeout,
  );
});

describe('an install with the module and no font face', () => {
  const bareDirectory = scratchDirectory('no-font');
  copyFileSync(
    join(builtAssets, 'typst_ts_web_compiler_bg.wasm'),
    join(bareDirectory, 'typst_ts_web_compiler_bg.wasm'),
  );

  it('refuses naming the directory instead of writing a document', async () => {
    const outcome = await compilePdf(document('#"a document"'), bareDirectory);
    expect(refusal(outcome)).toBe(
      `cannot compile the PDF: ${bareDirectory} holds no .ttf font face`,
    );
  });

  it(
    'compiles as before once one face is restored',
    async () => {
      copyFileSync(
        join(builtAssets, 'LiberationSans-Regular.ttf'),
        join(bareDirectory, 'LiberationSans-Regular.ttf'),
      );
      const { pdf } = Result.getOrThrow(
        await compilePdf(document('#"a document"'), bareDirectory),
      );
      expect(Buffer.from(pdf.subarray(0, 5)).toString('latin1')).toBe('%PDF-');
    },
    compileTimeout,
  );
});

describe('the hostile fixture', () => {
  it("writes no # outside a string literal but the package's own calls", () => {
    const outsideLiterals = hostileSource.replace(
      /"(?:[^"\\]|\\[\s\S])*"/gu,
      '""',
    );
    const calls = new Set(
      [...outsideLiterals.matchAll(/#(""|[a-z-]+|.)/gu)].map(
        (found) => found[1],
      ),
    );
    expect(calls).toEqual(
      new Set([
        '""',
        'emph',
        'grid',
        'heading',
        'image',
        'let',
        'link',
        'list',
        'page',
        'raw',
        'saer-badge',
        'saer-facts',
        'saer-lead',
        'set',
        'show',
        'strong',
        'table',
      ]),
    );
  });

  it(
    'carries every injection attempt into the PDF as text, on the pages its two threats need',
    async () => {
      const pdf = Result.getOrThrow(await compiled(hostileSource));
      expect(pageCount(pdf)).toBe(2);
      expect(outlineTitles(pdf)).toEqual([
        'Diagram #read("/etc/passwd") <script>alert(1)</script>',
        'Injection model #eval("1+1") threat register',
        'Threat 1: Title #eval("1+1") <script>alert(1)</script>',
        'Threat 2: Raw HTML in prose',
        '<img src=x onerror="alert(6)">',
        '<img src=x onerror="alert(3)">',
        'Injection model #eval("1+1")',
      ]);
    },
    compileTimeout,
  );
});
