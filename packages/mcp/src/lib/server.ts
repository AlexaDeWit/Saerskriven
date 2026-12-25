import {
  McpServer,
  ProtocolError,
  ProtocolErrorCode,
  ResourceNotFoundError,
  ResourceTemplate,
  type CacheHint,
  type CallToolResult,
  type GetPromptResult,
  type InputRequiredResult,
  type ReadResourceResult,
  type ServerContext,
} from '@modelcontextprotocol/server';
import { Result } from 'effect';
import {
  changeHelp,
  changeHelpArgumentsSchema,
  changeHelpDescription,
  changeHelpResultSchema,
  changeDescription,
  renderChangeHelp,
} from './change-help.js';
import {
  changeArgumentsSchema,
  changeModel,
  editOutputSchema,
  renderEdit,
} from './edit.js';
import {
  find,
  findArgumentsSchema,
  findDescription,
  findResultSchema,
  renderFind,
} from './find.js';
import {
  get,
  getArgumentsSchema,
  getDescription,
  getResultSchema,
  renderGet,
} from './get.js';
import {
  hostRoundLimits,
  hostTurnOf,
  workspaceForCall,
} from './host-directories.js';
import {
  newArgumentsSchema,
  newDescription,
  newModel,
  newResultSchema,
  renderNew,
} from './new.js';
import {
  overview,
  overviewArgumentsSchema,
  overviewDescription,
  overviewOutputSchema,
  renderOverview,
} from './overview.js';
import {
  renderDiagram,
  renderDiagramArgumentsSchema,
  renderDiagramDescription,
  renderDiagramResultSchema,
  renderDrawing,
  type RasterizerAssets,
} from './render-diagram.js';
import {
  renderReport,
  report,
  reportArgumentsSchema,
  reportDescription,
  reportOutputSchema,
} from './report.js';
import {
  PromptFailure,
  promptMessages,
  type PromptParts,
} from './prompt-result.js';
import {
  completedDiagrams,
  diagramResourceDescription,
  diagramResources,
  diagramUriTemplate,
  readDiagramResource,
  readRegisterResource,
  registerResourceDescription,
  registerUri,
  ResourceFailure,
} from './resources.js';
import {
  reviewModel,
  reviewModelArgumentsSchema,
  reviewModelDescription,
} from './review-model.js';
import {
  stridePass,
  stridePassArgumentsSchema,
  stridePassDescription,
} from './stride-pass.js';
import { published } from './published-schema.js';
import { attachedToolResult, toolResult } from './tool-result.js';
import type { ModelWorkspace } from './workspace.js';

/** The name the server reports to a host, and the prefix every tool carries. */
export const serverName = 'saerskriven';

/**
 * What the server object needs: where it may read, which build it is, and
 * where a drawing finds the rasterizer module and its faces.
 */
export type SaerskrivenServerOptions = {
  readonly workspace: ModelWorkspace;
  readonly version: string;
  readonly rasterizer: RasterizerAssets;
};

const uncached: CacheHint = { ttlMs: 0, cacheScope: 'private' };

const reads = {
  readOnlyHint: true,
  openWorldHint: false,
} as const;

const writes = {
  readOnlyHint: false,
  idempotentHint: false,
  openWorldHint: false,
} as const;

/**
 * The MCP server object, with no transport of its own. It holds no model and
 * no list of the host's directories, so every call reads its file from disk
 * again and asks the host again where its path leaves the root. Every
 * cacheable result tells a 2026-07-28 client to keep it for no time and share
 * it with no other client.
 */
export function createSaerskrivenServer(
  options: SaerskrivenServerOptions,
): McpServer {
  const server = new McpServer(
    { name: serverName, title: 'Saerskriven', version: options.version },
    {
      capabilities: { tools: {} },
      inputRequired: hostRoundLimits,
      cacheHints: {
        'server/discover': uncached,
        'tools/list': uncached,
        'prompts/list': uncached,
        'resources/list': uncached,
        'resources/templates/list': uncached,
        'resources/read': uncached,
      },
    },
  );
  const within = withinReach(server, options.workspace);
  readTools(server, within);
  drawingTools(server, options, within);
  writeTools(server, within);
  resources(server, options);
  prompts(server, within);
  return server;
}

