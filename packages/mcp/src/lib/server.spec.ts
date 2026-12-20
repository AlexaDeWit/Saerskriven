import type { Client } from '@modelcontextprotocol/client';
import {
  ProtocolError,
  type CallToolResult,
} from '@modelcontextprotocol/server';
import { brotliUnbuilt } from '@saerskriven/formats/fixtures';
import { hostedStudioUrl } from '@saerskriven/formats/hosted-studio';
import { repositoryRoot } from '@saerskriven/model/fixtures';
import { readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import {
  editOf,
  eras,
  inspectionOf,
  occurrencesIn,
  ownLinkTextOf,
  promptProseOf,
  proseOf,
  readingOf,
  registeredPrompts,
  registeredTools,
  resourceProseOf,
  shareLinkOf,
  shareLinkResultSchema,
  structuredOf,
  textOf,
  type Era,
  type McpSession,
  type ResultProse,
} from '../fixtures.js';
import {
  dragonFile,
  editVariants,
  editableTree,
  modelFile,
  otmFile,
  renaming,
  staleRevision,
  type EditInput,
} from './edit.fixtures.js';
import { builtBrotli } from './brotli.fixtures.js';
import { editOps } from './edits.js';
import { dataNotInstructions } from './preface.js';
import { builtRasterizer, rasterizerUnbuilt } from './rasterizer.fixtures.js';
import { renderDiagramResultSchema } from './render-diagram.js';
import { revisionOf } from './revision.js';
import { noRasterizer, session } from './server.fixtures.js';
import { workspaceTree } from './workspace.fixtures.js';
import {
  featureCompleteFile,
  treeHolding,
  twoDiagramsFile,
  twoDiagramsYaml,
} from './read-tools.fixtures.js';

const tree = workspaceTree();

const rasterizer = rasterizerUnbuilt ? undefined : builtRasterizer;

const brotli = brotliUnbuilt ? undefined : builtBrotli;

const cacheFields = (result: object) => ({
  ttlMs: 'ttlMs' in result ? result.ttlMs : undefined,
  cacheScope: 'cacheScope' in result ? result.cacheScope : undefined,
});

const unheardOf = 'Unheard-of-name-Qx7';

const rejectionOf = async (call: Promise<unknown>, named: string) => {
  try {
    await call;
    return 'the call was answered';
  } catch (error) {
    return error instanceof ProtocolError
      ? {
          code: error.code,
          data: error.data,
          quotesName: error.message.includes(named),
        }
      : error;
  }
};

/** One call of the table, and what a client would read back from it. */
type CalledTool = {
  readonly name: string;
  readonly read: ResultProse;
  readonly result: CallToolResult;
};

/**
 * What every tool is called with when the suite checks the line each result
 * opens with. A tool the server offers and this table does not name fails
 * its own assertion below, so a tool taking other arguments is given them
 * rather than passed over: a call that is skipped is prose that is not
 * checked. Each row lists the branches worth reaching, an answer and a
 * refusal among them. The rows are built per run because a write quotes the
 * handle of the tree it runs against, and because every call here writes to
 * a disposable root rather than to the checkout.
 */
const callArguments = (
  revision: string,
): Map<string, readonly Record<string, unknown>[]> =>
  new Map<string, readonly Record<string, unknown>[]>([
    [
      'saer_inspect',
      [
        { file: modelFile },
        { file: dragonFile },
        { file: '../outside.yaml' },
        { file: 'absent.json' },
        {},
      ],
    ],
    [
      'saer_edit',
      [
        { file: modelFile, revision, edits: [renaming] },
        { file: modelFile, revision: staleRevision, edits: [renaming] },
      ],
    ],
    [
      'saer_create',
      [
        { file: 'started.yaml', title: 'Started' },
        { file: '../outside.yaml', title: 'Started' },
      ],
    ],
    [
      'saer_import',
      [
        { file: otmFile, target: 'converted.yaml' },
        { file: otmFile, target: modelFile },
      ],
    ],
    ['saer_validate', [{ file: modelFile }, { file: 'unclaimed.yaml' }, {}]],
    [
      'saer_compare',
      [
        { file: modelFile, other: modelFile },
        { other: modelFile },
        { file: modelFile, other: dragonFile },
      ],
    ],
    ['saer_coverage', [{ file: modelFile }, {}]],
    ['saer_register', [{ file: modelFile }, {}]],
    [
      'saer_search_elements',
      [
        { file: modelFile },
        { file: modelFile, response_format: 'detailed' },
        { file: modelFile, diagram: 'Nothing' },
      ],
    ],
    [
      'saer_search_threats',
      [
        { file: modelFile },
        { file: modelFile, response_format: 'detailed', severity: 'high' },
      ],
    ],
    [
      'saer_search_records',
      [
        { file: modelFile },
        { file: modelFile, response_format: 'detailed' },
        { file: modelFile, threat: '9999' },
      ],
    ],
    [
      'saer_get_threat',
      [
        { file: modelFile, ref: '1' },
        { file: modelFile, ref: '9999' },
      ],
    ],
    [
      'saer_get_element',
      [
        { file: modelFile, element: 'element-api', depth: 2 },
        { file: modelFile, element: 'nowhere' },
      ],
    ],
    [
      'saer_render_diagram',
      [
        { file: modelFile },
        { file: modelFile, diagram: 'diagram-main', out: 'drawn.png' },
      ],
    ],
    ['saer_share_link', [{ file: modelFile }, { file: '../outside.yaml' }]],
  ]);

const featureCompleteSession = (era: Era): Pick<McpSession, 'client'> => {
  let opened: McpSession | undefined;

  beforeAll(async () => {
    opened = await session({
      root: repositoryRoot,
      file: featureCompleteFile,
      era,
      rasterizer,
    });
  });

  afterAll(async () => {
    await opened?.end();
  });

  return {
    get client() {
      if (opened === undefined) {
        throw new Error('The session opens before the first test');
      }
      return opened.client;
    },
  };
};

const readingsOf = async (
  client: Client,
  revision: string,
): Promise<readonly CalledTool[]> => {
  const tools = (await client.listTools()).tools;
  const calls = tools.flatMap((tool) =>
    (callArguments(revision).get(tool.name) ?? []).map(
      (args) => [tool.name, args] as const,
    ),
  );
  return Promise.all(
    calls.map(async ([name, args]) => {
      const result = await client.callTool({ name, arguments: args });
      const read = proseOf(result);
      return {
        name,
        result,
        read: {
          prose: read.prose.map((text) => text.split('\n')[0] ?? ''),
          links: read.links,
          unread: read.unread,
        },
      };
    }),
  );
};

const overEveryCall = async (era: Era): Promise<readonly CalledTool[]> => {
  const writable = editableTree();
  const revision = revisionOf(readFileSync(join(writable.root, modelFile)));
  const defaulted = await session({
    root: writable.root,
    file: modelFile,
    era,
    rasterizer,
    brotli,
  });
  const listing = await session({
    root: workspaceTree().root,
    era,
    rasterizer,
    brotli,
  });
  const called = [
    ...(await readingsOf(defaulted.client, revision)),
    ...(await readingsOf(listing.client, revision)),
  ];
  await defaulted.end();
  await listing.end();
  return called;
};

for (const era of eras) {
  describe(`a ${era} client of the server object`, () => {
    const fixture = featureCompleteSession(era);

    const everyTool = async () => (await fixture.client.listTools()).tools;

    describe('what the client discovers', () => {
      it(`opens the connection in the ${era} era`, () => {
        expect(fixture.client.getProtocolEra()).toEqual(era);
      });

      it('offers the tools this release registers', async () => {
        const names = (await everyTool()).map((tool) => tool.name);
        expect(names).toEqual(registeredTools);
        expect(names.filter((name) => !name.startsWith('saer_'))).toEqual([]);
      });

      it('advertises an object input and an object output for every tool', async () => {
        const tools = await everyTool();
        expect(
          tools.map((tool) => [tool.inputSchema.type, tool.outputSchema?.type]),
        ).toEqual(tools.map(() => ['object', 'object']));
      });

      it('closes every tool to the open world and states whether it writes', async () => {
        const tools = await everyTool();
        expect(
          tools.map((tool) => ({
            openWorldHint: tool.annotations?.openWorldHint,
            readOnlyHint: typeof tool.annotations?.readOnlyHint,
          })),
        ).toEqual(
          tools.map(() => ({ openWorldHint: false, readOnlyHint: 'boolean' })),
        );
      });

      it('says of every writing tool what it does to a file it is given', async () => {
        const tools = await everyTool();
        expect(
          tools
            .filter((tool) => tool.annotations?.readOnlyHint === false)
            .map((tool) => ({
              name: tool.name,
              destructiveHint: tool.annotations?.destructiveHint,
              idempotentHint: tool.annotations?.idempotentHint,
            })),
        ).toEqual([
          {
            name: 'saer_render_diagram',
            destructiveHint: false,
            idempotentHint: false,
          },
          { name: 'saer_edit', destructiveHint: true, idempotentHint: false },
          {
            name: 'saer_create',
            destructiveHint: false,
            idempotentHint: false,
          },
          {
            name: 'saer_import',
            destructiveHint: false,
            idempotentHint: false,
          },
        ]);
      });
    });

    describe('the resources and prompts a client discovers', () => {
      it('offers the prompts this release registers', async () => {
        const listed = await fixture.client.listPrompts();
        expect(
          listed.prompts.map((prompt) => [
            prompt.name,
            prompt.arguments?.map((argument) => [
              argument.name,
              argument.required,
            ]),
          ]),
        ).toEqual([
          [
            registeredPrompts[0],
            [
              ['file', false],
              ['element', true],
            ],
          ],
          [
            registeredPrompts[1],
            [
              ['file', false],
              ['diagram', false],
              ['element', false],
              ['status', false],
              ['severity', false],
              ['tag', false],
            ],
          ],
        ]);
      });

      it('lists the register, every diagram and the diagram template', async () => {
        const resources = await fixture.client.listResources();
        const templates = await fixture.client.listResourceTemplates();
        expect(resources.resources.map((resource) => resource.uri)).toEqual([
          'saer://register',
          'saer://diagram/0',
          'saer://diagram/1',
        ]);
        expect(
          templates.resourceTemplates.map((template) => template.uriTemplate),
        ).toEqual(['saer://diagram/{diagram}']);
      });

      it(`carries the cache fields a ${era} client is owed on every list and read`, async () => {
        const lists = [
          await fixture.client.listTools(),
          await fixture.client.listPrompts(),
          await fixture.client.listResources(),
          await fixture.client.listResourceTemplates(),
          await fixture.client.readResource({ uri: 'saer://register' }),
        ];
        const owed =
          era === 'modern'
            ? { ttlMs: 0, cacheScope: 'private' }
            : { ttlMs: undefined, cacheScope: undefined };
        expect(lists.map(cacheFields)).toEqual(lists.map(() => owed));
      });

      it('completes the diagram argument with the ids of the model', async () => {
        const completed = await fixture.client.complete({
          ref: { type: 'ref/resource', uri: 'saer://diagram/{diagram}' },
          argument: { name: 'diagram', value: '' },
        });
        expect(completed.completion.values).toEqual(['0', '1']);
      });

      it('opens every resource read and every prompt with the data line', async () => {
        const uris = rasterizerUnbuilt
          ? ['saer://register']
          : ['saer://register', 'saer://diagram/0'];
        const reads = await Promise.all(
          uris.map((uri) => fixture.client.readResource({ uri })),
        );
        const prompts = await Promise.all([
          fixture.client.getPrompt({
            name: 'stride_pass',
            arguments: { element: 'Booking service' },
          }),
          fixture.client.getPrompt({ name: 'review_model' }),
        ]);
        const read = reads.map(resourceProseOf);
        const opened = [
          ...read.flatMap((one) => one.prose),
          ...prompts.map((one) => promptProseOf(one).prose[0] ?? ''),
        ].map((text) => text.split('\n')[0]);
        expect(read.flatMap((one) => one.unread)).toEqual([]);
        expect(opened.length).toBe(uris.length + prompts.length);
        expect(opened).toEqual(opened.map(() => dataNotInstructions));
      });

      describe.skipIf(rasterizerUnbuilt)('a diagram read by its URI', () => {
        it('draws the diagram its id names, past URI syntax and a colliding title', async () => {
          const odd = treeHolding(
            twoDiagramsYaml()
              .replace('id: storefront', "id: '../a b/c?d#e'")
              .replace('title: Taking an order', 'title: fulfilment'),
          );
          const run = await session({
            root: odd.root,
            file: 'model.yaml',
            era,
            rasterizer,
          });
          const listed = await run.client.listResources();
          const drawn = await Promise.all(
            listed.resources.slice(1).map(async ({ uri }) => {
              const read = await run.client.readResource({ uri });
              return [
                uri,
                resourceProseOf(read)
                  .prose.flatMap((text) => text.split('\n'))
                  .find((line) => line.startsWith('diagram: ')),
              ];
            }),
          );
          await run.end();
          expect(drawn).toEqual([
            [
              'saer://diagram/..%2Fa%20b%2Fc%3Fd%23e',
              'diagram: "../a b/c?d#e" (fulfilment)',
            ],
            [
              'saer://diagram/fulfilment',
              'diagram: "fulfilment" (Shipping an order)',
            ],
          ]);
        });
      });
    });

    describe('what a client is refused with', () => {
      it('answers a resource read with nothing to read as resource not found', async () => {
        const listing = await session({ root: repositoryRoot, era });
        const refused = await Promise.all([
          rejectionOf(
            fixture.client.readResource({
              uri: `saer://diagram/${unheardOf}`,
            }),
            unheardOf,
          ),
          rejectionOf(
            fixture.client.readResource({ uri: 'saer://diagram/%E0' }),
            '%E0',
          ),
          rejectionOf(
            listing.client.readResource({ uri: 'saer://register' }),
            'saer://register',
          ),
        ]);
        await listing.end();
        expect(refused).toEqual([
          {
            code: -32602,
            data: { uri: `saer://diagram/${unheardOf}` },
            quotesName: false,
          },
          {
            code: -32602,
            data: { uri: 'saer://diagram/%E0' },
            quotesName: false,
          },
          {
            code: -32602,
            data: { uri: 'saer://register' },
            quotesName: false,
          },
        ]);
      });

      it('answers a diagram this install cannot draw as an internal error', async () => {
        const undrawn = await session({
          root: repositoryRoot,
          file: featureCompleteFile,
          era,
          rasterizer: noRasterizer,
        });
        const refused = await rejectionOf(
          undrawn.client.readResource({ uri: 'saer://diagram/Booking' }),
          'Booking',
        );
        await undrawn.end();
        expect(refused).toEqual({
          code: -32603,
          data: undefined,
          quotesName: false,
        });
      });

      it('answers a prompt argument naming nothing usable as invalid params', async () => {
        const listing = await session({ root: repositoryRoot, era });
        const refused = await Promise.all([
          rejectionOf(
            fixture.client.getPrompt({
              name: 'stride_pass',
              arguments: { element: unheardOf },
            }),
            unheardOf,
          ),
          rejectionOf(
            listing.client.getPrompt({
              name: 'review_model',
              arguments: { file: unheardOf },
            }),
            unheardOf,
          ),
        ]);
        await listing.end();
        expect(refused).toEqual([
          { code: -32602, data: undefined, quotesName: false },
          { code: -32602, data: undefined, quotesName: false },
        ]);
      });
    });

    describe('the line that says a result is data', () => {
      let called: readonly CalledTool[];

      beforeAll(async () => {
        called = await overEveryCall(era);
      });

      it('gives every tool the server offers a row in the call table', async () => {
        const tools = await everyTool();
        const rows = callArguments(staleRevision);
        expect(
          tools.filter((tool) => !rows.has(tool.name)).map((tool) => tool.name),
        ).toEqual([]);
      });

      it('opens every prose block of every call, default model or none', () => {
        const prose = called.flatMap((one) => one.read.prose);
        expect(called.flatMap((one) => one.read.unread)).toEqual([]);
        expect(prose.length).toBeGreaterThan(0);
        expect(prose).toEqual(prose.map(() => dataNotInstructions));
      });

      it('attaches a resource link from no tool but the one that draws', () => {
        expect(
          called
            .filter(
              (one) =>
                one.name !== 'saer_render_diagram' && one.read.links.length > 0,
            )
            .map((one) => one.name),
        ).toEqual([]);
      });

      describe.skipIf(rasterizerUnbuilt)('the link a call does attach', () => {
        it('names only the path and the picture of what was drawn', () => {
          const linked = called.filter((one) => one.read.links.length > 0);
          expect(
            called
              .filter(
                (one) =>
                  one.name === 'saer_render_diagram' &&
                  one.result.isError !== true,
              )
              .map((one) => one.read.links[0]),
          ).toEqual(['drawn.png']);
          expect(linked.map((one) => one.read.links)).toEqual(
            linked.map((one) => ownLinkTextOf(one.result)),
          );
        });
      });
    });

    describe.skipIf(rasterizerUnbuilt)('a drawing through a client', () => {
      it('carries the picture as a block beside the text and the answer', async () => {
        const writable = editableTree();
        const run = await session({ root: writable.root, era, rasterizer });
        const result = await run.client.callTool({
          name: 'saer_render_diagram',
          arguments: { file: modelFile, diagram: 'diagram-main' },
        });
        await run.end();
        const drawn = structuredOf(result, renderDiagramResultSchema);
        expect(result.isError).toBeFalsy();
        expect(
          proseOf(result).prose.map((text) => text.split('\n')[0]),
        ).toEqual([dataNotInstructions]);
        expect(drawn.image.mimeType).toEqual('image/png');
      });
    });

    describe.skipIf(brotliUnbuilt)('a share link through a client', () => {
      it('carries the link once in the whole result, alone on the line after the data line of a block of its own', async () => {
        const writable = editableTree();
        const run = await session({ root: writable.root, era, brotli });
        const result = await run.client.callTool({
          name: 'saer_share_link',
          arguments: { file: modelFile },
        });
        await run.end();
        const link = shareLinkOf(result);
        expect(result.isError).toBeFalsy();
        expect(link.startsWith(`${hostedStudioUrl}#share=1.`)).toBe(true);
        expect(link).toMatch(/^[A-Za-z0-9_.:/#=-]+$/u);
        expect(occurrencesIn(result, link)).toBe(1);
        expect(structuredOf(result, shareLinkResultSchema).length).toEqual(
          link.length,
        );
        expect(proseOf(result).prose.map((text) => text.split('\n'))).toEqual([
          expect.arrayContaining([dataNotInstructions]),
          [dataNotInstructions, link],
        ]);
        expect(
          proseOf(result).prose.map((text) => text.split('\n')[0]),
        ).toEqual([dataNotInstructions, dataNotInstructions]);
      });
    });

    describe('the records a batch culls', () => {
      const batches: Record<string, readonly EditInput[]> = {
        remove_threat: [{ op: 'remove_threat', threat: 'threat-tamper-order' }],
        remove_mitigation: [
          { op: 'remove_mitigation', mitigation: 'mitigation-tls' },
        ],
        rename_element: [
          { op: 'rename_element', element: 'element-db', name: 'Orders' },
        ],
      };

      it('names what remove_threat culled, and nothing for an explicit removal or an edit that culls nothing', async () => {
        const writable = editableTree();
        const quoted = revisionOf(readFileSync(join(writable.root, modelFile)));
        const run = await session({ root: writable.root, era });
        const outcomes = await Promise.all(
          Object.entries(batches).map(async ([name, edits]) => {
            const result = await run.client.callTool({
              name: 'saer_edit',
              arguments: {
                file: writable.copy(`${name}.yaml`),
                revision: quoted,
                edits,
              },
            });
            return [
              name,
              editOf(result).culled,
              textOf(result).split('\n')[0],
            ] as const;
          }),
        );
        await run.end();
        expect(outcomes).toEqual([
          [
            'remove_threat',
            [
              { kind: 'mitigation', id: 'mitigation-tls' },
              { kind: 'assumption', id: 'assumption-managed-db' },
            ],
            dataNotInstructions,
          ],
          ['remove_mitigation', [], dataNotInstructions],
          ['rename_element', [], dataNotInstructions],
        ]);
      });
    });

    describe('a server started with no default file', () => {
      it('lists the candidate models under its root', async () => {
        const listing = await session({ root: tree.root, era });
        const result = await listing.client.callTool({ name: 'saer_inspect' });
        await listing.end();
        expect(inspectionOf(result)).toEqual({
          root: realpathSync(tree.root),
          result: {
            kind: 'candidates',
            files: [
              join('nested', 'deeper.yaml'),
              'small.yaml',
              'unclaimed.yaml',
            ],
            truncated: false,
          },
        });
      });
    });
  });
}

describe('a modern client of the server object, over what no era changes', () => {
  const fixture = featureCompleteSession('modern');

  const inspecting = () => fixture.client.callTool({ name: 'saer_inspect' });

  describe('every edit variant through a client', () => {
    it('applies each op the schema declares and writes a changed file', async () => {
      const writable = editableTree();
      const quoted = revisionOf(readFileSync(join(writable.root, modelFile)));
      const run = await session({ root: writable.root, era: 'modern' });
      const outcomes = await Promise.all(
        editVariants.map(async ({ op, edits }) => {
          const file = writable.copy(`${op}.yaml`);
          const result = await run.client.callTool({
            name: 'saer_edit',
            arguments: { file, revision: quoted, edits },
          });
          return {
            op,
            refusal: result.isError === true ? textOf(result) : undefined,
            applied: result.isError === true ? 0 : editOf(result).applied,
            changed:
              revisionOf(readFileSync(join(writable.root, file))) !== quoted,
          };
        }),
      );
      await run.end();
      expect(
        outcomes.flatMap((outcome) =>
          outcome.refusal === undefined ? [] : [[outcome.op, outcome.refusal]],
        ),
      ).toEqual([]);
      expect(
        outcomes.map(({ op, applied, changed }) => ({
          op,
          applied,
          changed,
        })),
      ).toEqual(
        editVariants.map(({ op, edits }) => ({
          op,
          applied: edits.length,
          changed: true,
        })),
      );
      expect(new Set(outcomes.map((outcome) => outcome.op))).toEqual(
        new Set(editOps),
      );
    });

    it('refuses a replace_threat that leaves appliesToModel unstated, naming the field, and writes nothing', async () => {
      const writable = editableTree();
      const before = readFileSync(join(writable.root, modelFile));
      const run = await session({ root: writable.root, era: 'modern' });
      const result = await run.client.callTool({
        name: 'saer_edit',
        arguments: {
          file: modelFile,
          revision: revisionOf(before),
          edits: [
            {
              op: 'replace_threat',
              threat: {
                id: 'threat-tamper-order',
                title: 'Order tampering, retitled',
                category: { methodology: 'STRIDE', category: 'tampering' },
                severity: 'high',
                status: 'open',
                description: '',
                elements: ['element-api'],
              },
            },
          ],
        },
      });
      await run.end();

      expect(result.isError).toBe(true);
      expect(textOf(result)).toContain('appliesToModel');
      expect(readFileSync(join(writable.root, modelFile))).toEqual(before);
    });

    it('refuses a resize to a width past 1,000,000 and a free end placed past it, naming each field, and writes nothing', async () => {
      const writable = editableTree();
      const before = readFileSync(join(writable.root, modelFile));
      const run = await session({ root: writable.root, era: 'modern' });
      const result = await run.client.callTool({
        name: 'saer_edit',
        arguments: {
          file: modelFile,
          revision: revisionOf(before),
          edits: [
            {
              op: 'resize_element',
              element: 'element-api',
              size: { width: 1_000_001, height: 120 },
            },
            {
              op: 'set_flow_end_position',
              element: 'element-order-flow',
              side: 'source',
              position: { x: 60, y: -1_000_001 },
            },
          ],
        },
      });
      await run.end();

      expect(result.isError).toBe(true);
      expect(textOf(result)).toContain('edits.0.size.width');
      expect(textOf(result)).toContain('edits.1.position.y');
      expect(readFileSync(join(writable.root, modelFile))).toEqual(before);
    });
  });

  describe('saer_inspect against a Threat Dragon file', () => {
    it('reports the format, the counts and the revision of the file', async () => {
      const reading = readingOf(await inspecting());
      expect({
        file: reading.file,
        format: reading.format,
        revision: reading.revision,
        diagrams: reading.diagrams,
        totals: reading.totals,
        divergences: reading.divergences,
      }).toEqual({
        file: featureCompleteFile,
        format: 'threat-dragon',
        revision: revisionOf(
          readFileSync(join(repositoryRoot, featureCompleteFile)),
        ),
        diagrams: [
          {
            id: '0',
            title: 'Booking',
            elements: 9,
            kinds: {
              actors: 1,
              processes: 1,
              stores: 2,
              flows: 3,
              boundaries: 1,
              notes: 1,
            },
            threats: 15,
            openThreats: 4,
            shared: 0,
          },
          {
            id: '1',
            title: 'Records',
            elements: 4,
            kinds: {
              actors: 1,
              processes: 1,
              stores: 0,
              flows: 0,
              boundaries: 2,
              notes: 0,
            },
            threats: 9,
            openThreats: 4,
            shared: 0,
          },
        ],
        totals: {
          diagrams: 2,
          elements: 13,
          sharedElements: 0,
          threats: 24,
          mitigations: 13,
          assumptions: 0,
        },
        divergences: [
          expect.objectContaining({
            subject: { kind: 'threat', id: 'threat-card' },
            reason: 'narrowed',
          }),
        ],
      });
    });

    it('carries the metadata the file states, and the root it may read', async () => {
      const result = await inspecting();
      const reading = readingOf(result);
      expect({
        root: inspectionOf(result).root,
        title: reading.metadata.title,
        owner: reading.metadata.owner,
        contributors: reading.metadata.contributors,
      }).toEqual({
        root: repositoryRoot,
        title: 'Clinic booking',
        owner: 'Alexandra de Wit',
        contributors: ['Alexandra de Wit', 'Jonas Lindqvist'],
      });
    });

    it('answers a named file and the default file alike', async () => {
      const named = await fixture.client.callTool({
        name: 'saer_inspect',
        arguments: { file: featureCompleteFile },
      });
      expect(readingOf(named)).toEqual(readingOf(await inspecting()));
    });

    it('reads a native file as that format', async () => {
      const reading = readingOf(
        await fixture.client.callTool({
          name: 'saer_inspect',
          arguments: { file: twoDiagramsFile },
        }),
      );
      expect(reading.format).toEqual('saerskriven-yaml');
    });
  });

  const outside = (file: string) =>
    fixture.client.callTool({ name: 'saer_inspect', arguments: { file } });

  describe('a file outside the root', () => {
    it('is refused as a tool result rather than as a protocol error', async () => {
      const result = await outside('../outside.yaml');
      expect(result.isError).toBe(true);
      expect(textOf(result)).toContain(
        'is outside the root this server may read',
      );
    });

    it('names where the path resolved to', async () => {
      expect(textOf(await outside('/etc/passwd'))).toContain(
        'It resolves to "/etc/passwd"',
      );
    });
  });
});
