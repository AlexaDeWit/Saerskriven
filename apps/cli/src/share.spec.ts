import { saerskrivenYamlCodec } from '@saerskriven/formats';
import { hostedStudioUrl } from '@saerskriven/formats/hosted-studio';
import { shareLinkLimit } from '@saerskriven/formats/share-link';
import { unclaimedYaml } from '@saerskriven/mcp/fixtures';
import {
  committedText,
  diagramId,
  incompressibleModel,
  testDataPath,
  validModel,
} from '@saerskriven/model/fixtures';
import { diagramShare } from '@saerskriven/model';
import { Result } from 'effect';
import {
  brokenDocumentYaml,
  builtAssets,
  fakeAssets,
  fixtureFile,
  scratchDirectory,
} from './cli.fixtures.js';
import { modelIn, modelOf } from './share.fixtures.js';
import { share, shareNotice } from './share.js';
import { validate } from './validate.js';

const directory = scratchDirectory('share');

const prefix = `${hostedStudioUrl}#share=1.`;

describe('share', () => {
  it('prints a link to the hosted studio on one line, which reads back as the model of the file', async () => {
    const outcome = await share(
      testDataPath('saerskriven/two-diagrams.yaml'),
      undefined,
      builtAssets,
    );
    const [link] = String(outcome.out).split('\n');
    expect({ code: outcome.code, err: outcome.err }).toEqual({
      code: 0,
      err: '',
    });
    expect(String(outcome.out).split('\n')).toEqual([link, '']);
    expect(link?.startsWith(prefix)).toBe(true);
    expect(await modelIn(link ?? '')).toEqual(
      modelOf(committedText('saerskriven/two-diagrams.yaml')),
    );
  });

  it('reads a Threat Dragon file, and warns on standard error as validate does of what the read reduced', async () => {
    const file = testDataPath('threat-dragon/feature-complete.json');
    const outcome = await share(file, undefined, builtAssets);
    expect(outcome.code).toEqual(0);
    expect(outcome.err).toContain('warning: ');
    expect(outcome.err).toEqual(validate(file).err);
    expect(await modelIn(String(outcome.out).trimEnd())).toEqual(
      modelOf(committedText('threat-dragon/feature-complete.json')),
    );
  });

  it.each([
    ['a document its format refuses', 'broken.yaml', brokenDocumentYaml],
    ['a text no format claims', 'unclaimed.yaml', unclaimedYaml],
  ])('fails on %s as validate fails on it', async (_what, name, text) => {
    const file = fixtureFile(directory, name, text);
    const outcome = await share(file, undefined, builtAssets);
    expect(outcome.code).toEqual(1);
    expect(outcome).toEqual(validate(file));
  });

  it('fails on a file it cannot read as validate fails on it', async () => {
    const file = testDataPath('absent.json');
    const outcome = await share(file, undefined, builtAssets);
    expect(outcome.code).toEqual(2);
    expect(outcome).toEqual(validate(file));
  });

  it('writes no link past the length a link holds, and exits 2 on one line naming the length, the limit and the file as the thing to send', async () => {
    const file = fixtureFile(
      directory,
      'oversized.yaml',
      saerskrivenYamlCodec.write(incompressibleModel(validModel, 800_000))
        .output,
    );
    const outcome = await share(file, undefined, builtAssets);
    const [length] = /\d{7,}/u.exec(outcome.err) ?? [];
    expect(Number(length)).toBeGreaterThan(shareLinkLimit);
    expect(outcome).toEqual({
      code: 2,
      out: '',
      err: `error: the link would be ${String(length)} characters, past the 1048576 a share link may hold, so none was written. Send the file itself instead.\n`,
    });
  });

  it('exits 2 on one line saying the module did not run, where it will not start', async () => {
    const outcome = await share(
      testDataPath('saerskriven/two-diagrams.yaml'),
      undefined,
      fakeAssets(scratchDirectory('share-broken')),
    );
    expect({ code: outcome.code, out: outcome.out }).toEqual({
      code: 2,
      out: '',
    });
    expect(
      outcome.err.startsWith(
        'error: the brotli module a link is compressed with did not run: ',
      ),
    ).toBe(true);
    expect(outcome.err.split('\n')).toHaveLength(2);
  });

  it('exits 2 saying why where the install carries no brotli module', async () => {
    const outcome = await share(
      testDataPath('saerskriven/two-diagrams.yaml'),
      undefined,
      scratchDirectory('share-bare'),
    );
    expect({ code: outcome.code, out: outcome.out }).toEqual({
      code: 2,
      out: '',
    });
    expect(outcome.err.startsWith('error: cannot write the link: ')).toBe(true);
  });

  it('holds one diagram where --diagram names one by its title, and says what the link leaves out', async () => {
    const file = testDataPath('saerskriven/two-diagrams.yaml');
    const outcome = await share(file, 'Shipping an order', builtAssets);
    const [link] = String(outcome.out).split('\n');
    const model = modelOf(committedText('saerskriven/two-diagrams.yaml'));
    const cut = Result.getOrThrow(diagramShare(model, diagramId('fulfilment')));
    expect(outcome.code).toEqual(0);
    expect(await modelIn(link ?? '')).toEqual(cut.model);
    expect(outcome.err.split('\n')[0]).toEqual(
      'note: the link holds only the diagram fulfilment (Shipping an order).',
    );
  });

  it('exits 2 listing the diagrams where --diagram names none', async () => {
    const outcome = await share(
      testDataPath('saerskriven/two-diagrams.yaml'),
      'warehouse',
      builtAssets,
    );
    expect(outcome).toEqual({
      code: 2,
      out: '',
      err: [
        'error: the model holds no diagram named "warehouse".',
        '  storefront: Taking an order',
        '  fulfilment: Shipping an order',
        '',
      ].join('\n'),
    });
  });
});

describe('shareNotice', () => {
  const nothingLeft = {
    freedEnds: 0,
    modelThreats: 0,
    modelAssumptions: 0,
    left: {
      diagrams: 0,
      elements: 0,
      threats: 0,
      mitigations: 0,
      assumptions: 0,
    },
  };

  it('names the diagram alone where the link leaves nothing out', () => {
    expect(shareNotice('d (Overview)', nothingLeft)).toEqual([
      'note: the link holds only the diagram d (Overview).',
    ]);
  });

  it('counts what the link leaves out, what applies to the model and the freed ends', () => {
    expect(
      shareNotice('d (Overview)', {
        freedEnds: 1,
        modelThreats: 2,
        modelAssumptions: 1,
        left: {
          diagrams: 1,
          elements: 4,
          threats: 1,
          mitigations: 0,
          assumptions: 3,
        },
      }),
    ).toEqual([
      'note: the link holds only the diagram d (Overview).',
      'note: it leaves out 1 other diagram, 4 elements, 1 threat and 3 assumptions.',
      'note: it also carries what applies to the whole model: 2 threats and 1 assumption.',
      'note: 1 flow end drawn away from an element on another diagram is a free end in the link, where it was drawn.',
    ]);
  });

  it('speaks of several freed ends in the plural', () => {
    expect(
      shareNotice('d (Overview)', { ...nothingLeft, freedEnds: 3 }).at(-1),
    ).toEqual(
      'note: 3 flow ends drawn away from elements on another diagram are free ends in the link, where they were drawn.',
    );
  });
});
