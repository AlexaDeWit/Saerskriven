import {
  escapedForTerminal,
  quotedForTerminal,
  readLimits,
} from '@saerskriven/formats';
import {
  WriteFailure,
  reasonOf,
  renderWriteFailure,
  serialized,
  serverName,
} from '@saerskriven/mcp';
import { Data, Result } from 'effect';
import { join, resolve } from 'node:path';
import { parse as parseToml, stringify as stringifyToml } from 'smol-toml';
import { z } from 'zod';

/** The agent hosts `saer mcp install` writes a registration for. */
export const hostNameSchema = z.enum(
  ['claude-code', 'claude-desktop', 'cursor', 'vscode', 'codex'],
  { error: 'must be claude-code, claude-desktop, cursor, vscode or codex' },
);

/** Which host a registration is for. */
export type HostName = z.infer<typeof hostNameSchema>;

/**
 * Which of a host's two files a registration goes into: the one a project
 * commits, or the one that covers every project for this user.
 */
export type HostScope = 'project' | 'user';

/**
 * Which documented layout a host's user-level file follows. `other` is every
 * platform that is neither, and follows the one documented for Linux.
 */
export type HostPlatform = 'macos' | 'windows' | 'other';

/**
 * What resolving a host's file needs: the directory a project file is
 * written under, and the directories this user's own configuration may live
 * in. Each host's user-level file reads the ones its documentation names.
 */
export type InstallEnvironment = {
  readonly directory: string;
  readonly home: string | undefined;
  readonly platform: HostPlatform;
  readonly appData: string | undefined;
  readonly configHome: string | undefined;
  readonly copilotHome: string | undefined;
};

/**
 * The environment this process runs in. The home directory is read off the
 * environment rather than out of `os.homedir()`: the released executable is
 * granted the environment and not the system access that call needs, so
 * reading it there stops the command before it parses an argument.
 */
export function installEnvironment(): InstallEnvironment {
  return {
    directory: process.cwd(),
    home: nonEmpty(process.env['HOME']) ?? nonEmpty(process.env['USERPROFILE']),
    platform: platformOf(process.platform),
    appData: nonEmpty(process.env['APPDATA']),
    configHome: nonEmpty(process.env['XDG_CONFIG_HOME']),
    copilotHome: nonEmpty(process.env['COPILOT_HOME']),
  };
}

/** A host's file, as it is named to a reader and where it sits. */
export type HostFile = {
  readonly file: string;
  readonly path: string;
};

/** Which syntax a host's configuration file is written in. */
export type HostSyntax = 'json' | 'toml';

/**
 * One host's registration interface: the syntax of its file, the key its
 * table of servers hangs off, whether an entry declares its transport and the
 * tools it makes available, the project file it commits, and the user-level
 * file it reads, which is undefined where the environment names no directory
 * for it.
 */
export type HostRegistration = {
  readonly syntax: HostSyntax;
  readonly serversKey: string;
  readonly declaresType: boolean;
  readonly declaresTools: boolean;
  readonly project: string | undefined;
  readonly user: (environment: InstallEnvironment) => string | undefined;
};

/**
 * Where each host keeps a registration and under which key, read off each
 * host's own published documentation on 2026-12-25. `docs/mcp.md` tabulates
 * the same files for a reader.
 */
export const hostRegistrations: Record<HostName, HostRegistration> = {
  'claude-code': {
    syntax: 'json',
    serversKey: 'mcpServers',
    declaresType: false,
    declaresTools: false,
    project: '.mcp.json',
    user: ({ home }) => within(home, '.claude.json'),
  },
  'claude-desktop': {
    syntax: 'json',
    serversKey: 'mcpServers',
    declaresType: false,
    declaresTools: false,
    project: undefined,
    user: (environment) =>
      within(
        applicationsDirectory(environment),
        'Claude',
        'claude_desktop_config.json',
      ),
  },
  cursor: {
    syntax: 'json',
    serversKey: 'mcpServers',
    declaresType: true,
    declaresTools: false,
    project: join('.cursor', 'mcp.json'),
    user: ({ home }) => within(home, '.cursor', 'mcp.json'),
  },
  vscode: {
    syntax: 'json',
    serversKey: 'mcpServers',
    declaresType: true,
    declaresTools: true,
    project: '.mcp.json',
    user: ({ home, copilotHome }) =>
      within(copilotHome ?? within(home, '.copilot'), 'mcp-config.json'),
  },
  codex: {
    syntax: 'toml',
    serversKey: 'mcp_servers',
    declaresType: false,
    declaresTools: false,
    project: join('.codex', 'config.toml'),
    user: ({ home }) => within(home, '.codex', 'config.toml'),
  },
};

