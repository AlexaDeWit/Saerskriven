import { escapedForTerminal, formatNameSchema } from '@saerskriven/formats';
import { defaultLocale, locales } from '@saerskriven/i18n';
import { reasonOf } from '@saerskriven/mcp';
import { Command } from 'commander';
import { Result } from 'effect';
import type { z } from 'zod';
import { compare } from './compare.js';
import {
  convert,
  convertOptionsSchema,
  type ConvertOptions,
} from './convert.js';
import {
  installMcp,
  installOptionsSchema,
  type InstallOptions,
} from './mcp-install.js';
import { mcpOptionsSchema, serveMcp, type McpOptions } from './mcp.js';
import {
  lines,
  succeeded,
  usageError,
  type CommandOutcome,
  type CommandOutput,
  type ExitCode,
} from './outcome.js';
import { render, renderOptionsSchema, type RenderOptions } from './render.js';
import {
  validate,
  validateOptionsSchema,
  type ValidateOptions,
} from './validate.js';
import { cliVersion } from './version.js';

type Request =
  | {
      readonly kind: 'validate';
      readonly file: string;
      readonly options: ValidateOptions;
    }
  | {
      readonly kind: 'compare';
      readonly first: string;
      readonly second: string;
    }
  | {
      readonly kind: 'render';
      readonly file: string;
      readonly options: RenderOptions;
    }
  | {
      readonly kind: 'convert';
      readonly file: string;
      readonly options: ConvertOptions;
    }
  | { readonly kind: 'mcp'; readonly options: McpOptions }
  | { readonly kind: 'mcp-install'; readonly options: InstallOptions }
  | { readonly kind: 'usage'; readonly text: string };

type ParseState = {
  out: string;
  err: string;
  exitCode: number;
  request: Request | undefined;
};

/** Output streams return a reason when a write fails. */
export type CliStreams = {
  readonly out: (output: CommandOutput) => Result.Result<void, string>;
  readonly err: (text: string) => Result.Result<void, string>;
};

/**
 * Parse arguments and run a command, as the outcome to write. Nothing here
 * throws at the process: a parser that stopped, and a command that threw or
 * rejected where this codebase says it answers with a refusal, both come
 * back as an outcome rather than as a stack trace on the host's terminal.
 */
export function runCli(argv: readonly string[]): Promise<CommandOutcome> {
  const state: ParseState = {
    out: '',
    err: '',
    exitCode: 1,
    request: undefined,
  };
  try {
    programFor(state).parse([...argv], { from: 'user' });
  } catch (error) {
    return Promise.resolve(parseStopped(state, error));
  }
  return carriedOut(state);
}

/** Write output unchanged and return exit code 2 if either stream fails. */
export function writeOutcome(
  outcome: CommandOutcome,
  streams: CliStreams,
): ExitCode {
  return Result.match(streams.out(outcome.out), {
    onFailure: (reason) => lostOutput(streams, reason),
    onSuccess: () =>
      Result.match(streams.err(outcome.err), {
        onFailure: (): ExitCode => 2,
        onSuccess: () => outcome.code,
      }),
  });
}

function lostOutput(streams: CliStreams, reason: string): ExitCode {
  streams.err(lines(`error: cannot write to standard output: ${reason}`));
  return 2;
}

function carriedOut(state: ParseState): Promise<CommandOutcome> {
  const request = state.request;
  return request === undefined
    ? Promise.resolve(usageError(state.err))
    : contained(request);
}

function contained(request: Request): Promise<CommandOutcome> {
  try {
    return outcomeOf(request).catch(threw);
  } catch (error) {
    return Promise.resolve(threw(error));
  }
}

function parseStopped(state: ParseState, error: unknown): CommandOutcome {
  return state.exitCode === 0
    ? succeeded(state.out, state.err)
    : state.err === ''
      ? threw(error)
      : usageError(state.err);
}

function threw(error: unknown): CommandOutcome {
  return usageError(lines(`error: ${escapedForTerminal(reasonOf(error))}`));
}

function programFor(state: ParseState): Command {
  const program = new Command()
    .name('saer')
    .description('Threat models on the command line.')
    .version(cliVersion)
    .enablePositionalOptions()
    .exitOverride((error) => {
      state.exitCode = error.exitCode;
      throw error;
    })
    .configureOutput({
      writeOut: (text) => {
        state.out += text;
      },
      writeErr: (text) => {
        state.err += text;
      },
    });
  validateCommand(program, state);
  compareCommand(program, state);
  renderCommand(program, state);
  convertCommand(program, state);
  mcpCommand(program, state);
  return program;
}

function validateCommand(program: Command, state: ParseState): void {
  program
    .command('validate')
    .description('read a model file and report what it holds')
    .argument('<file>', 'the model file to read')
    .option(
      '--report <kinds|full>',
      'whether to say in short what the reading changed or dropped and that the format keeps less than Saerskriven YAML, the default, or to list each one',
    )
    .action((file: string, options: unknown) => {
      const parsed = validateOptionsSchema.safeParse(options);
      state.request = parsed.success
        ? { kind: 'validate', file, options: parsed.data }
        : refused(parsed.error.issues);
    });
}

function compareCommand(program: Command, state: ParseState): void {
  program
    .command('compare')
    .description(
      'report the records two Saerskriven YAML models share by id that disagree, exiting 3 where any does',
    )
    .argument('<first>', 'the first model file')
    .argument('<second>', 'the second model file')
    .action((first: string, second: string) => {
      state.request = { kind: 'compare', first, second };
    });
}

