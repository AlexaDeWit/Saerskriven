import type { CallToolResult } from '@modelcontextprotocol/server';
import { renderWriteFailure, revisionOf, WriteFailure } from '@saerskriven/mcp';
import {
  blobsOf,
  dataNotInstructions,
  editOf,
  eras,
  type Era,
  findResultSchema,
  getResultSchema,
  imagesOf,
  mediaTypesOf,
  pngMagic,
  promptProseOf,
  proseOf,
  readingOf,
  referencingYaml,
  registeredPrompts,
  registeredTools,
  renderDiagramResultSchema,
  resourceLinksOf,
  resourceProseOf,
  structuredOf,
  textOf,
  type McpSession,
} from '@saerskriven/mcp/fixtures';
import { testDataPath } from '@saerskriven/model/fixtures';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readAnyFormat } from '@saerskriven/formats';
import { Result } from 'effect';
import { dirname, join } from 'node:path';
import { openSession, type SessionHost } from './mcp-session.fixtures.js';
import {
  ran,
  runners,
  spawnTimeout,
  titleOf,
  type Runner,
} from './runners.fixtures.js';

const dragonFile = 'test-data/threat-dragon/feature-complete.json';

const dragon = ['mcp', '--file', dragonFile];

const dragonBytes = readFileSync(
  testDataPath('threat-dragon/feature-complete.json'),
);

const retitled = 'A title written through saer_change';

