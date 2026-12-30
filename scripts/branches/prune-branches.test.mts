import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  linkTools,
  temporaryWorkspace,
  workflow,
  workspaceRoot,
} from '../tools.fixtures.mts';

// Answers as the REST API does, from the world file. `breaks` names the query
// to fail after its answer is written, and `moves` a branch that takes a push
// once it has been judged.
const fakeGh = `#!/usr/bin/env node
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const args = process.argv.slice(2);
if (args.slice(0, 3).join(' ') !== 'api -X GET') throw new Error('unexpected: ' + args.join(' '));
const world = JSON.parse(readFileSync(process.env.PRUNE_TEST_WORLD, 'utf8'));
const path = args[3].replace('repos/owner/repo/', '');
const { head, base, ref, state = 'open' } = Object.fromEntries(
  args.flatMap((arg, index) => {
    if (args[index - 1] !== '-f') return [];
    const split = arg.indexOf('=');
    return [[arg.slice(0, split), arg.slice(split + 1)]];
  }),
);
if (path !== 'activity' && !args.includes('--paginate')) throw new Error(path + ' is not paginated');
const answers = {
  branches: () => world.branches,
  pulls: () => world.pulls.filter((pull) =>
    (head === undefined || head === 'owner:' + pull.head.ref) &&
    (base === undefined || base === pull.base.ref) &&
    (state === 'all' || state === pull.state)),
  activity: () => world.pushes.filter((push) => push.ref === ref),
};
const input = JSON.stringify(answers[path]());
process.stdout.write(execFileSync('jq', ['-c', args[args.indexOf('--jq') + 1]], { input }));
if (path === 'activity' && ref === 'refs/heads/' + world.moves)
  execFileSync('git', ['--git-dir', world.remote, 'update-ref', ref, 'refs/heads/main']);
const query = path + (head === undefined ? '' : ':head') + (base === undefined ? '' : ':base');
if (query === world.breaks) process.exit(1);
`;

const elsewhere = '0'.repeat(40);

type Pull = Readonly<{
  number: number;
  state: 'open' | 'closed' | 'merged';
  base?: string;
  sha?: string | null;
  fork?: boolean;
}>;
type Branch = Readonly<{
  name: string;
  /** Days since the last push. */
  idle?: number;
  protected?: boolean;
  pulls?: readonly Pull[];
  /** What GitHub reports as the last push, when it is not this commit. */
  lastPush?: string | null;
}>;
type Fault = Readonly<{
  /** A query that fails part way through. */
  breaks?: string;
  /** A branch that takes a push during the run. */
  moves?: string;
  /** What the branch list becomes. */
  list?: (branches: readonly object[]) => readonly object[];
  /** The repository variable that turns deletion on. */
  variable?: string;
}>;

const prune = (
  branches: readonly Branch[],
  { breaks, moves, list = (all) => all, variable = 'true' }: Fault = {},
) => {
  const directory = temporaryWorkspace();
  const bin = join(directory, 'bin');
  mkdirSync(bin);
  linkTools(bin, ['bash', 'cat', 'git', 'jq', 'sort']);
  writeFileSync(join(bin, 'gh'), fakeGh, { mode: 0o755 });
  const remote = join(directory, 'host/owner/repo.git');
  const git = (...args: readonly string[]): string =>
    execFileSync('git', ['--git-dir', remote, ...args], {
      encoding: 'utf8',
      env: {
        PATH: process.env['PATH'],
        GIT_CONFIG_GLOBAL: '/dev/null',
        GIT_CONFIG_SYSTEM: '/dev/null',
        GIT_AUTHOR_NAME: 'test',
        GIT_AUTHOR_EMAIL: 'test@example.com',
        GIT_COMMITTER_NAME: 'test',
        GIT_COMMITTER_EMAIL: 'test@example.com',
      },
    }).trim();
  execFileSync('git', ['init', '--quiet', '--bare', remote]);
  const tree = git('hash-object', '-t', 'tree', '-w', '/dev/null');

  const placed = [{ name: 'main', protected: true }, ...branches].map(
    (branch: Branch) => {
      const sha = git('commit-tree', tree, '-m', branch.name);
      git('update-ref', `refs/heads/${branch.name}`, sha);
      return { branch, sha };
    },
  );
  const world = {
    remote,
    breaks,
    moves,
    branches: list(
      placed.map(({ branch, sha }) => ({
        name: branch.name,
        commit: { sha },
        protected: branch.protected ?? false,
      })),
    ),
    pulls: placed.flatMap(({ branch, sha }) =>
      (branch.pulls ?? []).map((pull) => ({
        number: pull.number,
        state: pull.state === 'open' ? 'open' : 'closed',
        merged_at: pull.state === 'merged' ? '2026-01-01T00:00:00Z' : null,
        head: {
          ref: branch.name,
          sha: pull.sha === undefined ? sha : pull.sha,
          repo: { id: pull.fork ? 2 : 1 },
        },
        base: { ref: pull.base ?? 'main', repo: { id: 1 } },
      })),
    ),
    pushes: placed.flatMap(({ branch, sha }) =>
      branch.lastPush === null
        ? []
        : [
            {
              ref: `refs/heads/${branch.name}`,
              after: branch.lastPush ?? sha,
              timestamp: new Date(Date.now() - (branch.idle ?? 90) * 86_400_000)
                .toISOString()
                .replace(/\.\d+/u, ''),
            },
          ],
    ),
  };
  writeFileSync(join(directory, 'world.json'), JSON.stringify(world));
  const summary = join(directory, 'summary.md');
  writeFileSync(summary, '');
  const result = spawnSync(
    'bash',
    [join(workspaceRoot, 'scripts/branches/prune-branches.sh')],
    {
      cwd: remote,
      encoding: 'utf8',
      env: {
        PATH: bin,
        REPO: 'owner/repo',
        DELETE_FINISHED_BRANCHES: variable,
        GITHUB_SERVER_URL: `file://${join(directory, 'host')}`,
        GITHUB_STEP_SUMMARY: summary,
        PRUNE_TEST_WORLD: join(directory, 'world.json'),
      },
    },
  );
  const left = git('for-each-ref', '--format=%(refname:lstrip=2)').split('\n');
  const verdicts = new Map(
    result.stdout.split('\n').flatMap((line) => {
      const [, verdict, sha, name, reason] =
        /^(keep|undecided|would delete|deleted) +([0-9a-f]{40}) {2}(\S+) {2}\((.*)\)$/u.exec(
          line,
        ) ?? [];
      const known = placed.find(({ branch }) => branch.name === name);
      return name !== undefined && known?.sha === sha
        ? [[name, { verdict, reason }] as const]
        : [];
    }),
  );
  return { result, left, verdicts, summary: readFileSync(summary, 'utf8') };
};

