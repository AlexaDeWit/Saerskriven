import {
  ProtocolError,
  isInputRequiredResult,
} from '@modelcontextprotocol/client';
import { Result } from 'effect';
import {
  existsSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  dataNotInstructions,
  editOf,
  eras,
  readingOf,
  registeredTools,
  textOf,
  type McpSession,
} from '../fixtures.js';
import {
  modelFile,
  otmFile,
  renamingChange,
  staleRevision,
} from './edit.fixtures.js';
import {
  hostTree,
  insideFile,
  listingHost,
} from './host-directories.fixtures.js';
import {
  hostRoundLimits,
  listedDirectories,
  localFileUrl,
  rootsRequestKey,
  workspaceForCall,
  type HostTurn,
} from './host-directories.js';
import { revisionOf } from './revision.js';
import { session } from './server.fixtures.js';
import {
  HostDirectories,
  WorkspaceFailure,
  maxDirectories,
  openWorkspace,
  renderWorkspaceFailure,
  type Reach,
} from './workspace.js';
import { WriteFailure, renderWriteFailure } from './write.js';

const uriOf = (path: string): string => pathToFileURL(path).href;

const answering = (...uris: readonly unknown[]) => ({
  [rootsRequestKey]: { roots: uris.map((uri) => ({ uri })) },
});

describe('a root URI as a file on this machine', () => {
  it.each([
    ['a file URI naming no host', 'file:///srv/models'],
    ['a file URI naming localhost', 'file://localhost/srv/models'],
  ])('reads %s', (_what, uri) => {
    expect(localFileUrl(uri)?.pathname).toEqual('/srv/models');
  });

  it.each([
    ['a file URI naming another machine', 'file://fileserver/srv/models'],
    ['a URI of another scheme', 'https://localhost/srv/models'],
    ['a URI of another scheme naming no host', 'vscode-vfs:///srv/models'],
    ['a path that is no URI', '/srv/models'],
  ])('passes over %s', (_what, uri) => {
    expect(localFileUrl(uri)).toBeUndefined();
  });
});

describe('the directories a roots answer names', () => {
  const tree = hostTree();
  writeFileSync(join(tree.listed, 'notes.txt'), 'not a directory');

  it('counts a file URI by the real path of the directory it resolves to', () => {
    expect(
      listedDirectories({
        roots: [{ uri: uriOf(tree.alias) }, { uri: uriOf(tree.unlisted) }],
      }),
    ).toEqual(
      HostDirectories.Listed({ directories: [tree.listed, tree.unlisted] }),
    );
  });

  it.each([
    ['a URI of another scheme', { uri: `https://example.com${tree.listed}` }],
    [
      'a file URI on another machine',
      { uri: `file://elsewhere${tree.listed}` },
    ],
    ['a path that is no URI', { uri: tree.listed }],
    ['a file', { uri: uriOf(join(tree.listed, 'notes.txt')) }],
    [
      'a directory that is not there',
      { uri: uriOf(join(tree.listed, 'gone')) },
    ],
    ['the file-system root', { uri: 'file:///' }],
    ['the file-system root, spelled with no path', { uri: 'file://' }],
    ['the file-system root, spelled as the bare scheme', { uri: 'file:' }],
    ['an entry naming no URI', { name: tree.listed }],
    ['an entry whose URI is no text', { uri: 7 }],
    ['an entry that is no object', tree.listed],
  ])('passes over %s and keeps the entries beside it', (_what, entry) => {
    expect(
      listedDirectories({ roots: [entry, { uri: uriOf(tree.listed) }] }),
    ).toEqual(HostDirectories.Listed({ directories: [tree.listed] }));
  });

  it.each([
    ['nothing', undefined],
    ['an object naming no roots', {}],
    ['roots that are no list', { roots: uriOf(tree.listed) }],
    ['a bare list', [{ uri: uriOf(tree.listed) }]],
  ])('takes %s as no answer', (_what, answer) => {
    expect(listedDirectories(answer)).toEqual(HostDirectories.Unanswered());
  });

  const listing = (entries: number) =>
    listedDirectories({
      roots: Array.from({ length: entries }, () => ({
        uri: uriOf(tree.listed),
      })),
    });

  it('reads a list of as many entries as it takes, and no entry of a longer one', () => {
    expect([listing(maxDirectories), listing(maxDirectories + 1)]).toEqual([
      HostDirectories.Listed({
        directories: Array.from({ length: maxDirectories }, () => tree.listed),
      }),
      HostDirectories.Overlong({
        entries: maxDirectories + 1,
        limit: maxDirectories,
      }),
    ]);
  });
});