/**
 * Why a registration was not written. `Occupied` and `Changed` are the file
 * moving under this run, and `DanglingLink` a symbolic link to nothing, which
 * the write will not turn into a regular file.
 */
export type InstallFailure = Data.TaggedEnum<{
  NoProjectForm: { readonly host: HostName };
  NoHome: { readonly host: HostName };
  TooLarge: { readonly path: string; readonly observed: number };
  Unreadable: { readonly path: string; readonly reason: string };
  Malformed: { readonly path: string; readonly reason: string };
  Occupied: { readonly path: string };
  Changed: { readonly path: string };
  DanglingLink: { readonly path: string };
  Unwritten: { readonly failure: WriteFailure };
}>;

/**
 * Constructors for {@link InstallFailure}, plus Effect's `$is` and `$match`
 * helpers.
 */
export const InstallFailure = Data.taggedEnum<InstallFailure>();

/** Why nothing was written, as the lines the command puts on standard error. */
export function renderInstallFailure(
  failure: InstallFailure,
): readonly string[] {
  return InstallFailure.$match(failure, {
    NoProjectForm: ({ host }) => [
      `${host} keeps no registration a project commits, so there is no project file to write.`,
      'Pass --user to write its user-level file, or --print to read the entry.',
    ],
    NoHome: ({ host }) => [
      `The user-level file for ${host} sits under a home directory, and this environment names none.`,
      'Set HOME, or USERPROFILE on Windows, and run this again.',
    ],
    TooLarge: ({ path, observed }) => [
      `The file ${quotedForTerminal(path)} is ${String(observed)} bytes, past the ${String(readLimits.maxTextBytes)} a read is bounded to, so nothing was written.`,
    ],
    Unreadable: ({ path, reason }) => [
      `The file ${quotedForTerminal(path)} cannot be read: ${escapedForTerminal(reason)}.`,
    ],
    Malformed: ({ path, reason }) => [
      `The file ${quotedForTerminal(path)} was left as it is: ${escapedForTerminal(reason)}.`,
      'Pass --print and add the entry by hand, or repair the file and run this again.',
    ],
    Occupied: ({ path }) => [
      `The file ${quotedForTerminal(path)} was taken while this run was working, so nothing was written.`,
      'Run this again to add the entry to what the file holds now.',
    ],
    Changed: ({ path }) => [
      `The file ${quotedForTerminal(path)} changed while this run was working, so nothing was written.`,
      'Run this again to add the entry to what the file holds now.',
    ],
    DanglingLink: ({ path }) => [
      `The file ${quotedForTerminal(path)} is a symbolic link to a path that is not there, so nothing was written.`,
      'Point the link at a file, or remove it, and run this again.',
    ],
    Unwritten: ({ failure: refusal }) => [
      ...renderWriteFailure(refusal),
      'Nothing was written, and this can be run again once the reason above no longer holds.',
    ],
  });
}

/**
 * The file a host reads at this scope, refused where the host commits
 * nothing and where the environment names no directory for a user-level one. A
 * project file is named as the relative path a repository holds and written
 * under the invocation's own directory.
 */
export function hostFile(
  host: HostName,
  scope: HostScope,
  environment: InstallEnvironment,
): Result.Result<HostFile, InstallFailure> {
  const registration = hostRegistrations[host];
  if (scope === 'project') {
    return registration.project === undefined
      ? Result.fail(InstallFailure.NoProjectForm({ host }))
      : Result.succeed({
          file: registration.project,
          path: resolve(environment.directory, registration.project),
        });
  }
  const user = registration.user(environment);
  if (user === undefined) {
    return Result.fail(InstallFailure.NoHome({ host }));
  }
  const path = resolve(environment.directory, user);
  return Result.succeed({ file: path, path });
}

/**
 * What a host launches for this server, with `type` where the host's
 * interface declares the transport and `tools` where it asks which of the
 * server's tools to make available.
 */
export type HostEntry = {
  readonly type?: 'stdio';
  readonly command: string;
  readonly args: readonly string[];
  readonly tools?: readonly ['*'];
};

/**
 * The entry a host's file holds for this server. Each of `roots` becomes a
 * `--root` of the server, in the order given, and a named model file its
 * `--file`, so a tool call that names none reads it. The command
 * is the name `saer` rather than a path, which a host resolves on PATH: an
 * absolute path would name this machine's install, and the form to reach for
 * is a file every machine commits.
 */