type Within = <Result>(
  ctx: ServerContext,
  paths: readonly (string | undefined)[],
  run: (workspace: ModelWorkspace) => Result,
) => Result | InputRequiredResult;

function withinReach(server: McpServer, workspace: ModelWorkspace): Within {
  return (ctx, paths, run) =>
    Result.match(workspaceForCall(workspace, paths, hostTurnOf(server, ctx)), {
      onFailure: (round) => round,
      onSuccess: run,
    });
}

function fileTool<
  Arguments extends { readonly file?: string | undefined },
  Answer extends Record<string, unknown>,
>(
  within: Within,
  answer: (
    workspace: ModelWorkspace,
    args: Arguments,
  ) => Result.Result<Answer, readonly string[]>,
  render: (answer: Answer) => readonly string[],
): (
  args: Arguments,
  ctx: ServerContext,
) => CallToolResult | InputRequiredResult {
  return (args, ctx) =>
    within(ctx, [args.file], (workspace) =>
      toolResult(answer(workspace, args), render),
    );
}

function readTools(server: McpServer, within: Within): void {
  server.registerTool(
    'saer_overview',
    {
      title: 'Orient on a threat model',
      description: overviewDescription,
      inputSchema: published(overviewArgumentsSchema),
      outputSchema: published(overviewOutputSchema),
      annotations: reads,
    },
    fileTool(within, overview, renderOverview),
  );
  server.registerTool(
    'saer_find',
    {
      title: 'Find elements, threats or records',
      description: findDescription,
      inputSchema: published(findArgumentsSchema),
      outputSchema: published(findResultSchema),
      annotations: reads,
    },
    fileTool(within, find, renderFind),
  );
  server.registerTool(
    'saer_get',
    {
      title: 'Read one record with what surrounds it',
      description: getDescription,
      inputSchema: published(getArgumentsSchema),
      outputSchema: published(getResultSchema),
      annotations: reads,
    },
    fileTool(within, get, renderGet),
  );
  server.registerTool(
    'saer_report',
    {
      title: 'Write a long view of a threat model',
      description: reportDescription,
      inputSchema: published(reportArgumentsSchema),
      outputSchema: published(reportOutputSchema),
      annotations: reads,
    },
    (args, ctx) =>
      within(ctx, [args.file, args.other], (workspace) =>
        toolResult(report(workspace, args), renderReport),
      ),
  );
}

function drawingTools(
  server: McpServer,
  options: SaerskrivenServerOptions,
  within: Within,
): void {
  server.registerTool(
    'saer_draw',
    {
      title: 'Draw a diagram as a picture',
      description: renderDiagramDescription,
      inputSchema: published(renderDiagramArgumentsSchema),
      outputSchema: published(renderDiagramResultSchema),
      annotations: { ...writes, destructiveHint: false },
    },
    (args, ctx) =>
      within(ctx, [args.file, args.out], async (workspace) =>
        attachedToolResult(
          await renderDiagram(workspace, options.rasterizer, args),
          renderDrawing,
        ),
      ),
  );
}

function writeTools(server: McpServer, within: Within): void {
  server.registerTool(
    'saer_change',
    {
      title: 'Change a threat model',
      description: changeDescription,
      inputSchema: published(changeArgumentsSchema),
      outputSchema: published(editOutputSchema),
      annotations: { ...writes, destructiveHint: true },
    },
    fileTool(within, changeModel, renderEdit),
  );
  server.registerTool(
    'saer_change_help',
    {
      title: 'Read the fields of a change',
      description: changeHelpDescription,
      inputSchema: published(changeHelpArgumentsSchema),
      outputSchema: published(changeHelpResultSchema),
      annotations: reads,
    },
    (args) => toolResult(Result.succeed(changeHelp(args)), renderChangeHelp),
  );
  server.registerTool(
    'saer_new',
    {
      title: 'Start or convert a threat model',
      description: newDescription,
      inputSchema: published(newArgumentsSchema),
      outputSchema: published(newResultSchema),
      annotations: { ...writes, destructiveHint: false },
    },
    (args, ctx) =>
      within(ctx, [args.file, args.target], (workspace) =>
        toolResult(newModel(workspace, args), renderNew),
      ),
  );
}

