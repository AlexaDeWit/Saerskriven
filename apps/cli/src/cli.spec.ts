import { maxDirectories } from '@saerskriven/mcp';
import { testDataPath } from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import { runCli, writeOutcome, type CliStreams } from './cli.js';
import { compare } from './compare.js';
import { convert } from './convert.js';
import { render, renderOptionsSchema } from './render.js';
import { validate } from './validate.js';
import { cliVersion } from './version.js';

const model = testDataPath('saerskriven/two-diagrams.yaml');

const collecting = (failing?: 'out' | 'err') => {
  const written = { out: '', err: '' };
  const to = (stream: 'out' | 'err') => (output: string | Uint8Array) => {
    written[stream] += String(output);
    return stream === failing
      ? Result.fail('No space left on device')
      : Result.succeed(undefined);
  };
  const streams: CliStreams = { out: to('out'), err: to('err') };
  return { written, streams };
};

const marked = async (command: string) =>
  (await runCli([command, '--help'])).out
    .toString()
    .split('\n')
    .flatMap((line) => /^ +(--[a-z-]+).* required: /u.exec(line)?.[1] ?? []);

describe('the arguments as the outcome they ask for', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('answers --version with the stamped version', async () => {
    await expect(runCli(['--version'])).resolves.toEqual({
      code: 0,
      out: `${cliVersion}\n`,
      err: '',
    });
  });

  it('answers --help on standard output, having been asked', async () => {
    const outcome = await runCli(['--help']);
    expect(outcome.code).toEqual(0);
    expect(outcome.out).toContain('Usage: saer [options] [command]');
    expect(outcome.err).toEqual('');
  });

  it('answers no arguments with the usage text on standard error', async () => {
    const outcome = await runCli([]);
    expect(outcome.code).toEqual(2);
    expect(outcome.out).toEqual('');
    expect(outcome.err).toContain('Usage: saer [options] [command]');
  });

  it('refuses a flag it does not know', async () => {
    await expect(runCli(['validate', model, '--nope'])).resolves.toEqual({
      code: 2,
      out: '',
      err: "error: unknown option '--nope'\n",
    });
  });

  it.each(['--http', '--port', '--token-file'])(
    'refuses %s on mcp as a flag it does not know',
    async (flag) => {
      const outcome = await runCli(['mcp', flag]);
      expect({ code: outcome.code, out: outcome.out }).toEqual({
        code: 2,
        out: '',
      });
      expect(outcome.err.split('\n')[0]).toEqual(
        `error: unknown option '${flag}'`,
      );
    },
  );

  it('refuses a command it does not know', async () => {
    await expect(runCli(['nope'])).resolves.toEqual({
      code: 2,
      out: '',
      err: "error: unknown command 'nope'\n",
    });
  });

  it('refuses a command missing the file it takes', async () => {
    await expect(runCli(['validate'])).resolves.toEqual({
      code: 2,
      out: '',
      err: "error: missing required argument 'file'\n",
    });
  });

  it('hands validate the file it was given', async () => {
    await expect(runCli(['validate', model])).resolves.toEqual(validate(model));
  });

  it('hands validate the report it was asked for, and refuses one it does not know', async () => {
    const dragon = testDataPath('threat-dragon/feature-complete.json');
    await expect(
      runCli(['validate', dragon, '--report', 'full']),
    ).resolves.toEqual(validate(dragon, { report: 'full' }));
    const refused = await runCli(['validate', dragon, '--report', 'all']);
    expect(refused).toMatchObject({ code: 2, out: '' });
    expect(refused.err).toContain('must be kinds or full');
  });

  it('hands compare the two files it was given', async () => {
    await expect(runCli(['compare', model, model])).resolves.toEqual(
      compare(model, model),
    );
  });

  it('hands render the options it was given', async () => {
    await expect(
      runCli(['render', model, '--format', 'md', '--out', '-']),
    ).resolves.toEqual(await render(model, { format: 'md', out: '-' }));
  });

  it('hands render the --lang it was given', async () => {
    await expect(
      runCli(['render', model, '--format', 'md', '--out', '-', '--lang', 'fr']),
    ).resolves.toEqual(
      await render(model, { format: 'md', out: '-', lang: 'fr' }),
    );
  });

  it('documents --lang and the supported locales in render --help', async () => {
    const outcome = await runCli(['render', '--help']);
    expect(outcome.code).toEqual(0);
    expect(outcome.out).toContain('--lang <tag>');
    expect(outcome.out).toContain('en-CA, fr-CA, sv');
  });

  it('refuses a --lang naming no supported locale', async () => {
    await expect(
      runCli(['render', model, '--format', 'md', '--out', '-', '--lang', 'de']),
    ).resolves.toEqual({
      code: 2,
      out: '',
      err:
        'error: --lang names no supported locale: "de"\n' +
        '  supported locales: en-CA, fr-CA, sv\n',
    });
  });

  it('says which options a render needs where it was given none', async () => {
    await expect(runCli(['render', model])).resolves.toEqual({
      code: 2,
      out: '',
      err:
        'error: --format must be svg, png, md or pdf\n' +
        'error: --out must be a path, or - for standard output\n',
    });
  });

  it('says which formats there are where the one given is none of them', async () => {
    await expect(
      runCli(['render', model, '--format', 'ps', '--out', '-']),
    ).resolves.toEqual({
      code: 2,
      out: '',
      err: 'error: --format must be svg, png, md or pdf\n',
    });
  });

  it.each(['9', '0', '1.5', 'two'])(
    'names --heading-level as it is typed, and what it takes, for %s',
    async (level) => {
      const given = ['render', model, '--format', 'md', '--out', '-'];
      await expect(
        runCli([...given, '--heading-level', level]),
      ).resolves.toEqual({
        code: 2,
        out: '',
        err: 'error: --heading-level must be a whole number from 1 to 6\n',
      });
    },
  );

  it('marks the options a command does not run without in its help', async () => {
    await expect(marked('render')).resolves.toEqual(['--format', '--out']);
    await expect(marked('convert')).resolves.toEqual(['--to', '--out']);
  });

  it('hands convert the options it was given', async () => {
    await expect(
      runCli(['convert', model, '--to', 'threat-dragon', '--out', '-']),
    ).resolves.toEqual(convert(model, { to: 'threat-dragon', out: '-' }));
  });

  it('hands convert the report it was asked for, and refuses any other', async () => {
    const asked = ['convert', model, '--to', 'threat-dragon', '--out', '-'];
    await expect(runCli([...asked, '--report', 'full'])).resolves.toEqual(
      convert(model, { to: 'threat-dragon', out: '-', report: 'full' }),
    );
    await expect(runCli([...asked, '--report', 'some'])).resolves.toMatchObject(
      { code: 2, out: '' },
    );
  });

  it('hands convert --drop-undeclared as the opt-in to drop keys', async () => {
    await expect(
      runCli([
        'convert',
        model,
        '--to',
        'threat-dragon',
        '--out',
        '-',
        '--drop-undeclared',
      ]),
    ).resolves.toEqual(
      convert(model, { to: 'threat-dragon', out: '-', dropUndeclared: true }),
    );
  });

  it('documents --drop-undeclared in convert --help', async () => {
    const outcome = await runCli(['convert', '--help']);
    expect(outcome.code).toEqual(0);
    expect(outcome.out).toContain('--drop-undeclared');
  });

  it('refuses share, which writes no link since share links retired', async () => {
    await expect(runCli(['share', 'model.yaml'])).resolves.toEqual({
      code: 2,
      out: '',
      err: "error: unknown command 'share'\n",
    });
  });

  it.each(['otm', 'tmbom'])(
    'refuses %s as a format to convert to, since no codec writes it',
    async (format) => {
      await expect(
        runCli(['convert', model, '--to', format, '--out', '-']),
      ).resolves.toEqual({
        code: 2,
        out: '',
        err: 'error: --to must be threat-dragon or saerskriven-yaml\n',
      });
    },
  );

  it('hands mcp install the options it was given, --file included', async () => {
    const outcome = await runCli([
      'mcp',
      'install',
      '--host',
      'claude-code',
      '--file',
      'threat-model.yaml',
      '--print',
    ]);
    expect(outcome.code).toEqual(0);
    expect(outcome.out).toContain('host: claude-code\n');
    expect(outcome.out).toContain('status: shown\n');
    expect(outcome.out).toContain('"threat-model.yaml"');
  });

  it('writes every --root of an install into the entry, in order', async () => {
    const outcome = await runCli([
      'mcp',
      'install',
      '--host',
      'codex',
      '--project',
      '--root',
      '.',
      '--root',
      '../infra',
      '--print',
    ]);
    expect(outcome.code).toEqual(0);
    expect(outcome.out).toContain(
      '[ "mcp", "--root", ".", "--root", "../infra" ]',
    );
  });

  it('keeps an option of the server given before install', async () => {
    const outcome = await runCli([
      'mcp',
      '--file',
      'threat-model.yaml',
      '--root',
      '.',
      'install',
      '--host',
      'codex',
      '--project',
      '--root',
      '../infra',
      '--print',
    ]);
    expect(outcome.out).toContain('"--root", ".", "--root", "../infra"');
    expect(outcome.out).toContain('"threat-model.yaml"');
  });

  it.each([
    ['a directory with no name', ['--root', '']],
    ['a blank directory', ['--root', ' ']],
    [
      'more directories than a server reads',
      Array.from({ length: maxDirectories + 2 }, () => ['--root', '.']).flat(),
    ],
  ])('refuses an install naming %s', async (_what, roots) => {
    const outcome = await runCli([
      'mcp',
      'install',
      '--host',
      'codex',
      '--project',
      '--print',
      ...roots,
    ]);
    expect(outcome.code).toEqual(2);
    expect(outcome.err).toMatch(/^error: --root /u);
  });

  it("refuses an install naming both of a host's files", async () => {
    await expect(
      runCli(['mcp', 'install', '--host', 'cursor', '--project', '--user']),
    ).resolves.toEqual({
      code: 2,
      out: '',
      err: 'error: --project names the file a project commits and --user the one that covers every project, so pass one of them\n',
    });
  });

  it('reports a command that threw rather than letting it escape', async () => {
    vi.spyOn(process, 'cwd').mockImplementation(() => {
      throw new Error('the working directory is gone');
    });
    await expect(
      runCli(['mcp', 'install', '--host', 'claude-code', '--print']),
    ).resolves.toEqual({
      code: 2,
      out: '',
      err: 'error: the working directory is gone\n',
    });
  });

  it('says why a command threw where the parser wrote nothing', async () => {
    vi.spyOn(renderOptionsSchema, 'safeParse').mockImplementation(() => {
      throw new Error('the option schema gave out');
    });
    await expect(
      runCli(['render', model, '--format', 'md', '--out', '-']),
    ).resolves.toEqual({
      code: 2,
      out: '',
      err: 'error: the option schema gave out\n',
    });
  });
});