export function hostEntry(
  registration: HostRegistration,
  {
    file,
    roots = [],
  }: {
    readonly file?: string | undefined;
    readonly roots?: readonly string[];
  },
): HostEntry {
  const args = [
    'mcp',
    ...roots.flatMap((root) => ['--root', root]),
    ...(file === undefined ? [] : ['--file', file]),
  ];
  return {
    ...(registration.declaresType ? { type: 'stdio' } : {}),
    command: registeredCommand,
    args,
    ...(registration.declaresTools ? { tools: ['*'] } : {}),
  };
}

/** A host's configuration file as parsed, holding every key it held. */
export type HostDocument = Record<string, unknown>;

const documentSchema = z.record(z.string(), z.unknown());

/**
 * The document a host file holds: an empty one where the file holds nothing
 * but space, or the refusal naming the path. The parser's own message is cut
 * to its first line, since a TOML error carries a caret diagram under it.
 *
 * Nothing here is read through a schema of the host's interface. A key this
 * command does not know is data to carry over, and a strip would lose
 * another server's entry, so the only shape read is the table of keys.
 */
export function hostDocument(
  registration: HostRegistration,
  path: string,
  text: string,
): Result.Result<HostDocument, InstallFailure> {
  return text.trim() === ''
    ? Result.succeed({})
    : Result.flatMap(
        Result.try({
          try: () =>
            registration.syntax === 'json'
              ? (JSON.parse(text) as unknown)
              : (parseToml(text) as unknown),
          catch: (error) =>
            InstallFailure.Malformed({
              path,
              reason: `it is not valid ${registration.syntax === 'json' ? 'JSON' : 'TOML'} (${firstLine(reasonOf(error))})`,
            }),
        }),
        (parsed) =>
          tableOf(parsed, path, 'its top level is not a table of keys'),
      );
}

/**
 * The document with this server's entry under the host's own key, every
 * other key as it was. Preservation is the merge's work rather than a
 * schema's: the entry is set on the table the parse produced, and the entry
 * this server owns is replaced whole, so a field added to it by hand does
 * not survive.
 */
export function withRegistration(
  registration: HostRegistration,
  path: string,
  document: HostDocument,
  entry: HostEntry,
): Result.Result<HostDocument, InstallFailure> {
  const held = document[registration.serversKey];
  return Result.map(
    held === undefined
      ? Result.succeed<HostDocument>({})
      : tableOf(
          held,
          path,
          `its "${registration.serversKey}" is not a table of servers`,
        ),
    (servers) => ({
      ...document,
      [registration.serversKey]: { ...servers, [serverName]: entry },
    }),
  );
}

/**
 * A document as the text a host file holds, ending in one newline, or the
 * refusal where the writer threw. Neither serializer promises a result
 * union, and the TOML one is a third party, so both are contained the way a
 * codec is.
 */
export function hostText(
  registration: HostRegistration,
  file: string,
  document: HostDocument,
): Result.Result<string, InstallFailure> {
  return Result.mapError(
    Result.map(
      serialized(file, () =>
        registration.syntax === 'json'
          ? JSON.stringify(document, null, 2)
          : stringifyToml(document),
      ),
      (text) => `${text.trimEnd()}\n`,
    ),
    (failure) => InstallFailure.Unwritten({ failure }),
  );
}

/** The text a host file would hold for this server and nothing else. */
export function entryText(
  registration: HostRegistration,
  file: string,
  entry: HostEntry,
): Result.Result<string, InstallFailure> {
  return hostText(registration, file, {
    [registration.serversKey]: { [serverName]: entry },
  });
}

const registeredCommand = 'saer';

function tableOf(
  value: unknown,
  path: string,
  reason: string,
): Result.Result<HostDocument, InstallFailure> {
  const parsed = documentSchema.safeParse(value);
  return parsed.success
    ? Result.succeed(parsed.data)
    : Result.fail(InstallFailure.Malformed({ path, reason }));
}

function platformOf(platform: typeof process.platform): HostPlatform {
  return platform === 'darwin'
    ? 'macos'
    : platform === 'win32'
      ? 'windows'
      : 'other';
}

function applicationsDirectory({
  platform,
  home,
  appData,
  configHome,
}: InstallEnvironment): string | undefined {
  return platform === 'macos'
    ? within(home, 'Library', 'Application Support')
    : platform === 'windows'
      ? (appData ?? within(home, 'AppData', 'Roaming'))
      : (configHome ?? within(home, '.config'));
}

function within(
  directory: string | undefined,
  ...segments: readonly string[]
): string | undefined {
  return directory === undefined ? undefined : join(directory, ...segments);
}

function nonEmpty(value: string | undefined): string | undefined {
  return value === undefined || value === '' ? undefined : value;
}

function firstLine(text: string): string {
  return text.split('\n')[0] ?? text;
}
