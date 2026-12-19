import { readAnyFormat, saerskrivenYamlCodec } from '@saerskriven/formats';
import { brotliUnbuilt } from '@saerskriven/formats/fixtures';
import type { Model } from '@saerskriven/model';
import { Result } from 'effect';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  type McpSession,
  promptProseOf,
  proseOf,
  resourceProseOf,
} from '../fixtures.js';
import { readBudget } from './budget.js';
import { builtBrotli } from './brotli.fixtures.js';
import { coverageSections } from './coverage.js';
import { largeModel } from './large-model.fixtures.js';
import { builtRasterizer, rasterizerUnbuilt } from './rasterizer.fixtures.js';
import { readNamed } from './reading.js';
import { session } from './server.fixtures.js';
import { openWorkspace, type ModelWorkspace } from './workspace.js';

const systems = 32;

const bytesOf = (texts: readonly string[]): number =>
  new TextEncoder().encode(texts.join('\n')).length;

const outsideTheBudget: Readonly<Record<string, string>> = {
  saer_share_link:
    'its answer is the link the caller asked for, which grows with the model by design',
};

const toolCalls: readonly (readonly [string, Record<string, unknown>])[] = [
  ['saer_inspect', {}],
  ['saer_validate', {}],
  ['saer_compare', { other: 'other.yaml' }],
  ['saer_coverage', {}],
  ...coverageSections.map((section) => ['saer_coverage', { section }] as const),
  ['saer_register', {}],
  ['saer_search_elements', {}],
  ['saer_search_elements', { response_format: 'detailed' }],
  ['saer_search_threats', {}],
  ['saer_search_threats', { response_format: 'detailed' }],
  ['saer_search_records', {}],
  ['saer_search_records', { response_format: 'detailed' }],
  ['saer_get_threat', { ref: '1' }],
  ['saer_inspect', { diagram: 'read-and-render-s0' }],
  ['saer_get_element', { element: 'el-read-s0', depth: 2 }],
  ['saer_get_element', { element: 'tb-saerskriven-s0' }],
  ['saer_get_element', { element: 'fl-open-s0' }],
];

const model = largeModel(systems);

const modelYaml = saerskrivenYamlCodec.write(model).output;

const otherYaml = saerskrivenYamlCodec.write({
  ...model,
  threats: model.threats.map((threat) => ({
    ...threat,
    title: `${threat.title}, retitled`,
  })),
}).output;

const busiest = model.elements
  .filter((element) => element.kind === 'process')
  .map((element) => ({
    id: element.id,
    flows: model.elements.filter(
      (flow) =>
        flow.kind === 'flow' &&
        [flow.source, flow.target].some(
          (end) => end.kind === 'attached' && end.element === element.id,
        ),
    ).length,
  }))
  .reduce((most, one) => (one.flows > most.flows ? one : most)).id;

const promptCalls: Readonly<Record<string, Record<string, string>>> = {
  stride_pass: { element: busiest },
  review_model: {},
};

describe(`every read of a model of ${String(systems)} systems`, () => {
  let fixture: McpSession;
  let workspace: ModelWorkspace;
  let firstParse: Model;

  beforeAll(async () => {
    const root = mkdtempSync(join(tmpdir(), 'saerskriven-mcp-budget-'));
    writeFileSync(join(root, 'model.yaml'), modelYaml);
    workspace = Result.getOrThrow(openWorkspace({ root, file: 'model.yaml' }));
    writeFileSync(join(root, 'other.yaml'), otherYaml);
    fixture = await session({
      root,
      file: 'model.yaml',
      era: 'modern',
      rasterizer: rasterizerUnbuilt ? undefined : builtRasterizer,
      brotli: brotliUnbuilt ? undefined : builtBrotli,
    });
    firstParse = Result.getOrThrow(readNamed(workspace, undefined)).model;
  }, 120_000);

  afterAll(async () => {
    await fixture.end();
  });

  it('calls every read tool the server lists, or names why it does not', async () => {
    const { tools } = await fixture.client.listTools();
    const reads = tools
      .filter((tool) => tool.annotations?.readOnlyHint === true)
      .map((tool) => tool.name);
    expect(
      reads.filter(
        (name) =>
          !toolCalls.some(([called]) => called === name) &&
          outsideTheBudget[name] === undefined,
      ),
    ).toEqual([]);
  });

  it.each(toolCalls)(
    'answers %s %j within the read budget',
    async (name, args) => {
      const result = await fixture.client.callTool({ name, arguments: args });
      expect(result.isError ?? false).toBe(false);
      expect(bytesOf(proseOf(result).prose)).toBeLessThanOrEqual(readBudget);
    },
    60_000,
  );

  it('reads every text resource the server lists within the read budget', async () => {
    const { resources } = await fixture.client.listResources();
    const { resourceTemplates } = await fixture.client.listResourceTemplates();
    expect(
      [...resources, ...resourceTemplates]
        .filter(({ mimeType }) => !(mimeType ?? '').startsWith('image/'))
        .map((listed) => ('uri' in listed ? listed.uri : listed.uriTemplate)),
    ).toEqual(['saer://register']);
    const read = await fixture.client.readResource({ uri: 'saer://register' });
    expect(bytesOf(resourceProseOf(read).prose)).toBeLessThanOrEqual(
      readBudget,
    );
  }, 60_000);

  it('builds every prompt the server lists within the read budget', async () => {
    const { prompts } = await fixture.client.listPrompts();
    expect(prompts.map(({ name }) => name)).toEqual(Object.keys(promptCalls));
    for (const [name, args] of Object.entries(promptCalls)) {
      const prompt = await fixture.client.getPrompt({ name, arguments: args });
      expect(bytesOf(promptProseOf(prompt).prose)).toBeLessThanOrEqual(
        readBudget,
      );
    }
  }, 120_000);

  // Every call above, and the readers below that the budget leaves out,
  // share one parse of each file. A call that changed the model it was handed
  // would change what the next call reads.
  it('leaves the parse every read shared as a fresh read of the file', async () => {
    // A session without the rasterizer draws nothing, and its diagram
    // resource throws, as `server.spec.ts` skips it.
    if (!rasterizerUnbuilt) {
      await fixture.client.callTool({
        name: 'saer_render_diagram',
        arguments: { diagram: 'read-and-render-s0' },
      });
      await fixture.client.readResource({
        uri: 'saer://diagram/read-and-render-s0',
      });
    }
    for (const args of [{}, { diagram: 'read-and-render-s0' }]) {
      await fixture.client.callTool({
        name: 'saer_share_link',
        arguments: args,
      });
    }
    for (const [file, yaml] of [
      ['model.yaml', modelYaml],
      ['other.yaml', otherYaml],
    ] as const) {
      const shared = Result.getOrThrow(readNamed(workspace, file));
      const fresh = Result.getOrThrow(readAnyFormat(yaml));
      expect(shared.model).toStrictEqual(fresh.model);
      expect(shared.divergences).toStrictEqual(fresh.divergences);
    }
    expect(Result.getOrThrow(readNamed(workspace, undefined)).model).toBe(
      firstParse,
    );
  }, 60_000);
});