// Legal as a branch name, and never to be evaluated by a shell.
const hostile = 'experiment/$(touch${IFS}pwned)`id`&base=x';
const merged = (number: number, rest: Partial<Pull> = {}): Pull => ({
  number,
  state: 'merged',
  ...rest,
});
const never = { verdict: 'keep', reason: 'never pruned' };
const cases: readonly (Branch &
  Readonly<{ rule: string; verdict: string; reason: string }>)[] = [
  {
    rule: 'merged, and on the merged commit',
    name: 'fix/merged',
    idle: 0,
    pulls: [merged(10)],
    verdict: 'deleted',
    reason: '#10 merged this commit',
  },
  {
    rule: 'moved since its merge',
    name: 'fix/moved',
    pulls: [merged(11, { sha: elsewhere })],
    verdict: 'undecided',
    reason: '#11 merged, but not this commit into main',
  },
  {
    rule: 'merged into another branch',
    name: 'fix/stacked',
    pulls: [merged(12, { base: 'fix/moved' })],
    verdict: 'undecided',
    reason: '#12 merged, but not this commit into main',
  },
  {
    rule: 'a reused name with an open request',
    name: 'fix/reused',
    pulls: [merged(13), { number: 14, state: 'open' }],
    verdict: 'keep',
    reason: '#14 is open',
  },
  {
    rule: 'a later request merged this commit',
    name: 'fix/retried',
    pulls: [merged(15, { sha: elsewhere }), merged(16)],
    verdict: 'deleted',
    reason: '#16 merged this commit',
  },
  {
    rule: 'the target of an open request',
    name: 'fix/base',
    pulls: [merged(17)],
    verdict: 'keep',
    reason: '#18 targets it',
  },
  {
    rule: 'the request that targets it',
    name: 'fix/top',
    pulls: [{ number: 18, state: 'open', base: 'fix/base' }],
    verdict: 'keep',
    reason: '#18 is open',
  },
  {
    rule: 'closed without a merge, even beside one that merged',
    name: 'fix/rejected',
    pulls: [{ number: 19, state: 'closed' }, merged(20)],
    verdict: 'undecided',
    reason: '#19 was closed without a merge',
  },
  {
    rule: "a fork's branch of the same name",
    name: 'fix/namesake',
    pulls: [merged(21, { fork: true })],
    verdict: 'undecided',
    reason: 'no pull request',
  },
  {
    rule: 'any other name without a request',
    name: 'chore-none',
    verdict: 'undecided',
    reason: 'no pull request',
  },
  {
    rule: 'a throwaway idle past the limit',
    name: 'experiment/old',
    idle: 15,
    verdict: 'deleted',
    reason: 'throwaway, last pushed 15 days ago',
  },
  {
    rule: 'a throwaway on day 14',
    name: 'probe/old',
    idle: 14,
    verdict: 'deleted',
    reason: 'throwaway, last pushed 14 days ago',
  },
  {
    rule: 'the third throwaway prefix',
    name: 'check/old',
    verdict: 'deleted',
    reason: 'throwaway, last pushed 90 days ago',
  },
  {
    rule: 'a throwaway pushed on day 13',
    name: 'experiment/new',
    idle: 13,
    verdict: 'keep',
    reason: 'throwaway, pushed in the last 14 days',
  },
  {
    rule: 'a throwaway with an open request',
    name: 'experiment/open',
    pulls: [{ number: 22, state: 'open' }],
    verdict: 'keep',
    reason: '#22 is open',
  },
  {
    rule: 'a throwaway closed without a merge',
    name: 'experiment/rejected',
    pulls: [{ number: 23, state: 'closed' }],
    verdict: 'undecided',
    reason: '#23 was closed without a merge',
  },
  {
    rule: 'a throwaway with no known push',
    name: 'experiment/unpushed',
    lastPush: null,
    verdict: 'undecided',
    reason: 'its last push is unknown',
  },
  {
    rule: 'a throwaway whose last push is another commit',
    name: 'experiment/skewed',
    lastPush: elsewhere,
    verdict: 'undecided',
    reason: 'its last push is unknown',
  },
  {
    rule: 'a prefix that only resembles a throwaway',
    name: 'experiments/old',
    verdict: 'undecided',
    reason: 'no pull request',
  },
  {
    rule: 'keep/, even merged',
    name: 'keep/paused',
    pulls: [merged(24)],
    ...never,
  },
  {
    rule: 'renovate/, even merged',
    name: 'renovate/lib',
    pulls: [merged(25)],
    ...never,
  },
  {
    rule: 'protected, even merged',
    name: 'release/1',
    protected: true,
    pulls: [merged(26)],
    ...never,
  },
  {
    rule: 'a name a shell would evaluate',
    name: hostile,
    verdict: 'deleted',
    reason: 'throwaway, last pushed 90 days ago',
  },
];

