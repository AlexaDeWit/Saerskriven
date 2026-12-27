import {
  readAnyFormat,
  saerskrivenYamlCodec,
  threatDragonCodec,
} from '@saerskriven/formats';
import { elementPropertiesSchema } from '@saerskriven/model';
import {
  drawnAcross,
  drawnFixture,
  securityModelFixture,
} from '@saerskriven/model/fixtures';
import type { CallToolResult } from '@modelcontextprotocol/server';
import { Result } from 'effect';
import {
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { editOf, readingOf, structuredOf, textOf } from '../fixtures.js';
import { findResultSchema } from './find.js';
import { getResultSchema } from './get.js';
import type { McpSession } from '../fixtures.js';
import { session } from './server.fixtures.js';

const model = drawnFixture(securityModelFixture);

const elementsFound = (result: CallToolResult) => {
  const found = structuredOf(result, findResultSchema).elements;
  if (found === undefined) {
    throw new Error('the call found no elements');
  }
  return found;
};
const elements = drawnAcross(model);
const cases = elements.map((element) => ({
  element,
  properties: elementPropertiesSchema.parse(element),
}));

for (const { format, codec } of [
  { format: 'native YAML', codec: saerskrivenYamlCodec },
  { format: 'Threat Dragon', codec: threatDragonCodec },
]) {
  describe(`MCP security properties in ${format}`, () => {
    let connected: McpSession;
    let root: string;
    const file = 'security.model';
    let revision: string;
    const bytes = () => readFileSync(join(root, file));
    const readDisk = () =>
      Result.getOrThrow(readAnyFormat(bytes().toString('utf8'))).model;
    const change = async (changes: readonly unknown[]) => {
      const result = await connected.client.callTool({
        name: 'saer_change',
        arguments: { revision, changes },
      });
      if (!result.isError) revision = editOf(result).revision;
      return result;
    };
    const detail = async (id: string) => {
      const result = await connected.client.callTool({
        name: 'saer_find',
        arguments: {
          type: 'elements',
          element: id,
          response_format: 'detailed',
        },
      });
      const found = elementsFound(result);
      expect(found.counts.matched).toBe(1);
      return { row: found.elements[0], text: textOf(result) };
    };

    beforeEach(async () => {
      root = realpathSync(
        mkdtempSync(join(tmpdir(), 'saerskriven-mcp-security-')),
      );
      writeFileSync(join(root, file), codec.write(model).output);
      connected = await session({ root, file, era: 'legacy' });
      revision = readingOf(
        await connected.client.callTool({ name: 'saer_overview' }),
      ).revision;
    });

    afterEach(async () => {
      await connected.end();
      rmSync(root, { recursive: true, force: true });
    });

    it.each(cases)(
      'reads every $element.kind property through the advertised result schema',
      async ({ element, properties }) => {
        const found = await detail(element.id);
        expect({
          outOfScope: false,
          description: '',
          reasonOutOfScope: '',
          ...found.row,
        }).toMatchObject(element);
        for (const [field, value] of Object.entries(properties).filter(
          ([key]) => key !== 'kind',
        )) {
          expect(found.text).toContain(`${field}: ${JSON.stringify(value)}`);
        }
      },
    );

    it.each(cases)(
      'creates $element.kind with its recorded properties',
      async ({ element, properties }) => {
        const id = `added-${element.id}`;
        const {
          position: _position,
          size: _size,
          ...fields
        } = {
          position: undefined,
          size: undefined,
          ...element,
        };
        const input =
          'position' in element
            ? { ...fields, id, placement: 'auto' }
            : { ...fields, id };
        const result = await change([
          {
            ...input,
            op: 'put',
            record: 'element',
            diagram: readDisk().diagrams[0].id,
          },
        ]);
        expect(result.isError).toBeFalsy();
        expect((await detail(id)).row).toMatchObject({ id, ...properties });
        expect(
          drawnAcross(readDisk()).find((entry) => entry.id === id),
        ).toMatchObject(properties);
      },
    );

    it.each(cases)(
      'patches and explicitly clears $element.kind without changing its other data',
      async ({ element, properties }) => {
        const fields = Object.keys(properties).filter(
          (field) => field !== 'kind',
        );
        const changed = Object.fromEntries(
          Object.entries(properties).map(([field, value]) => [
            field,
            field === 'kind'
              ? value
              : typeof value === 'boolean'
                ? false
                : typeof value === 'string'
                  ? ''
                  : [],
          ]),
        );
        expect(
          (
            await change([
              { ...changed, op: 'put', record: 'element', id: element.id },
            ])
          ).isError,
        ).toBeFalsy();
        expect((await detail(element.id)).row).toMatchObject(changed);
        expect(
          (
            await change([
              { op: 'put', record: 'element', id: element.id, name: 'Renamed' },
            ])
          ).isError,
        ).toBeFalsy();
        expect((await detail(element.id)).row).toMatchObject(changed);
        expect(
          (
            await change([
              { op: 'put', record: 'element', id: element.id, unset: fields },
            ])
          ).isError,
        ).toBeFalsy();
        const found = await detail(element.id);
        for (const field of fields) {
          expect(found.row).not.toHaveProperty(field);
          expect(found.text).not.toContain(`${field}:`);
        }
        const saved = readDisk();
        const actual = drawnAcross(saved).find(
          (entry) => entry.id === element.id,
        );
        for (const field of fields) expect(actual).not.toHaveProperty(field);
        expect(actual).toMatchObject({ id: element.id, name: 'Renamed' });
        expect(saved.threats).toEqual(model.threats);
        expect(saved.lastIssuedThreatNumber).toBe(model.lastIssuedThreatNumber);
      },
    );

    it('keeps omitted properties and exposes direction alongside security facts', async () => {
      expect(
        (
          await change([
            {
              op: 'put',
              record: 'element',
              id: 'element-order-flow',
              isEncrypted: false,
            },
          ])
        ).isError,
      ).toBeFalsy();
      const found = await detail('element-order-flow');
      expect(found.row).toMatchObject({
        isEncrypted: false,
        protocol: 'HTTPS',
        trustBoundaryIds: ['element-perimeter'],
        bidirectional: false,
      });
      expect(found.text).toContain('bidirectional: false');
    });

    it('finds protocol text and returns one exact id even when relationships name it', async () => {
      const result = await connected.client.callTool({
        name: 'saer_find',
        arguments: {
          type: 'elements',
          query: 'https',
          response_format: 'detailed',
        },
      });
      expect(elementsFound(result).elements).toMatchObject([
        { id: 'element-order-flow', protocol: 'HTTPS' },
      ]);
      expect((await detail('element-api')).row).toMatchObject({
        privilegeLevel: '',
      });
      const concise = await connected.client.callTool({
        name: 'saer_find',
        arguments: { type: 'elements', element: 'element-api' },
      });
      expect(elementsFound(concise).elements[0]).not.toHaveProperty(
        'privilegeLevel',
      );
    });

    it('lists the elements of a threat as rows, which saer_get reads in full', async () => {
      const threat = model.threats[0];
      const result = await connected.client.callTool({
        name: 'saer_get',
        arguments: { ref: threat.id, record: 'threat' },
      });
      const read = structuredOf(result, getResultSchema).threat;
      const attached = elements.filter((element) =>
        threat.elements.includes(element.id),
      );
      expect(read?.elements).toHaveLength(attached.length);
      for (const element of attached)
        expect(read?.elements).toContainEqual(
          expect.objectContaining({
            id: element.id,
            kind: element.kind,
            name: element.name,
          }),
        );
    });

    it('escapes line breaks in identities and property values', async () => {
      const id = 'element-\nisEncrypted: true';
      const privilegeLevel = 'operator\nisEncrypted: true';
      expect(
        (
          await change([
            {
              op: 'put',
              record: 'element',
              diagram: readDisk().diagrams[0].id,
              kind: 'process',
              id,
              name: 'Identity',
              placement: 'auto',
              privilegeLevel,
              isWebApplication: false,
            },
          ])
        ).isError,
      ).toBeFalsy();
      const found = await detail(id);
      expect(found.row).toMatchObject({ id, privilegeLevel });
      expect(found.text).not.toContain('\nisEncrypted: true');
      expect(found.text).toContain('isWebApplication: false');
    });

    it.each([
      { properties: { kind: 'actor', providesAuthentication: true } },
      { properties: { kind: 'flow', trustBoundaryIds: ['missing'] } },
      { properties: { kind: 'flow' }, unset: ['storesCredentials'] },
      {
        properties: { kind: 'flow', isEncrypted: false },
        unset: ['isEncrypted'],
      },
    ])(
      'refuses invalid property changes without writing any of a batch: %j',
      async ({ properties, unset }) => {
        const before = bytes();
        const result = await change([
          {
            op: 'put',
            record: 'element',
            id: 'element-api',
            name: 'Must not persist',
          },
          {
            ...properties,
            ...(unset === undefined ? {} : { unset }),
            op: 'put',
            record: 'element',
            id: 'element-order-flow',
          },
        ]);
        expect(result.isError).toBe(true);
        expect(bytes()).toEqual(before);
      },
    );

    it('refuses stale revisions and preserves deletion cleanup', async () => {
      const stale = revision;
      expect(
        (
          await change([
            {
              op: 'put',
              record: 'element',
              id: 'element-order-flow',
              protocol: '',
            },
          ])
        ).isError,
      ).toBeFalsy();
      const before = bytes();
      const refused = await connected.client.callTool({
        name: 'saer_change',
        arguments: {
          revision: stale,
          changes: [
            {
              op: 'put',
              record: 'element',
              id: 'element-order-flow',
              unset: ['isEncrypted'],
            },
          ],
        },
      });
      expect(refused.isError).toBe(true);
      expect(bytes()).toEqual(before);
      expect(
        (
          await change([
            { op: 'remove', record: 'element', id: 'element-order-flow' },
          ])
        ).isError,
      ).toBeFalsy();
      expect((await detail('element-perimeter')).row).toMatchObject({
        crossingFlows: [],
      });
    });
  });
}
