import { escapedForTerminal } from './divergence.js';
import { Result } from 'effect';
import { ReadFailure } from './codec.js';
import { DetectionFailure, readAnyFormat } from './detect.js';
import { renderReadFailure } from './read-failure.js';

describe('why a read produced nothing', () => {
  it('names the bound a text was past', () => {
    expect(
      renderReadFailure(
        ReadFailure.ExceededReadLimit({
          limit: 'maxNestingDepth',
          bound: 64,
          observed: 65,
        }),
      ),
    ).toEqual([
      'The file is past a limit on what Saerskriven reads, so nothing read it.',
      'maxNestingDepth: the bound is 64, the file reached 65.',
    ]);
  });

  it("carries the parser's own message for a text that does not parse, escaped for a terminal", () => {
    expect(
      renderReadFailure(
        ReadFailure.MalformedText({ message: 'bad \u001b[31mtoken' }),
      ),
    ).toEqual([
      'The file is not valid YAML or JSON.',
      escapedForTerminal('bad \u001b[31mtoken'),
    ]);
  });

  it('names the line of a merge conflict in place of what the parser made of it', () => {
    expect(
      renderReadFailure(
        ReadFailure.MalformedText({ message: 'bad token', conflict: 61 }),
      ),
    ).toEqual(['The file holds an unresolved merge conflict at line 61.']);
  });

  it('names the version a later release wrote, the versions read, and the upgrade', () => {
    expect(
      renderReadFailure(
        ReadFailure.LaterFormatVersion({ stated: 4, read: [1, 2, 3] }),
      ),
    ).toEqual([
      'The file is Saerskriven YAML version 4, and this release of saer reads versions 1 to 3.',
      'Upgrade saer to a release that reads it.',
    ]);
  });

  it('points into the document the wire schema refused', () => {
    expect(
      renderReadFailure(
        ReadFailure.InvalidWireDocument({
          issues: [
            {
              path: ['metadata', 'title'],
              detail: {
                code: 'type-mismatch',
                parameters: { expected: 'string', received: 'number' },
              },
            },
          ],
        }),
      ),
    ).toEqual([
      'The file is not a valid document of its format:',
      'metadata.title: expected a string, received a number',
    ]);
  });

  it('names the whole document where an issue points at no path', () => {
    expect(
      renderReadFailure(
        ReadFailure.InvalidModel({
          issues: [
            {
              path: [],
              detail: {
                code: 'type-mismatch',
                parameters: { expected: 'object', received: 'string' },
              },
            },
          ],
        }),
      ),
    ).toEqual([
      'The file is a valid document, and the model it maps to is not:',
      '(root): expected an object, received a string',
    ]);
  });

  it('escapes an escape the refused document carried into a message', () => {
    expect(
      renderReadFailure(
        ReadFailure.InvalidModel({
          issues: [
            {
              path: ['threats', 0],
              detail: {
                code: 'unknown-element-reference',
                parameters: { id: 'saw \u001b[31m' },
              },
            },
          ],
        }),
      ),
    ).toEqual([
      'The file is a valid document, and the model it maps to is not:',
      'threats.0: names unknown element id "saw \\u001b[31m"',
    ]);
  });

  it("words an import's own code beside the parse issue codes", () => {
    expect(
      renderReadFailure(
        ReadFailure.InvalidWireDocument({
          issues: [
            {
              path: ['components'],
              detail: {
                code: 'type-mismatch',
                parameters: { expected: 'object', received: 'string' },
              },
            },
            {
              path: ['components', 0, 'parent'],
              detail: { code: 'otm-parent-not-single' },
            },
          ],
        }),
      ),
    ).toEqual([
      'The file is not a valid document of its format:',
      'components: expected an object, received a string',
      'components.0.parent: a parent names exactly one trust zone or component',
    ]);
  });

  it('carries the reason a wire parse threw', () => {
    expect(
      renderReadFailure(
        ReadFailure.InvalidWireDocument({
          issues: [
            {
              path: [],
              detail: {
                code: 'schema-threw',
                parameters: { reason: 'TypeError: the schema gave out' },
              },
            },
          ],
        }),
      ),
    ).toContain('(root): the parse stopped: TypeError: the schema gave out');
  });

  it('serializes a failure to its plain tagged shape', () => {
    const failure = ReadFailure.InvalidWireDocument({ issues: [] });
    expect(JSON.parse(JSON.stringify(failure)) as unknown).toEqual({
      _tag: 'InvalidWireDocument',
      issues: [],
    });
  });

  it('names every format read, and what marks the native one, where none claimed the text', () => {
    expect(
      renderReadFailure(
        DetectionFailure.NoFormatClaimed({
          tried: ['threat-dragon', 'saerskriven-yaml'],
        }),
      ),
    ).toEqual([
      'The file is in no format Saerskriven reads: Saerskriven YAML, which states a formatVersion, Threat Dragon v2 JSON, OTM or TM-BOM.',
    ]);
  });

  it('names the format an import converts where the root names one', () => {
    const [otm, tmbom, other] = [
      'otmVersion: 0.2.0\n',
      '{"$schema": "https://github.com/OWASP/www-project-threat-model-library/blob/v9.0.0/threat-model.schema.json"}',
      '{"$schema": "https://json.schemastore.org/tsconfig"}',
    ].map((text) =>
      Result.match(readAnyFormat(text), {
        onFailure: renderReadFailure,
        onSuccess: () => [],
      }),
    );
    expect(otm?.join('\n')).toContain('an OTM document');
    expect(tmbom?.join('\n')).toContain('a TM-BOM document');
    expect(other?.join('\n')).not.toContain('a TM-BOM document');
  });

  it('gives the id of the record an issue is in, beside its path', () => {
    const text = JSON.stringify({
      version: '2.4.0',
      summary: { title: 'A model' },
      detail: {
        contributors: [],
        diagrams: [
          {
            id: 0,
            title: 'Main',
            diagramType: 'STRIDE',
            version: '2.4.0',
            thumbnail: '',
            cells: [{ id: 'cell-web', shape: 'process', zIndex: 'top' }],
          },
        ],
        diagramTop: 1,
        reviewer: '',
        threatTop: 0,
      },
    });
    const lines = Result.match(readAnyFormat(text), {
      onFailure: renderReadFailure,
      onSuccess: () => [],
    });
    expect(lines.slice(1)).not.toEqual([]);
    expect(
      lines.slice(1).every((line) => line.includes('(id "cell-web"): ')),
    ).toBe(true);
  });
});
