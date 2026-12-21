import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { session } from './server.fixtures.js';

const catalogueBytes = 110_000;
const agentContextBytes = 12_000;

const byteLength = (value: unknown): number =>
  new TextEncoder().encode(JSON.stringify(value)).length;

describe('the tool catalogue a client lists', () => {
  it('stays within its size, output schemas included', async () => {
    const root = mkdtempSync(join(tmpdir(), 'saer-catalogue-'));
    const fixture = await session({ root, era: 'modern' });
    try {
      const { tools } = await fixture.client.listTools();
      expect(byteLength(tools)).toBeLessThanOrEqual(catalogueBytes);
    } finally {
      await fixture.end();
    }
  });

  it('keeps what a host puts in an agent context, each name, description and input schema, within a smaller size', async () => {
    const root = mkdtempSync(join(tmpdir(), 'saer-catalogue-'));
    const fixture = await session({ root, era: 'modern' });
    try {
      const { tools } = await fixture.client.listTools();
      expect(
        byteLength(
          tools.map(({ name, description, inputSchema }) => ({
            name,
            description,
            inputSchema,
          })),
        ),
      ).toBeLessThanOrEqual(agentContextBytes);
    } finally {
      await fixture.end();
    }
  });
});