describe('the workspace one call runs against', () => {
  const tree = hostTree();
  const outside = join(tree.listed, modelFile);
  const opened = (reach: Reach) =>
    Result.getOrThrow(openWorkspace({ root: tree.launch, reach }));
  const following = opened('host');
  const asking: HostTurn = { declaresRoots: true, responses: undefined };
  const answered: HostTurn = {
    declaresRoots: true,
    responses: answering(uriOf(tree.listed)),
  };

  it('is the workspace as opened where every path stays under the root, whatever the request carries', () => {
    expect(
      workspaceForCall(following, [insideFile, undefined], answered),
    ).toEqual(Result.succeed(following));
  });

  it('is a round of one roots/list request where a path leaves the root and nothing was answered', () => {
    expect(
      Result.getOrUndefined(
        Result.flip(workspaceForCall(following, [insideFile, outside], asking)),
      )?.inputRequests,
    ).toEqual({ [rootsRequestKey]: { method: 'roots/list' } });
  });

  it('carries the directories a retried request answers with, and asks no second time', () => {
    expect(workspaceForCall(following, [outside], answered)).toEqual(
      Result.succeed({
        ...following,
        host: HostDirectories.Listed({ directories: [tree.listed] }),
      }),
    );
  });

  it('is refused rather than asked again where the retried request carries no list', () => {
    expect(
      workspaceForCall(following, [outside], {
        declaresRoots: true,
        responses: {},
      }),
    ).toEqual(
      Result.succeed({ ...following, host: HostDirectories.Unanswered() }),
    );
  });

  it('asks nothing of a host that declares no roots, and reads no answer from it', () => {
    expect(
      workspaceForCall(following, [outside], {
        declaresRoots: false,
        responses: answered.responses,
      }),
    ).toEqual(
      Result.succeed({ ...following, host: HostDirectories.Undeclared() }),
    );
  });

  it('is the workspace as opened for a pinned server, which neither asks nor reads an answer', () => {
    const pinned = opened('pinned');
    expect(
      [asking, answered].map((turn) =>
        workspaceForCall(pinned, [outside], turn),
      ),
    ).toEqual([Result.succeed(pinned), Result.succeed(pinned)]);
  });
});

const calling = (
  open: McpSession,
  name: string,
  args: Record<string, unknown>,
) => open.client.callTool({ name, arguments: args });

const callingWithAnswer = (
  open: McpSession,
  name: string,
  args: Record<string, unknown>,
  inputResponses: Record<string, unknown>,
) =>
  open.client.request({
    method: 'tools/call',
    params: { name, arguments: args, inputResponses },
  });

const refusal = (
  requested: string,
  root: string,
  host: HostDirectories,
): string =>
  renderWorkspaceFailure(
    WorkspaceFailure.OutsideRoot({
      requested,
      resolved: requested,
      root,
      host,
    }),
  ).join('\n');