void test('each branch gets its verdict, and exactly the finished ones are deleted', () => {
  const { result, left, verdicts, summary } = prune(cases);
  assert.equal(result.status, 0, result.stderr);
  for (const { rule, name, verdict, reason } of cases)
    assert.deepEqual(verdicts.get(name), { verdict, reason }, rule);
  assert.deepEqual(verdicts.get('main'), never);
  assert.deepEqual(
    left.toSorted(),
    [
      'main',
      ...cases
        .filter(({ verdict }) => verdict !== 'deleted')
        .map(({ name }) => name),
    ].toSorted(),
  );
  assert.equal(summary.match(/^```/gmu)?.length, 2);
  for (const name of verdicts.keys())
    assert.ok(summary.includes(`  ${name}  `));
});

const idle: Branch = { name: 'experiment/old' };

void test('without the repository variable set to true, a run only lists', () => {
  const { result, left, verdicts } = prune(cases, { variable: '' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(left.length, cases.length + 1);
  for (const { name, verdict, reason } of cases)
    assert.deepEqual(verdicts.get(name), {
      verdict: verdict === 'deleted' ? 'would delete' : verdict,
      reason,
    });
  for (const variable of ['false', 'yes'])
    assert.deepEqual(prune([idle], { variable }).left, [idle.name, 'main']);
});

void test('a failed answer about a branch keeps it and fails the run', () => {
  for (const breaks of ['pulls:head', 'pulls:base', 'activity']) {
    const { result, left, verdicts } = prune([idle], { breaks });
    assert.equal(result.status, 1);
    assert.deepEqual(left, [idle.name, 'main']);
    assert.equal(verdicts.get(idle.name)?.verdict, 'undecided');
  }
});

void test('an incomplete pull request keeps its branch', () => {
  const { left, verdicts } = prune([
    { name: 'fix/merged', pulls: [merged(10, { sha: null })] },
  ]);
  assert.deepEqual(left, ['fix/merged', 'main']);
  assert.equal(verdicts.get('fix/merged')?.verdict, 'undecided');
});

void test('a branch pushed to after it was judged stays', () => {
  const { result, left, verdicts } = prune([idle], { moves: idle.name });
  assert.equal(result.status, 1);
  assert.deepEqual(left, [idle.name, 'main']);
  assert.equal(verdicts.get(idle.name)?.verdict, 'undecided');
});

void test('an incomplete branch list stops the run before any delete', () => {
  const faults: readonly Fault[] = [
    { breaks: 'branches' },
    { list: () => [] },
    { list: (branches) => branches.slice(1) },
    {
      list: (branches) =>
        branches.map((branch) => ({ ...branch, protected: undefined })),
    },
  ];
  for (const fault of faults) {
    const { result, left, verdicts } = prune([idle], fault);
    assert.equal(result.status, 1);
    assert.deepEqual(left, [idle.name, 'main']);
    assert.equal(verdicts.size, 0);
  }
});

void test('the workflow runs main alone, with no permission beyond the prune', () => {
  const cleanup = workflow('branch-cleanup.yml');
  assert.deepEqual(Object.keys(cleanup.on).toSorted(), [
    'schedule',
    'workflow_dispatch',
  ]);
  assert.deepEqual(cleanup.permissions, {});
  const { prune: job, ...others } = cleanup.jobs;
  assert.deepEqual(others, {});
  assert.equal(job?.if, "github.ref == 'refs/heads/main'");
  assert.deepEqual(job?.permissions, {
    contents: 'write',
    'pull-requests': 'read',
  });
  assert.equal(
    job?.steps?.at(-1)?.env?.['DELETE_FINISHED_BRANCHES'],
    '${{ vars.DELETE_FINISHED_BRANCHES }}',
  );
});
