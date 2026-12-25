import { Result } from 'effect';
import { join } from 'node:path';
import {
  declared,
  declaredWithTools,
  homelessIn,
  installedIn,
  parsedAs,
  stdio,
} from './mcp-install.fixtures.js';
import {
  InstallFailure,
  entryText,
  hostEntry,
  hostFile,
  hostNameSchema,
  hostRegistrations,
  installEnvironment,
  renderInstallFailure,
  type HostName,
  type HostPlatform,
} from './mcp-hosts.js';

const entryOf = (host: HostName, file?: string): string =>
  Result.getOrThrow(
    entryText(
      hostRegistrations[host],
      'entry',
      hostEntry(hostRegistrations[host], { file }),
    ),
  );

const parsedEntry = (host: HostName, text: string): unknown =>
  parsedAs(hostRegistrations[host].syntax, text);

const fileOf = (host: HostName, platform: HostPlatform = 'other') =>
  Result.getOrThrow(
    hostFile(host, 'user', installedIn('/home/alexa', platform)),
  );

const documented: Record<HostName, { key: string; entry: unknown }> = {
  'claude-code': { key: 'mcpServers', entry: stdio },
  'claude-desktop': { key: 'mcpServers', entry: stdio },
  cursor: { key: 'mcpServers', entry: declared },
  vscode: { key: 'mcpServers', entry: declaredWithTools },
  codex: { key: 'mcp_servers', entry: stdio },
};

describe('the entry a host file holds', () => {
  it.each(hostNameSchema.options)(
    'reads back as the shape %s documents',
    (host) => {
      const shape = documented[host];
      expect(parsedEntry(host, entryOf(host))).toEqual({
        [shape.key]: { saerskriven: shape.entry },
      });
    },
  );

  it('writes the codex entry as a TOML table', () => {
    expect(entryOf('codex')).toEqual(
      `[mcp_servers.saerskriven]
command = "saer"
args = [ "mcp" ]
`,
    );
  });

  it('passes a named model file on as the server default', () => {
    expect(
      hostEntry(hostRegistrations['claude-code'], { file: 'threats.yaml' }),
    ).toEqual({ command: 'saer', args: ['mcp', '--file', 'threats.yaml'] });
  });

  it('passes each directory on as a root of the server, in the order given', () => {
    expect(
      hostEntry(hostRegistrations['claude-code'], {
        file: 'threats.yaml',
        roots: ['.', '../infra'],
      }),
    ).toEqual({
      command: 'saer',
      args: [
        'mcp',
        '--root',
        '.',
        '--root',
        '../infra',
        '--file',
        'threats.yaml',
      ],
    });
  });
});