describe('an outcome onto the streams', () => {
  it('writes each text as it is and gives back the code', () => {
    const streams = collecting();
    const code = writeOutcome(
      { code: 1, out: 'stdout', err: 'stderr' },
      streams.streams,
    );
    expect(code).toEqual(1);
    expect(streams.written).toEqual({ out: 'stdout', err: 'stderr' });
  });

  it('reports a standard output that would not take the text, and exits 2', () => {
    const streams = collecting('out');
    const code = writeOutcome(
      { code: 0, out: 'the document', err: '' },
      streams.streams,
    );
    expect(code).toEqual(2);
    expect(streams.written.err).toEqual(
      'error: cannot write to standard output: No space left on device\n',
    );
  });

  it('exits 2 without a word where standard error is the stream that failed', () => {
    const streams = collecting('err');
    const code = writeOutcome(
      { code: 0, out: '', err: 'a warning' },
      streams.streams,
    );
    expect(code).toEqual(2);
  });
});

describe('a command that rejects rather than answering', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.doUnmock('./render.js');
    vi.resetModules();
  });

  it('reports the rejection rather than letting it reach the process', async () => {
    vi.doMock('./render.js', async () => ({
      ...(await vi.importActual<typeof import('./render.js')>('./render.js')),
      render: () => Promise.reject(new Error('the projection gave out')),
    }));
    const rejecting = await import('./cli.js');
    await expect(
      rejecting.runCli(['render', model, '--format', 'md', '--out', '-']),
    ).resolves.toEqual({
      code: 2,
      out: '',
      err: 'error: the projection gave out\n',
    });
  });
});