function renderCommand(program: Command, state: ParseState): void {
  program
    .command('render')
    .description(
      'draw a diagram of a model file as SVG or PNG, or write its threat register as Markdown or PDF',
    )
    .argument('<file>', 'the model file to read')
    .option('--format <format>', 'required: svg, png, md or pdf')
    .option(
      '--lang <tag>',
      `the language to write the document in, matched to ${locales.join(', ')} by subtag, default ${defaultLocale}`,
    )
    .option(
      '--out <path>',
      'required: the file to write, or - for standard output',
    )
    .option(
      '--theme <path>',
      'partial YAML appearance overrides, read best effort',
    )
    .option(
      '--include-diagrams',
      'include Mermaid diagrams before the Markdown register',
    )
    .option(
      '--no-threat-labels',
      'omit threat badges from SVG, PNG and PDF diagrams',
    )
    .option('--styled', 'HTML-enriched Markdown with semantic badge classes')
    .option(
      '--no-stylesheet',
      'omit the default stylesheet from styled Markdown',
    )
    .option('--no-title', 'omit the generated Markdown document title')
    .option(
      '--heading-level <level>',
      'first included Markdown heading level, 1 to 6 (default 1)',
    )
    .option(
      '--diagram <id or title>',
      'the diagram to draw, for --format svg or png',
    )
    .option(
      '--tag <tag>',
      'for --format md or pdf, keep only the threats carrying the tag or attached to an element carrying it',
    )
    .action((file: string, options: unknown) => {
      const parsed = renderOptionsSchema.safeParse(options);
      state.request = parsed.success
        ? { kind: 'render', file, options: parsed.data }
        : refused(parsed.error.issues);
    });
}

function convertCommand(program: Command, state: ParseState): void {
  program
    .command('convert')
    .description(
      'read a Saerskriven YAML, Threat Dragon, OTM or TM-BOM file, and write it as Saerskriven YAML or Threat Dragon',
    )
    .argument('<file>', 'the model file to read')
    .option(
      '--to <format>',
      `required: ${formatNameSchema.options.join(' or ')}`,
    )
    .option(
      '--out <path>',
      'required: the file to write, which may be <file> itself, or - for standard output',
    )
    .option(
      '--drop-undeclared',
      'where --out is <file> itself, drop what this version of saer cannot read rather than refusing to write',
    )
    .option(
      '--report <kinds|full>',
      'whether to name what the conversion changes or drops in one line per kind, the default, or one line each',
    )
    .action((file: string, options: unknown) => {
      const parsed = convertOptionsSchema.safeParse(options);
      state.request = parsed.success
        ? { kind: 'convert', file, options: parsed.data }
        : refused(parsed.error.issues);
    });
}

type InstallFlags = { readonly root?: readonly string[] | undefined };

function everyValue(
  value: string,
  held: readonly string[] | undefined,
): readonly string[] {
  return [...(held ?? []), value];
}

function mcpCommand(program: Command, state: ParseState): void {
  const mcp = program
    .command('mcp')
    .description(
      'serve the model context protocol over standard input and output',
    )
    .option(
      '--root <dir>',
      'a directory the server reads, given once for each, relative paths and --file being under the first; default the working directory and those the host lists',
      everyValue,
    )
    .option('--file <path>', 'the model a tool call reads when it names none')
    .action((options: unknown) => {
      const parsed = mcpOptionsSchema.safeParse(options);
      state.request = parsed.success
        ? { kind: 'mcp', options: parsed.data }
        : refused(parsed.error.issues);
    });
  mcp
    .command('install')
    .description("write a host's registration for this server")
    .option(
      '--host <host>',
      'claude-code, claude-desktop, cursor, vscode or codex',
    )
    .option('--project', "write the file the host's project commits")
    .option('--user', "write the host's user-level file")
    .option(
      '--root <dir>',
      'a directory the server reads, given once for each, the first being its root',
      everyValue,
    )
    .option('--file <path>', 'the model a tool call reads when it names none')
    .option('--print', 'print the entry rather than writing it')
    .action((options: InstallFlags) => {
      const before = mcp.opts<InstallFlags>();
      const roots = [...(before.root ?? []), ...(options.root ?? [])];
      const parsed = installOptionsSchema.safeParse({
        ...before,
        ...options,
        root: roots.length === 0 ? undefined : roots,
      });
      state.request = parsed.success
        ? { kind: 'mcp-install', options: parsed.data }
        : refused(parsed.error.issues);
    });
}

function refused(issues: readonly z.core.$ZodIssue[]): Request {
  return {
    kind: 'usage',
    text: lines(
      ...issues.map(
        (issue) => `error: ${optionNamed(issue.path)} ${issue.message}`,
      ),
    ),
  };
}

function optionNamed(path: readonly PropertyKey[]): string {
  return `--${path
    .filter((part) => typeof part !== 'number')
    .map(String)
    .join('.')
    .replace(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`)}`;
}

function outcomeOf(request: Request): Promise<CommandOutcome> {
  switch (request.kind) {
    case 'validate':
      return Promise.resolve(validate(request.file, request.options));
    case 'compare':
      return Promise.resolve(compare(request.first, request.second));
    case 'render':
      return render(request.file, request.options);
    case 'convert':
      return Promise.resolve(convert(request.file, request.options));
    case 'mcp':
      return serveMcp(request.options);
    case 'mcp-install':
      return Promise.resolve(installMcp(request.options));
    case 'usage':
    default:
      return Promise.resolve(usageError(request.text));
  }
}
