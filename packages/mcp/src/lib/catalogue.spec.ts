import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { session } from './server.fixtures.js';

const catalogueBytesBeforeLargeModelReads = 250_256;

describe('the tool catalogue a client lists', () => {
  it('stays within its size before the reads for large models', async () => {
    const root = mkdtempSync(join(tmpdir(), 'saer-catalogue-'));
    const fixture = await session({ root, era: 'modern' });
    try {
      const { tools } = await fixture.client.listTools();
      expect(
        new TextEncoder().encode(JSON.stringify(tools)).length,
      ).toBeLessThanOrEqual(catalogueBytesBeforeLargeModelReads);
    } finally {
      await fixture.end();
    }
  });
});