const scripted = async (runner: Runner, era: Era) => {
  const root = mkdtempSync(join(tmpdir(), 'saerskriven-cli-session-'));
  try {
    writeFileSync(join(root, 'dragon.json'), dragonBytes);
    const session = await openSession(
      runner,
      ['mcp', '--root', root, '--file', 'dragon.json'],
      era,
    );
    try {
      const run = await calls(session);
      return { ...run, onDisk: readFileSync(join(root, 'dragon.json')) };
    } finally {
      await session.end();
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

const calls = async (session: McpSession) => {
  const call = (name: string, args: Record<string, unknown> = {}) =>
    session.client.callTool({ name, arguments: args });
  const inspected = await call('saer_overview');
  const drawn = await call('saer_draw', { diagram: 'Booking' });
  const searched = await call('saer_find', {
    type: 'threats',
    status: 'open',
    severity: 'high',
    response_format: 'detailed',
  });
  const found = threatsFound(searched).threats[0];
  const target = found?.id ?? '';
  const ref = String(found?.number ?? 0);
  const held = await call('saer_get', { ref, record: 'threat' });
  const threat = threatHeld(held);
  const revision = readingOf(inspected).revision;
  const edited = await call('saer_change', {
    revision,
    changes: [
      {
        op: 'put',
        record: 'threat',
        id: threat.id,
        title: retitled,
        status: 'mitigated',
      },
    ],
  });
  const stale = await call('saer_change', {
    revision,
    changes: [{ op: 'put', record: 'threat', id: target, severity: 'low' }],
  });
  const reread = await call('saer_get', { ref, record: 'threat' });
  const reinspected = await call('saer_overview');
  return {
    era: session.client.getProtocolEra(),
    results: [
      inspected,
      drawn,
      searched,
      held,
      edited,
      stale,
      reread,
      reinspected,
    ],
    inspected: readingOf(inspected),
    drawn,
    searched: threatsFound(searched),
    held: threat,
    edited,
    stale,
    reread: threatHeld(reread),
    reinspected: readingOf(reinspected),
  };
};

const threatsFound = (result: CallToolResult) => {
  const found = structuredOf(result, findResultSchema).threats;
  if (found === undefined) {
    throw new Error('the call found no threats');
  }
  return found;
};

const threatHeld = (result: CallToolResult) => {
  const held = structuredOf(result, getResultSchema).threat;
  if (held === undefined) {
    throw new Error('the call read no threat');
  }
  return held.threat;
};

const elementsFound = (result: CallToolResult) => {
  const found = structuredOf(result, findResultSchema).elements;
  if (found === undefined) {
    throw new Error('the call found no elements');
  }
  return found;
};

const scratch = (name: string): string =>
  realpathSync(mkdtempSync(join(tmpdir(), `saerskriven-cli-${name}-`)));

const hosted = () => {
  const launch = scratch('launch');
  const granted = scratch('granted');
  const answer = { roots: [{ uri: pathToFileURL(granted).href }] };
  const tally = { asked: 0 };
  const host: SessionHost = {
    cwd: launch,
    roots: () => {
      tally.asked += 1;
      return answer;
    },
  };
  return {
    host,
    answer,
    tally,
    file: join(granted, 'model.yaml'),
    remove: () => {
      for (const directory of [launch, granted]) {
        rmSync(directory, { recursive: true, force: true });
      }
    },
  };
};

for (const runner of runners) {
  const register = runner.absence === undefined ? describe : describe.skip;
  register(
    titleOf(runner, 'the scripted session against saer mcp'),
    () => {
      for (const era of eras) {
        it(`orients, draws, finds, changes a threat and reads it back in the ${era} era`, async () => {
          const run = await scripted(runner, era);
          const written = editOf(run.edited);
          const [image] = imagesOf(run.drawn);
          const drawn = structuredOf(run.drawn, renderDiagramResultSchema);
          const opening = run.results.flatMap((result) =>
            proseOf(result).prose.map((text) => text.split('\n')[0]),
          );

          expect(run.era).toEqual(era);
          expect(opening.length).toBeGreaterThanOrEqual(run.results.length);
          expect(opening).toEqual(opening.map(() => dataNotInstructions));
          expect({
            file: run.inspected.file,
            format: run.inspected.format,
            revision: run.inspected.revision,
            totals: run.inspected.totals,
          }).toEqual({
            file: 'dragon.json',
            format: 'threat-dragon',
            revision: revisionOf(dragonBytes),
            totals: {
              diagrams: 2,
              elements: 13,
              sharedElements: 0,
              threats: 24,
              mitigations: 13,
              assumptions: 0,
            },
          });
          expect(mediaTypesOf(run.drawn)).toEqual(['image/png']);
          expect(image?.bytes.subarray(0, 4)).toEqual(pngMagic);
          expect(Math.max(drawn.image.width, drawn.image.height)).toBe(1568);
          expect(run.searched.threats.length).toBeGreaterThan(0);
          expect(run.searched.response_format).toEqual('detailed');
          expect(
            run.searched.threats.map((row) => [row.status, row.severity]),
          ).toEqual(run.searched.threats.map(() => ['open', 'high']));
          expect(run.edited.isError).toBeFalsy();
          expect({
            file: written.file,
            format: written.format,
            applied: written.applied,
            revision: written.revision,
          }).toEqual({
            file: 'dragon.json',
            format: 'threat-dragon',
            applied: 1,
            revision: revisionOf(run.onDisk),
          });
          expect(run.stale.isError).toBe(true);
          expect(textOf(run.stale)).toContain(
            renderWriteFailure(
              WriteFailure.StaleRevision({
                file: 'dragon.json',
                quoted: run.inspected.revision,
                found: written.revision,
              }),
            ).join('\n'),
          );
          expect(run.reread).toEqual({
            ...run.held,
            title: retitled,
            status: 'mitigated',
          });
          expect({
            revision: run.reinspected.revision,
            totals: run.reinspected.totals,
          }).toEqual({
            revision: written.revision,
            totals: run.inspected.totals,
          });
        });
      }
    },
    spawnTimeout,
  );
  register(
    titleOf(runner, 'a client against saer mcp'),
    () => {
      it(
        'creates, reads, patches and clears security properties through the transport',
        async () => {
          const root = mkdtempSync(
            join(tmpdir(), 'saerskriven-mcp-properties-'),
          );
          const file = 'model.yaml';
          const session = await openSession(
            runner,
            ['mcp', '--root', root],
            'modern',
          );
          try {
            const created = await session.client.callTool({
              name: 'saer_new',
              arguments: {
                action: 'create',
                file,
                title: 'Security properties',
              },
            });
            expect(created.isError).toBeFalsy();
            const revision = readingOf(
              await session.client.callTool({
                name: 'saer_overview',
                arguments: { file },
              }),
            ).revision;
            const added = await session.client.callTool({
              name: 'saer_change',
              arguments: {
                file,
                revision,
                changes: [
                  {
                    op: 'put',
                    record: 'diagram',
                    id: 'diagram',
                    title: 'System',
                  },
                  {
                    op: 'put',
                    record: 'element',
                    diagram: 'diagram',
                    kind: 'actor',
                    id: 'caller',
                    name: 'Caller',
                    placement: 'auto',
                    providesAuthentication: false,
                  },
                  {
                    op: 'put',
                    record: 'element',
                    diagram: 'diagram',
                    kind: 'trust-boundary',
                    id: 'boundary',
                    name: 'Boundary',
                    shape: {
                      kind: 'box',
                      position: { x: 0, y: 0 },
                      size: { width: 200, height: 200 },
                    },
                    containedElements: ['caller'],
                    crossingFlows: [],
                  },
                  {
                    op: 'put',
                    record: 'element',
                    diagram: 'diagram',
                    kind: 'flow',
                    id: 'flow',
                    name: 'Traffic',
                    source: { kind: 'attached', element: 'caller' },
                    target: { kind: 'free', position: { x: 300, y: 100 } },
                    bidirectional: true,
                    protocol: '',
                    isEncrypted: false,
                    trustBoundaryIds: ['boundary'],
                  },
                ],
              },
            });
            expect(added.isError).toBeFalsy();
            const found = await session.client.callTool({
              name: 'saer_find',
              arguments: {
                type: 'elements',
                file,
                element: 'flow',
                response_format: 'detailed',
              },
            });
            expect(elementsFound(found).elements).toMatchObject([
              {
                id: 'flow',
                protocol: '',
                isEncrypted: false,
                bidirectional: true,
                trustBoundaryIds: ['boundary'],
              },
            ]);
            expect(textOf(found)).toContain('isEncrypted: false');
            const changed = await session.client.callTool({
              name: 'saer_change',
              arguments: {
                file,
                revision: editOf(added).revision,
                changes: [
                  {
                    op: 'put',
                    record: 'element',
                    id: 'flow',
                    protocol: 'HTTPS',
                    unset: ['isEncrypted'],
                  },
                ],
              },
            });
            expect(changed.isError).toBeFalsy();
            const saved = readFileSync(join(root, file), 'utf8');
            const model = Result.getOrThrow(readAnyFormat(saved)).model;
            const flow = model.elements.find(
              (element) => element.id === 'flow',
            );
            expect(flow).toMatchObject({
              protocol: 'HTTPS',
              bidirectional: true,
              trustBoundaryIds: ['boundary'],
            });
            expect(flow).not.toHaveProperty('isEncrypted');
            const reread = await session.client.callTool({
              name: 'saer_find',
              arguments: {
                type: 'elements',
                file,
                element: 'flow',
                response_format: 'detailed',
              },
            });
            expect(elementsFound(reread).elements[0]).toMatchObject({
              protocol: 'HTTPS',
            });
            expect(elementsFound(reread).elements[0]).not.toHaveProperty(
              'isEncrypted',
            );
          } finally {
            await session.end();
            rmSync(root, { recursive: true, force: true });
          }
        },
        spawnTimeout,
      );

      for (const era of eras) {
        it(`completes discovery and lists the registered tools in the ${era} era`, async () => {
          const session = await openSession(runner, dragon, era);
          const listed = await session.client.listTools();
          const negotiated = session.client.getProtocolEra();
          await session.end();
          expect(negotiated).toEqual(era);
          expect(listed.tools.map((tool) => tool.name)).toEqual(
            registeredTools,
          );
        });
      }

      it('refuses to draw over a file the root already holds', async () => {
        const root = mkdtempSync(join(tmpdir(), 'saerskriven-cli-taken-'));
        writeFileSync(join(root, 'model.yaml'), referencingYaml('element-1'));
        writeFileSync(join(root, 'taken.png'), 'not a picture');
        const session = await openSession(
          runner,
          ['mcp', '--root', root, '--file', 'model.yaml'],
          'modern',
        );
        try {
          const result = await session.client.callTool({
            name: 'saer_draw',
            arguments: { out: 'taken.png' },
          });
          expect(result.isError).toBe(true);
          expect(resourceLinksOf(result)).toEqual([]);
          expect(textOf(result)).toContain('is already there');
          expect(readFileSync(join(root, 'taken.png'), 'utf8')).toEqual(
            'not a picture',
          );
        } finally {
          await session.end();
          rmSync(root, { recursive: true, force: true });
        }
      });

      it('refuses a file outside the root as a tool result', async () => {
        const session = await openSession(
          runner,
          ['mcp', '--root', 'test-data'],
          'modern',
        );
        const result = await session.client.callTool({
          name: 'saer_overview',
          arguments: { file: '../package.json' },
        });
        await session.end();
        expect(result.isError).toBe(true);
        expect(textOf(result)).toContain(
          'is outside the root this server may read',
        );
      });
    },
    spawnTimeout,
  );
  register(
    titleOf(runner, 'the resources and prompts of saer mcp'),
    () => {
      for (const era of eras) {
        it(`reads the register and a diagram, completes it, and renders both prompts in the ${era} era`, async () => {
          const session = await openSession(runner, dragon, era);
          try {
            const listed = await session.client.listResources();
            const registerRead = await session.client.readResource({
              uri: 'saer://register',
            });
            const diagram = await session.client.readResource({
              uri: 'saer://diagram/0',
            });
            const completed = await session.client.complete({
              ref: { type: 'ref/resource', uri: 'saer://diagram/{diagram}' },
              argument: { name: 'diagram', value: '' },
            });
            const prompts = await session.client.listPrompts();
            const stride = await session.client.getPrompt({
              name: 'stride_pass',
              arguments: { element: 'Booking service' },
            });
            const review = await session.client.getPrompt({
              name: 'review_model',
            });
            const [image] = blobsOf(diagram);
            const opening = [
              ...resourceProseOf(registerRead).prose,
              ...resourceProseOf(diagram).prose,
              promptProseOf(stride).prose[0] ?? '',
              promptProseOf(review).prose[0] ?? '',
            ].map((text) => text.split('\n')[0]);

            expect(session.client.getProtocolEra()).toEqual(era);
            expect(listed.resources.map((resource) => resource.uri)).toEqual([
              'saer://register',
              'saer://diagram/0',
              'saer://diagram/1',
            ]);
            expect({
              ttlMs: listed.ttlMs,
              cacheScope: listed.cacheScope,
            }).toEqual(
              era === 'modern'
                ? { ttlMs: 0, cacheScope: 'private' }
                : { ttlMs: undefined, cacheScope: undefined },
            );
            expect(opening).toEqual(opening.map(() => dataNotInstructions));
            expect(opening.length).toBe(4);
            expect(resourceProseOf(registerRead).prose[0]).toContain(
              '# Clinic booking threat register',
            );
            expect(image?.mimeType).toEqual('image/png');
            expect(image?.bytes.subarray(0, 4)).toEqual(pngMagic);
            expect(completed.completion.values).toEqual(['0', '1']);
            expect(prompts.prompts.map((prompt) => prompt.name)).toEqual(
              registeredPrompts,
            );
            expect([stride.messages.length, review.messages.length]).toEqual([
              2, 2,
            ]);
          } finally {
            await session.end();
          }
        });
      }
    },
    spawnTimeout,
  );
  register(
    titleOf(runner, 'the directories saer mcp reads beyond its root'),
    () => {
      for (const era of eras) {
        it(`follows the host where no --root is given, in the ${era} era`, async () => {
          const { host, tally, file, remove } = hosted();
          const session = await openSession(runner, ['mcp'], era, host);
          try {
            const created = await session.client.callTool({
              name: 'saer_new',
              arguments: { action: 'create', file, title: 'Granted' },
            });
            const reading = readingOf(
              await session.client.callTool({
                name: 'saer_overview',
                arguments: { file },
              }),
            );
            expect(created.isError).toBeFalsy();
            expect({
              era: session.client.getProtocolEra(),
              file: reading.file,
              revision: reading.revision,
              asked: tally.asked,
            }).toEqual({
              era,
              file,
              revision: revisionOf(readFileSync(file)),
              asked: 2,
            });
          } finally {
            await session.end();
            remove();
          }
        });
      }

      it('reads every directory --root names, and asks the host for none', async () => {
        const { host, tally, file, remove } = hosted();
        const session = await openSession(
          runner,
          ['mcp', '--root', host.cwd, '--root', dirname(file)],
          'modern',
          host,
        );
        try {
          const created = await session.client.callTool({
            name: 'saer_new',
            arguments: { action: 'create', file, title: 'Configured' },
          });
          expect({
            refused: created.isError ?? false,
            asked: tally.asked,
            written: existsSync(file),
          }).toEqual({ refused: false, asked: 0, written: true });
        } finally {
          await session.end();
          remove();
        }
      });

      it('never asks the host where --root is given, and reads no answer sent anyway', async () => {
        const { host, answer, tally, file, remove } = hosted();
        const session = await openSession(
          runner,
          ['mcp', '--root', host.cwd],
          'modern',
          host,
        );
        const call = {
          name: 'saer_new',
          arguments: { action: 'create', file, title: 'x' },
        };
        try {
          const results = [
            await session.client.callTool(call),
            await session.client.request({
              method: 'tools/call',
              params: { ...call, inputResponses: { roots: answer } },
            }),
          ];
          expect(results.map((result) => result.isError)).toEqual([true, true]);
          expect({ asked: tally.asked, written: existsSync(file) }).toEqual({
            asked: 0,
            written: false,
          });
        } finally {
          await session.end();
          remove();
        }
      });
    },
    spawnTimeout,
  );
  register(
    titleOf(runner, 'saer mcp as a process'),
    () => {
      it('leaves standard output to the protocol and exits on end of input', () => {
        const session = ran(runner, ['mcp']);
        expect({
          code: session.code,
          out: session.out.toString('utf8'),
          err: session.err.toString('utf8'),
        }).toEqual({ code: 0, out: '', err: '' });
      });

      it('refuses --http as a flag it does not know, serving nothing', () => {
        const refused = ran(runner, ['mcp', '--http']);
        expect({
          code: refused.code,
          out: refused.out.toString('utf8'),
          refusal: refused.err.toString('utf8').split('\n')[0],
        }).toEqual({
          code: 2,
          out: '',
          refusal: "error: unknown option '--http'",
        });
      });
    },
    spawnTimeout,
  );
}
