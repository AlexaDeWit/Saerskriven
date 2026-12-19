import {
  collapsedWhitespace,
  divergenceSchema,
  escapedForTerminal,
  quotedForTerminal,
  renderDivergences,
} from '@saerskriven/formats';
import { hostedStudioUrl } from '@saerskriven/formats/hosted-studio';
import {
  renderShareLinkWriteFailure,
  shareLinkLimit,
  writeShareLink,
} from '@saerskriven/formats/share-link';
import {
  acceptedTextSchema,
  chosenDiagram,
  diagramIdSchema,
  diagramShare,
  type Diagram,
  type Model,
} from '@saerskriven/model';
import { Result } from 'effect';
import { z } from 'zod';
import { divergenceOutputSchema } from './divergence-output.js';
import { defaultedFileSentence, fileArgumentSchema } from './path-arguments.js';
import { prefaced } from './preface.js';
import {
  readNamed,
  readingSchema,
  renderReading,
  reportedReading,
  type ModelReading,
} from './reading.js';
import type { WithBlocks } from './tool-result.js';
import type { ModelWorkspace } from './workspace.js';

/**
 * Where a share link gets the brotli module it is compressed with, found by
 * the host process.
 */
export type BrotliModule = () => Result.Result<Uint8Array, string>;

export const shareLinkArgumentsSchema = fileArgumentSchema.extend({
  diagram: z
    .string()
    .optional()
    .describe(
      'Share only this diagram, named by its id or its exact title. An id is tried first. Omit to share the whole model.',
    ),
});

export type ShareLinkArguments = z.infer<typeof shareLinkArgumentsSchema>;

const countSchema = z.int().nonnegative();

const sharedDiagramSchema = z.object({
  id: diagramIdSchema,
  title: acceptedTextSchema,
  leftOut: z
    .object({
      diagrams: countSchema,
      elements: countSchema,
      threats: countSchema,
      mitigations: countSchema,
      assumptions: countSchema,
    })
    .describe('How many records of each kind the link leaves out.'),
  modelThreats: countSchema.describe(
    'Threats the link carries because they apply to the whole model.',
  ),
  modelAssumptions: countSchema.describe(
    'Assumptions the link carries because they apply to the whole model.',
  ),
  freedEnds: countSchema.describe(
    'Flow ends drawn away from an element on another diagram, which the link holds as free ends where they were drawn.',
  ),
});

/**
 * What `saer_share_link` answers with. The link itself travels in a block of
 * its own, so the answer carries its length.
 */
export const shareLinkResultSchema = readingSchema.extend({
  length: z
    .int()
    .positive()
    .describe(
      `How many characters the link holds, at most ${String(shareLinkLimit)}. The link is the last line of the content block after the text, and nowhere else in the result.`,
    ),
  divergences: z.array(divergenceSchema),
  diagram: sharedDiagramSchema
    .optional()
    .describe('The one diagram the link holds, where `diagram` named one.'),
});

/** {@link shareLinkResultSchema} as the tool advertises it. */
export const shareLinkOutputSchema = shareLinkResultSchema.extend({
  divergences: z.array(divergenceOutputSchema),
});

export type ShareLinkResult = z.infer<typeof shareLinkResultSchema>;

/**
 * What a share produced: the answer a client validates, and the one text
 * block that holds the link, alone on the line after the data line.
 */
export type SharedLink = WithBlocks<ShareLinkResult>;

export const shareLinkDescription = [
  `Write one Saerskriven threat model as a share link: an address on the hosted studio, ${hostedStudioUrl}, that opens the model in a browser with nothing installed.`,
  'The link carries the whole model, every element, threat, mitigation and assumption in it, and anyone who sees the link can read all of it. With `diagram` it carries that one diagram: the elements it places, the threats that name one of them or apply to the whole model, and the mitigations and assumptions linked to those, and the result counts what it leaves out. Nothing can take a link back once it is sent, since the model travels in the link itself, and a chat, a ticket, an email or a browser history keeps it for as long as it keeps anything. Call this only when the person you are working for asks for a link, and hand the link to them rather than posting it anywhere they did not name.',
  defaultedFileSentence,
  `The result holds the whole link once: alone on the last line of a text block of its own, after the text block that describes it, and nowhere else. The structured content gives its \`length\` and not the link. A link can be very long: usually thousands of characters, and up to ${String(shareLinkLimit)} for a large model. All of it lands in your context, so call this once, when the link is about to be handed over. Do not call it to read a model, which saer_inspect and the search tools answer in a fraction of the context.`,
  'A model whose link would be longer than that comes back as an error result saying to send the file instead, and a file that does not read comes back as an error result too. The link holds the model as the native YAML format writes it, so what the file and the model do not correspond on is not in the link either, and the result lists it. This tool writes no file and reaches no network.',
].join(' ');