describe.each(eras)('a %s client of a server that follows its host', (era) => {
  it('reads a model in a listed directory under its absolute path, and edits it by that spelling', async () => {
    const tree = hostTree();
    const host = listingHost(tree.launch, tree.listed);
    const path = join(tree.listed, modelFile);
    const open = await session({
      root: tree.launch,
      reach: 'host',
      era,
      roots: host.roots,
    });
    const read = readingOf(
      await calling(open, 'saer_overview', { file: path }),
    );
    const edited = editOf(
      await calling(open, 'saer_change', {
        file: read.file,
        revision: read.revision,
        changes: [renamingChange],
      }),
    );
    const negotiated = open.client.getProtocolEra();
    await open.end();
    expect({
      negotiated,
      read: read.file,
      edited: edited.file,
      onDisk: revisionOf(readFileSync(path)),
    }).toEqual({
      negotiated: era,
      read: path,
      edited: path,
      onDisk: edited.revision,
    });
  });

  it('asks the host on every call that leaves the root, and on none that stays under it', async () => {
    const tree = hostTree();
    const host = listingHost(tree.listed);
    const open = await session({
      root: tree.launch,
      reach: 'host',
      era,
      roots: host.roots,
    });
    const asked: number[] = [];
    for (const file of [
      insideFile,
      join(tree.launch, insideFile),
      join(tree.listed, modelFile),
      join(tree.listed, modelFile),
    ]) {
      await calling(open, 'saer_overview', { file });
      asked.push(host.asked());
    }
    await open.end();
    expect(asked).toEqual([0, 0, 1, 2]);
  });

  describe('every argument that names a path', () => {
    const tree = hostTree();
    const host = listingHost(tree.listed);
    const outside = join(tree.listed, modelFile);
    const rows: readonly (readonly [
      string,
      string,
      Record<string, unknown>,
    ])[] = [
      ['file', 'saer_overview', { file: outside }],
      ['file', 'saer_report', { report: 'divergences', file: outside }],
      [
        'file',
        'saer_report',
        { report: 'compare', file: outside, other: insideFile },
      ],
      [
        'other',
        'saer_report',
        { report: 'compare', file: insideFile, other: outside },
      ],
      ['file', 'saer_report', { report: 'coverage', file: outside }],
      ['file', 'saer_report', { report: 'register', file: outside }],
      ['file', 'saer_find', { type: 'elements', file: outside }],
      ['file', 'saer_find', { type: 'threats', file: outside }],
      ['file', 'saer_find', { type: 'records', file: outside }],
      ['file', 'saer_get', { record: 'threat', file: outside, ref: '1' }],
      [
        'file',
        'saer_get',
        { record: 'element', file: outside, ref: 'nowhere' },
      ],
      ['file', 'saer_draw', { file: outside }],
      [
        'out',
        'saer_draw',
        { file: insideFile, out: join(tree.listed, 'drawn.png') },
      ],
      [
        'file',
        'saer_change',
        { file: outside, revision: staleRevision, changes: [renamingChange] },
      ],
      [
        'file',
        'saer_new',
        {
          action: 'create',
          file: join(tree.listed, 'started.yaml'),
          title: 'Started',
        },
      ],
      [
        'file',
        'saer_new',
        {
          action: 'import',
          file: join(tree.listed, otmFile),
          target: 'from-outside.yaml',
        },
      ],
      [
        'target',
        'saer_new',
        {
          action: 'import',
          file: otmFile,
          target: join(tree.listed, 'converted.yaml'),
        },
      ],
    ];
    let open: McpSession;

    beforeAll(async () => {
      open = await session({
        root: tree.launch,
        reach: 'host',
        era,
        roots: host.roots,
      });
    });

    afterAll(() => open.end());

    it('has a row for every tool the server offers that names a path', () => {
      expect(new Set(rows.map(([, name]) => name))).toEqual(
        new Set(registeredTools.filter((name) => name !== 'saer_change_help')),
      );
    });

    it.each(rows)(
      'asks the host once where `%s` of %s leaves the root',
      async (_argument, name, args) => {
        const before = host.asked();
        await calling(open, name, args);
        expect(host.asked() - before).toBe(1);
      },
    );
  });

  it('refuses a path no listed directory holds, with where it resolved, the root and the listing', async () => {
    const tree = hostTree();
    const host = listingHost(tree.launch, tree.listed);
    const requested = join(tree.unlisted, modelFile);
    const open = await session({
      root: tree.launch,
      reach: 'host',
      era,
      roots: host.roots,
    });
    const result = await calling(open, 'saer_overview', { file: requested });
    await open.end();
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain(
      refusal(
        requested,
        tree.launch,
        HostDirectories.Listed({ directories: [tree.launch, tree.listed] }),
      ),
    );
  });

  it('holds a write in a listed directory to the revision it quotes and to a free path', async () => {
    const tree = hostTree();
    const host = listingHost(tree.listed);
    const path = join(tree.listed, modelFile);
    const before = readFileSync(path);
    const open = await session({
      root: tree.launch,
      reach: 'host',
      era,
      roots: host.roots,
    });
    const taken = await calling(open, 'saer_new', {
      action: 'create',
      file: path,
      title: 'Taken',
    });
    const stale = await calling(open, 'saer_change', {
      file: path,
      revision: staleRevision,
      changes: [renamingChange],
    });
    await open.end();
    expect(textOf(taken)).toContain(
      renderWriteFailure(WriteFailure.Occupied({ file: path })).join('\n'),
    );
    expect(textOf(stale)).toContain(
      renderWriteFailure(
        WriteFailure.StaleRevision({
          file: path,
          quoted: staleRevision,
          found: revisionOf(before),
        }),
      ).join('\n'),
    );
    expect(readFileSync(path)).toEqual(before);
  });

  it('refuses after one round where the host lists nothing, and writes nothing', async () => {
    const tree = hostTree();
    const host = listingHost();
    const path = join(tree.listed, 'started.yaml');
    const open = await session({
      root: tree.launch,
      reach: 'host',
      era,
      roots: host.roots,
    });
    const result = await calling(open, 'saer_new', {
      action: 'create',
      file: path,
      title: 'Started',
    });
    await open.end();
    expect(textOf(result)).toContain(
      refusal(path, tree.launch, HostDirectories.Listed({ directories: [] })),
    );
    expect({ asked: host.asked(), written: existsSync(path) }).toEqual({
      asked: 1,
      written: false,
    });
  });

  it('refuses a list past the entries it reads after one round, saying so, and writes nothing', async () => {
    const tree = hostTree();
    const entries = maxDirectories + 1;
    const host = listingHost(
      ...Array.from({ length: entries }, () => tree.listed),
    );
    const path = join(tree.listed, 'started.yaml');
    const open = await session({
      root: tree.launch,
      reach: 'host',
      era,
      roots: host.roots,
    });
    const result = await calling(open, 'saer_new', {
      action: 'create',
      file: path,
      title: 'Started',
    });
    await open.end();
    expect(textOf(result)).toContain(
      refusal(
        path,
        tree.launch,
        HostDirectories.Overlong({ entries, limit: maxDirectories }),
      ),
    );
    expect({ asked: host.asked(), written: existsSync(path) }).toEqual({
      asked: 1,
      written: false,
    });
  });

  it('reads the default file under the root alone, on a call whose `out` reaches a listed directory', async () => {
    const tree = hostTree();
    const host = listingHost(tree.listed);
    const out = join(tree.listed, 'drawn.png');
    const open = await session({
      root: tree.launch,
      file: insideFile,
      reach: 'host',
      era,
      roots: host.roots,
    });
    rmSync(join(tree.launch, insideFile));
    symlinkSync(join(tree.listed, modelFile), join(tree.launch, insideFile));
    const result = await calling(open, 'saer_draw', { out });
    await open.end();
    expect(textOf(result)).toContain(
      renderWorkspaceFailure(
        WorkspaceFailure.OutsideRoot({
          requested: join(tree.launch, insideFile),
          resolved: join(tree.listed, modelFile),
          root: tree.launch,
          host: HostDirectories.Unasked(),
        }),
      ).join('\n'),
    );
    expect({ asked: host.asked(), written: existsSync(out) }).toEqual({
      asked: 1,
      written: false,
    });
  });

  it('refuses an answer that is no list without asking for another, and writes nothing', async () => {
    const tree = hostTree();
    const host = listingHost(tree.listed);
    const path = join(tree.listed, 'started.yaml');
    const open = await session({
      root: tree.launch,
      reach: 'host',
      era,
      roots: host.roots,
    });
    const result = await callingWithAnswer(
      open,
      'saer_new',
      { action: 'create', file: path, title: 'Started' },
      { [rootsRequestKey]: { roots: uriOf(tree.listed) } },
    );
    await open.end();
    expect(textOf(result)).toContain(
      refusal(path, tree.launch, HostDirectories.Unanswered()),
    );
    expect({ asked: host.asked(), written: existsSync(path) }).toEqual({
      asked: 0,
      written: false,
    });
  });

  it('refuses without a round where the host declares no roots, and writes nothing', async () => {
    const tree = hostTree();
    const path = join(tree.listed, 'started.yaml');
    const open = await session({ root: tree.launch, reach: 'host', era });
    const result = await open.client.callTool(
      {
        name: 'saer_new',
        arguments: { action: 'create', file: path, title: 'Started' },
      },
      { allowInputRequired: true },
    );
    await open.end();
    expect(isInputRequiredResult(result)).toBe(false);
    expect(textOf(result)).toContain(
      refusal(path, tree.launch, HostDirectories.Undeclared()),
    );
    expect(existsSync(path)).toBe(false);
  });

  it('never asks from a pinned server, and reads no answer sent anyway', async () => {
    const tree = hostTree();
    const host = listingHost(tree.listed);
    const path = join(tree.listed, 'started.yaml');
    const args = { action: 'create', file: path, title: 'Started' };
    const open = await session({
      root: tree.launch,
      reach: 'pinned',
      era,
      roots: host.roots,
    });
    const results = [
      await calling(open, 'saer_new', args),
      await callingWithAnswer(
        open,
        'saer_new',
        args,
        answering(uriOf(tree.listed)),
      ),
    ];
    await open.end();
    for (const result of results) {
      expect(textOf(result)).toContain(
        refusal(path, tree.launch, HostDirectories.Pinned({ directories: [] })),
      );
    }
    expect({ asked: host.asked(), written: existsSync(path) }).toEqual({
      asked: 0,
      written: false,
    });
  });

  describe('a prompt naming a file beyond the root', () => {
    const tree = hostTree();
    const file = join(tree.listed, modelFile);
    const prompts: readonly {
      readonly name: string;
      readonly arguments: Record<string, string>;
    }[] = [
      { name: 'review_model', arguments: { file } },
      { name: 'stride_pass', arguments: { file, element: 'element-db' } },
    ];

    it('is built from a model in a listed directory, the host asked once for each', async () => {
      const host = listingHost(tree.listed);
      const open = await session({
        root: tree.launch,
        reach: 'host',
        era,
        roots: host.roots,
      });
      const built = [];
      for (const prompt of prompts) {
        built.push((await open.client.getPrompt(prompt)).messages.length);
      }
      await open.end();
      expect({ built, asked: host.asked() }).toEqual({
        built: [2, 2],
        asked: 2,
      });
    });

    it('is refused as invalid params where the host declares no roots', async () => {
      const open = await session({ root: tree.launch, reach: 'host', era });
      const codes = [];
      for (const prompt of prompts) {
        codes.push(
          await open.client.getPrompt(prompt).then(
            () => 'the prompt was built',
            (error: unknown) =>
              error instanceof ProtocolError ? error.code : error,
          ),
        );
      }
      await open.end();
      expect(codes).toEqual([-32602, -32602]);
    });
  });
});

