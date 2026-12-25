import type { McpServerFactory } from '@modelcontextprotocol/server';
import {
  StdioServerTransport,
  serveStdio,
} from '@modelcontextprotocol/server/stdio';
import {
  createSaerskrivenServer,
  maxDirectories,
  openWorkspace,
  renderWorkspaceFailure,
  type RasterizerAssets,
  type Reach,
} from '@saerskriven/mcp';
import { Result } from 'effect';
import type { Readable, Writable } from 'node:stream';
import { z } from 'zod';
import { runtimeAssets } from './assets.js';
import { pngAssets } from './png.js';
import {
  lines,
  succeeded,
  usageError,
  type CommandOutcome,
} from './outcome.js';
import { cliVersion } from './version.js';

/**
 * The directories `--root` names, in the order given: the root, then those
 * read beside it, none of them blank, which would read as the working
 * directory, and no more than a server starts with.
 */
export const rootsSchema = z
  .array(z.string().regex(/\S/u, 'names no directory'))
  .max(
    maxDirectories + 1,
    `is given more than the ${String(maxDirectories + 1)} times a server reads`,
  );

/**
 * What `mcp` needs, and the one gate on the option bag the parser hands over.
 * Without `--root` the root is the working directory, which is where a host
 * launches the server, and `reach` is `host`: the server follows the
 * directories its host lists. `--root` pins the server to the directories it
 * is given, the first of them the root, so it never asks the host.
 */
export const mcpOptionsSchema = z
  .object({
    root: rootsSchema.optional(),
    file: z.string().optional(),
  })
  .transform(({ root: [root, ...directories] = [], file }) => ({
    file,
    root: root ?? process.cwd(),
    directories,
    reach: reachOf(root),
  }));

/** The options an `mcp` invocation was given. */
export type McpOptions = z.infer<typeof mcpOptionsSchema>;

/**
 * Where one server gets its rasterizer, read through the process-wide asset
 * cache, which re-reads a refusal.
 */
export function rasterizerIn(assets: string): RasterizerAssets {
  return () => pngAssets(assets);
}

/** The two streams a server carries the protocol over. */
export type McpStreams = {
  readonly input: Readable;
  readonly output: Writable;
};

/**
 * `saer mcp`: the MCP server over stdio, the one transport, until the host
 * closes the input. Standard output carries the protocol alone, so what the
 * transport reported goes to standard error once the connection is over.
 */
export function serveMcp(
  options: McpOptions,
  streams: McpStreams = { input: process.stdin, output: process.stdout },
  assets: string = runtimeAssets,
): Promise<CommandOutcome> {
  return Result.match(openWorkspace(options), {
    onFailure: (failure) =>
      Promise.resolve(usageError(lines(...renderWorkspaceFailure(failure)))),
    onSuccess: (workspace) => {
      const rasterizer = rasterizerIn(assets);
      const factory: McpServerFactory = () =>
        createSaerskrivenServer({
          workspace,
          version: cliVersion,
          rasterizer,
        });
      return servedOverStdio(factory, streams);
    },
  });
}

function reachOf(root: string | undefined): Reach {
  return root === undefined ? 'host' : 'pinned';
}

async function servedOverStdio(
  factory: McpServerFactory,
  streams: McpStreams,
): Promise<CommandOutcome> {
  const reported: string[] = [];
  const handle = serveStdio(factory, {
    transport: new StdioServerTransport(streams.input, streams.output),
    legacy: 'serve',
    onerror: (error) => {
      reported.push(`error: ${error.message}`);
    },
  });
  await ended(streams.input);
  await handle.close();
  return succeeded('', lines(...reported));
}

function ended(input: Readable): Promise<void> {
  return new Promise((resolve) => {
    const settle = (): void => {
      resolve();
    };
    input.once('end', settle);
    input.once('close', settle);
  });
}
