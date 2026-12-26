import { issueFloodCode } from '@saerskriven/model';
import {
  floodingEntries,
  floodingEntryCount,
} from '@saerskriven/model/fixtures';
import { saerskrivenYamlV2WireSchema } from '@saerskriven/wire-saerskriven-yaml-v2';
import { Result } from 'effect';
import { parse } from 'yaml';
import { floodTimeout } from './codec.fixtures.js';
import { readAnyFormat } from './detect.js';
import { readOrImport } from './import.js';
import { saerskrivenYamlCodec } from './saerskriven-yaml.js';
import { featureCompleteYaml } from './saerskriven-yaml.fixtures.js';
import { threatDragonCodec } from './threat-dragon.js';

const entries = (entry: string, issuesEach: number): string => {
  const length = floodingEntryCount / issuesEach;
  return Array.from({ length }, () => entry).join(',');
};

const threatDragonFlood = `{"summary":{"title":"t"},"detail":{"diagrams":[{"cells":[${entries('1', 1)}]}]}}`;

const saerskrivenYamlFlood = `{"formatVersion":2,"diagrams":[{"elements":[{"kind":"flow","waypoints":[${entries('{}', 2)}]}]}]}`;

const floodedReads: readonly {
  readonly format: string;
  readonly read: (text: string) => Result.Result<unknown, unknown>;
  readonly text: string;
}[] = [
  {
    format: 'OTM',
    read: readOrImport,
    text: `{"otmVersion":"0.2.0","components":[{"threats":[{"mitigations":[${entries('1', 1)}]}]}]}`,
  },
  {
    format: 'TM-BOM',
    read: readOrImport,
    text: `{"$schema":"https://github.com/OWASP/www-project-threat-model-library/blob/v1.0.2/threat-model.schema.json","threats":[{"components_affected":[${entries('1', 1)}]}]}`,
  },
  {
    format: 'Threat Dragon',
    read: (text) => threatDragonCodec.read(text),
    text: threatDragonFlood,
  },
  {
    format: 'Saerskriven YAML',
    read: (text) => saerskrivenYamlCodec.read(text),
    text: saerskrivenYamlFlood,
  },
  {
    format: 'detected Threat Dragon',
    read: readAnyFormat,
    text: threatDragonFlood,
  },
  {
    format: 'detected Saerskriven YAML',
    read: readAnyFormat,
    text: saerskrivenYamlFlood,
  },
];

const refusalOf = (
  read: (text: string) => Result.Result<unknown, unknown>,
  text: string,
): unknown => {
  const result = read(text);
  return Result.isFailure(result) && result.failure;
};

describe(
  'a document with more invalid entries than zod 4.6.2 gathers on V8',
  () => {
    it.each(floodedReads)(
      'refuses a $format read as one root wire issue',
      ({ read, text }) => {
        expect(refusalOf(read, text)).toMatchObject({
          _tag: 'InvalidWireDocument',
          issues: [{ path: [], detail: { code: issueFloodCode } }],
        });
      },
    );

    it('refuses a Saerskriven YAML file valid on the wire as one root model issue', () => {
      const wire = saerskrivenYamlV2WireSchema.parse(
        parse(featureCompleteYaml),
      );
      const text = JSON.stringify({
        ...wire,
        threats: wire.threats.map((threat, index) =>
          index === 0 ? { ...threat, elements: floodingEntries('a') } : threat,
        ),
      });

      expect(
        refusalOf((flooded) => saerskrivenYamlCodec.read(flooded), text),
      ).toMatchObject({
        _tag: 'InvalidModel',
        issues: [{ path: [], detail: { code: issueFloodCode } }],
      });
    });
  },
  floodTimeout,
);