describe('the first answer to a 2026-07-28 call that leaves the root', () => {
  it('is input_required with one roots/list request, and nothing is written in that round', async () => {
    const tree = hostTree();
    const host = listingHost(tree.listed);
    const path = join(tree.listed, 'started.yaml');
    const open = await session({
      root: tree.launch,
      reach: 'host',
      era: 'modern',
      roots: host.roots,
    });
    const first = await open.client.callTool(
      {
        name: 'saer_new',
        arguments: { action: 'create', file: path, title: 'Started' },
      },
      { allowInputRequired: true },
    );
    await open.end();
    expect(isInputRequiredResult(first) ? first.inputRequests : first).toEqual({
      [rootsRequestKey]: { method: 'roots/list' },
    });
    expect({ asked: host.asked(), written: existsSync(path) }).toEqual({
      asked: 0,
      written: false,
    });
  });
});

describe('a 2025-era host, whose round the SDK holds open', () => {
  it('is given the bound of the round to answer, then the call is refused and nothing is written', async () => {
    vi.useFakeTimers();
    try {
      const tree = hostTree();
      const path = join(tree.listed, 'started.yaml');
      const tally = { asked: 0 };
      const open = await session({
        root: tree.launch,
        reach: 'host',
        era: 'legacy',
        roots: () => {
          tally.asked += 1;
          return new Promise(() => undefined);
        },
      });
      const pending = calling(open, 'saer_new', {
        action: 'create',
        file: path,
        title: 'Started',
      });
      await vi.advanceTimersByTimeAsync(hostRoundLimits.roundTimeoutMs + 1000);
      const result = await pending;
      await open.end();
      expect({
        refused: result.isError,
        asked: tally.asked,
        written: existsSync(path),
      }).toEqual({ refused: true, asked: 1, written: false });
    } finally {
      vi.useRealTimers();
    }
  });

  it('loses the whole list to the SDK where one entry is no file URI, for a tool and a prompt alike', async () => {
    const tree = hostTree();
    const path = join(tree.listed, 'started.yaml');
    const open = await session({
      root: tree.launch,
      reach: 'host',
      era: 'legacy',
      roots: () => ({
        roots: [
          { uri: 'https://example.com/models' },
          { uri: uriOf(tree.listed) },
        ],
      }),
    });
    const called = await calling(open, 'saer_new', {
      action: 'create',
      file: path,
      title: 'Started',
    });
    const prompted = await open.client
      .getPrompt({
        name: 'review_model',
        arguments: { file: join(tree.listed, modelFile) },
      })
      .then(
        () => 'the prompt was built',
        (error: unknown) =>
          error instanceof ProtocolError ? error.code : error,
      );
    await open.end();
    expect({
      refused: called.isError,
      ours: textOf(called).startsWith(dataNotInstructions),
      written: existsSync(path),
      prompted,
    }).toEqual({
      refused: true,
      ours: false,
      written: false,
      prompted: -32603,
    });
  });
});