/**
 * The model as a link to the hosted studio, or the lines saying why there is
 * none. The file is read before the module is asked for, so a refused file is
 * refused as every read tool refuses it.
 */
export async function shareLink(
  workspace: ModelWorkspace,
  brotli: BrotliModule,
  args: ShareLinkArguments,
): Promise<Result.Result<SharedLink, readonly string[]>> {
  const reading = readNamed(workspace, args.file);
  if (Result.isFailure(reading)) {
    return Result.fail(reading.failure);
  }
  const chosen = sharedPart(reading.success.model, args.diagram);
  if (Result.isFailure(chosen)) {
    return Result.fail(chosen.failure);
  }
  const module = brotli();
  return Result.isFailure(module)
    ? Result.fail([
        `This install cannot write a share link: ${escapedForTerminal(module.failure)}.`,
      ])
    : linked(reading.success, chosen.success, module.success);
}

type SharedPart = {
  readonly model: Model;
  readonly diagram: z.infer<typeof sharedDiagramSchema> | undefined;
};

function sharedPart(
  model: Model,
  name: string | undefined,
): Result.Result<SharedPart, readonly string[]> {
  if (name === undefined) {
    return Result.succeed({ model, diagram: undefined });
  }
  const chosen = chosenDiagram(model.diagrams, name);
  if (Result.isFailure(chosen)) {
    return Result.fail([
      `The model holds no diagram named ${quotedForTerminal(name)}.`,
      ...diagramList(model.diagrams),
    ]);
  }
  const diagram = chosen.success;
  return Result.mapBoth(diagramShare(model, diagram.id), {
    onFailure: () => [
      `Diagram ${quotedForTerminal(diagram.id)} did not cut to a valid model of its own, so there is no link.`,
    ],
    onSuccess: (cut) => ({
      model: cut.model,
      diagram: {
        id: diagram.id,
        title: diagram.title,
        leftOut: cut.left,
        modelThreats: cut.modelThreats,
        modelAssumptions: cut.modelAssumptions,
        freedEnds: cut.freedEnds,
      },
    }),
  });
}

function diagramList(diagrams: readonly Diagram[]): readonly string[] {
  return diagrams.map(
    (diagram) =>
      `  ${quotedForTerminal(diagram.id)}: ${escapedForTerminal(collapsedWhitespace(diagram.title))}`,
  );
}

/**
 * The answer as the lines its text result carries, which name the link by
 * where it is and how long it is and never repeat it.
 */
export function renderShareLink(result: ShareLinkResult): readonly string[] {
  return [
    ...renderReading(result),
    `link: the last line of the block after this one, ${String(result.length)} characters`,
    ...(result.diagram === undefined
      ? []
      : renderSharedDiagram(result.diagram)),
    'divergences:',
    renderDivergences(result.divergences),
  ];
}

function renderSharedDiagram(
  diagram: z.infer<typeof sharedDiagramSchema>,
): readonly string[] {
  const { leftOut } = diagram;
  const left = counted([
    [leftOut.diagrams, 'other diagram'],
    [leftOut.elements, 'element'],
    [leftOut.threats, 'threat'],
    [leftOut.mitigations, 'mitigation'],
    [leftOut.assumptions, 'assumption'],
  ]);
  const modelWide = counted([
    [diagram.modelThreats, 'threat'],
    [diagram.modelAssumptions, 'assumption'],
  ]);
  return [
    `diagram: ${quotedForTerminal(diagram.id)} (${escapedForTerminal(diagram.title)}), alone`,
    ...(left === '' ? [] : [`left out: ${left}`]),
    ...(modelWide === ''
      ? []
      : [`carried because they apply to the whole model: ${modelWide}`]),
    ...(diagram.freedEnds === 0
      ? []
      : [
          `flow ends freed where they were drawn: ${String(diagram.freedEnds)}`,
        ]),
  ];
}

function counted(counts: readonly (readonly [number, string])[]): string {
  const named = counts.flatMap(([count, noun]) =>
    count === 0 ? [] : [`${String(count)} ${noun}${count === 1 ? '' : 's'}`],
  );
  return named.join(', ');
}

async function linked(
  reading: ModelReading,
  part: SharedPart,
  wasm: Uint8Array,
): Promise<Result.Result<SharedLink, readonly string[]>> {
  return Result.mapBoth(
    await writeShareLink(part.model, hostedStudioUrl, wasm),
    {
      onFailure: renderShareLinkWriteFailure,
      onSuccess: (link): SharedLink => ({
        answer: {
          ...reportedReading(reading),
          length: link.length,
          divergences: [...reading.divergences],
          ...(part.diagram === undefined ? {} : { diagram: part.diagram }),
        },
        blocks: [{ type: 'text', text: prefaced([link]) }],
      }),
    },
  );
}