describe('where a host reads its registration', () => {
  it.each([
    ['claude-code', 'other', join('/home/alexa', '.claude.json')],
    ['cursor', 'other', join('/home/alexa', '.cursor', 'mcp.json')],
    ['codex', 'other', join('/home/alexa', '.codex', 'config.toml')],
    [
      'claude-desktop',
      'macos',
      join(
        '/home/alexa',
        'Library',
        'Application Support',
        'Claude',
        'claude_desktop_config.json',
      ),
    ],
    [
      'claude-desktop',
      'windows',
      join(
        '/home/alexa',
        'AppData',
        'Roaming',
        'Claude',
        'claude_desktop_config.json',
      ),
    ],
    [
      'claude-desktop',
      'other',
      join('/home/alexa', '.config', 'Claude', 'claude_desktop_config.json'),
    ],
    ['vscode', 'other', join('/home/alexa', '.copilot', 'mcp-config.json')],
  ] as readonly [HostName, HostPlatform, string][])(
    'puts the %s user-level file on %s where its documentation says',
    (host, platform, path) => {
      expect(fileOf(host, platform)).toEqual({ file: path, path });
    },
  );

  it.each([
    [
      'vscode',
      { copilotHome: '/etc/copilot' },
      join('/etc/copilot', 'mcp-config.json'),
    ],
    [
      'vscode',
      { copilotHome: 'copilot' },
      join('/work', 'copilot', 'mcp-config.json'),
    ],
    [
      'claude-desktop',
      { configHome: '/etc/xdg' },
      join('/etc/xdg', 'Claude', 'claude_desktop_config.json'),
    ],
    [
      'claude-desktop',
      { platform: 'windows', appData: '/roaming' },
      join('/roaming', 'Claude', 'claude_desktop_config.json'),
    ],
  ] as const)(
    'follows the directory a variable names for %s, home or no home',
    (host, named, path) => {
      const expected = Result.succeed({ file: path, path });
      expect(
        hostFile(host, 'user', { ...installedIn('/work'), ...named }),
      ).toEqual(expected);
      expect(
        hostFile(host, 'user', { ...homelessIn('/work'), ...named }),
      ).toEqual(expected);
    },
  );

  it('reads the Linux configuration variable on no other platform', () => {
    const macos = installedIn('/home/alexa', 'macos');
    expect(
      hostFile('claude-desktop', 'user', { ...macos, configHome: '/etc/xdg' }),
    ).toEqual(hostFile('claude-desktop', 'user', macos));
  });

  it('resolves a project file under the directory the invocation ran in', () => {
    expect(hostFile('cursor', 'project', installedIn('/work'))).toEqual(
      Result.succeed({
        file: join('.cursor', 'mcp.json'),
        path: join('/work', '.cursor', 'mcp.json'),
      }),
    );
  });

  it('refuses a user-level file where no home directory is named', () => {
    expect(hostFile('cursor', 'user', homelessIn('/work'))).toEqual(
      Result.fail(InstallFailure.NoHome({ host: 'cursor' })),
    );
    expect(
      renderInstallFailure(InstallFailure.NoHome({ host: 'cursor' })),
    ).toEqual([
      'The user-level file for cursor sits under a home directory, and this environment names none.',
      'Set HOME, or USERPROFILE on Windows, and run this again.',
    ]);
  });

  it('says claude-desktop commits nothing, and what to pass instead', () => {
    const refusal = hostFile('claude-desktop', 'project', installedIn('/work'));
    expect(refusal).toEqual(
      Result.fail(InstallFailure.NoProjectForm({ host: 'claude-desktop' })),
    );
    expect(
      renderInstallFailure(
        InstallFailure.NoProjectForm({ host: 'claude-desktop' }),
      ),
    ).toEqual([
      'claude-desktop keeps no registration a project commits, so there is no project file to write.',
      'Pass --user to write its user-level file, or --print to read the entry.',
    ]);
  });
});

describe('a write the host file would not take', () => {
  it.each([
    {
      named: 'a path taken while the run worked',
      failure: InstallFailure.Occupied({ path: '.mcp.json' }),
      happened: 'was taken',
    },
    {
      named: 'a file that changed under the run',
      failure: InstallFailure.Changed({ path: '.mcp.json' }),
      happened: 'changed',
    },
  ])('says $named can be tried again', ({ failure, happened }) => {
    expect(renderInstallFailure(failure)).toEqual([
      `The file ".mcp.json" ${happened} while this run was working, so nothing was written.`,
      'Run this again to add the entry to what the file holds now.',
    ]);
  });
});

describe('the environment the process runs in', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('reads the home directory off the environment, not off the system', () => {
    vi.stubEnv('HOME', '/home/alexa');
    const environment = installEnvironment();
    expect(environment.home).toEqual('/home/alexa');
    expect(environment.directory).toEqual(process.cwd());
  });

  it('falls back to the variable Windows sets', () => {
    vi.stubEnv('HOME', '');
    vi.stubEnv('USERPROFILE', 'C:\\Users\\alexa');
    expect(installEnvironment().home).toEqual('C:\\Users\\alexa');
  });

  it('takes a variable set to nothing for one that is not set', () => {
    vi.stubEnv('HOME', '');
    vi.stubEnv('USERPROFILE', '');
    vi.stubEnv('APPDATA', '');
    vi.stubEnv('XDG_CONFIG_HOME', '');
    vi.stubEnv('COPILOT_HOME', '');
    const environment = installEnvironment();
    expect(environment.home).toBeUndefined();
    expect(environment.appData).toBeUndefined();
    expect(environment.configHome).toBeUndefined();
    expect(environment.copilotHome).toBeUndefined();
  });
});