function resources(server: McpServer, options: SaerskrivenServerOptions): void {
  server.registerResource(
    'register',
    registerUri,
    {
      title: 'Threat register',
      description: registerResourceDescription,
      mimeType: 'text/markdown',
    },
    () => resourceOrThrow(registerUri, readRegisterResource(options.workspace)),
  );
  server.registerResource(
    'diagram',
    new ResourceTemplate(diagramUriTemplate, {
      list: () => diagramResources(options.workspace),
      complete: {
        diagram: (typed) => completedDiagrams(options.workspace, typed),
      },
    }),
    {
      title: 'Diagram picture',
      description: diagramResourceDescription,
      mimeType: 'image/png',
    },
    async (uri, variables) =>
      resourceOrThrow(
        uri.href,
        await readDiagramResource(
          options.workspace,
          options.rasterizer,
          uri,
          variables,
        ),
      ),
  );
}

function prompts(server: McpServer, within: Within): void {
  server.registerPrompt(
    'stride_pass',
    {
      title: 'STRIDE pass over one element',
      description: stridePassDescription,
      argsSchema: stridePassArgumentsSchema,
    },
    (args, ctx) =>
      within(ctx, [args.file], (workspace) =>
        promptOrThrow(stridePass(workspace, args)),
      ),
  );
  server.registerPrompt(
    'review_model',
    {
      title: 'Review a threat model',
      description: reviewModelDescription,
      argsSchema: reviewModelArgumentsSchema,
    },
    (args, ctx) =>
      within(ctx, [args.file], (workspace) =>
        promptOrThrow(reviewModel(workspace, args)),
      ),
  );
}

function resourceOrThrow(
  uri: string,
  outcome: Result.Result<ReadResourceResult, ResourceFailure>,
): ReadResourceResult {
  return Result.getOrThrowWith(outcome, (failure) =>
    ResourceFailure.$match(failure, {
      NoModel: () => notFound(uri),
      NoSuchDiagram: () => notFound(uri),
      UndecodableName: () => notFound(uri),
      RasterizerFailed: () =>
        new ProtocolError(
          ProtocolErrorCode.InternalError,
          'This install could not draw the diagram as a PNG. Call saer_draw for the reason.',
        ),
    }),
  );
}

function promptOrThrow(
  outcome: Result.Result<PromptParts, PromptFailure>,
): GetPromptResult {
  return Result.getOrThrowWith(
    Result.map(outcome, promptMessages),
    (failure) =>
      new ProtocolError(
        ProtocolErrorCode.InvalidParams,
        PromptFailure.$match(failure, {
          NoModel: () =>
            'There is no model to read. Name a readable model file in `file`, under the server root or another directory the server may read, or start the server with --file.',
          NoSuchDiagram: () =>
            'The model holds no diagram with that id or title. Call saer_overview for the id and the title of every diagram it holds.',
          NoSuchElement: () =>
            'The model holds no element with that id or name. Call saer_find with `type` `elements` for the ids of its elements.',
          SharedName: () =>
            'Several elements carry that name. Name the element by its id, which saer_find reports.',
          UncoveredKind: () =>
            'A STRIDE pass runs over an actor, a process, a store or a flow, and that element is none of these.',
        }),
      ),
  );
}

function notFound(uri: string): ResourceNotFoundError {
  return new ResourceNotFoundError(
    uri,
    'This server has no resource to answer that URI with. The listing names every diagram it can draw.',
  );
}
