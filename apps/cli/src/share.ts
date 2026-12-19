import {
  collapsedWhitespace,
  escapedForTerminal,
  quotedForTerminal,
  type DetectedRead,
} from '@saerskriven/formats';
import { brotliWasmFile } from '@saerskriven/formats/build-assets';
import { hostedStudioUrl } from '@saerskriven/formats/hosted-studio';
import {
  renderShareLinkWriteFailure,
  writeShareLink,
} from '@saerskriven/formats/share-link';
import {
  chosenDiagram,
  diagramShare,
  type DiagramShare,
  type Model,
} from '@saerskriven/model';
import { Result } from 'effect';
import { runtimeAssets, wasmModule } from './assets.js';
import { describeDivergences, readModel } from './input.js';
import {
  lines,
  succeeded,
  usageError,
  type CommandOutcome,
} from './outcome.js';
import { diagramList } from './render.js';

/**
 * The brotli module the build carried beside the bundle, or why it is not
 * there.
 */
export function brotliModule(
  assets: string = runtimeAssets,
): Result.Result<Uint8Array, string> {
  return wasmModule(assets, brotliWasmFile);
}

/**
 * `saer share <file>`: the model as a share link to the hosted studio, one
 * line on standard output, read as `validate` reads it, with what the read
 * dropped on standard error. A model whose link would pass the length a link
 * holds gets no link and exits 2, since the file was read and was good. With
 * `diagram`, an id or a title, the link holds that one diagram as
 * `diagramShare` cuts it, and standard error says what it leaves out.
 */
export function share(
  file: string,
  diagram?: string,
  assets: string = runtimeAssets,
): Promise<CommandOutcome> {
  return Result.match(readModel(file), {
    onFailure: (outcome) => Promise.resolve(outcome),
    onSuccess: (read) =>
      diagram === undefined
        ? linked(read.model, '', read, assets)
        : Result.match(oneDiagram(read.model, diagram), {
            onFailure: (outcome) => Promise.resolve(outcome),
            onSuccess: ({ model, notice }) =>
              linked(model, notice, read, assets),
          }),
  });
}

async function linked(
  model: Model,
  notice: string,
  read: DetectedRead,
  assets: string,
): Promise<CommandOutcome> {
  const module = brotliModule(assets);
  if (Result.isFailure(module)) {
    return usageError(lines(`error: cannot write the link: ${module.failure}`));
  }
  return Result.match(
    await writeShareLink(model, hostedStudioUrl, module.success),
    {
      onFailure: (failure) =>
        usageError(lines(errorLine(renderShareLinkWriteFailure(failure)))),
      onSuccess: (link) =>
        succeeded(
          lines(link),
          `${notice}${describeDivergences(read.divergences)}`,
        ),
    },
  );
}

function oneDiagram(
  model: Model,
  name: string,
): Result.Result<
  { readonly model: Model; readonly notice: string },
  CommandOutcome
> {
  const chosen = chosenDiagram(model.diagrams, name);
  if (Result.isFailure(chosen)) {
    return Result.fail(
      usageError(
        lines(
          `error: the model holds no diagram named ${quotedForTerminal(name)}.`,
          ...diagramList(model.diagrams),
        ),
      ),
    );
  }
  const diagram = chosen.success;
  return Result.match(diagramShare(model, diagram.id), {
    onFailure: () =>
      Result.fail(
        usageError(
          lines(
            escapedForTerminal(
              `error: diagram ${diagram.id} did not cut to a valid model of its own, so there is no link.`,
            ),
          ),
        ),
      ),
    onSuccess: (cut) =>
      Result.succeed({
        model: cut.model,
        notice: lines(
          ...shareNotice(
            `${diagram.id} (${collapsedWhitespace(diagram.title)})`,
            cut,
          ),
        ),
      }),
  });
}

/**
 * What a link to one diagram carries and leaves out, as lines for standard
 * error. A count of none is left unsaid.
 */
export function shareNotice(
  diagram: string,
  cut: Omit<DiagramShare, 'model'>,
): readonly string[] {
  const left = counted([
    [cut.left.diagrams, 'other diagram'],
    [cut.left.elements, 'element'],
    [cut.left.threats, 'threat'],
    [cut.left.mitigations, 'mitigation'],
    [cut.left.assumptions, 'assumption'],
  ]);
  const modelWide = counted([
    [cut.modelThreats, 'threat'],
    [cut.modelAssumptions, 'assumption'],
  ]);
  return [
    escapedForTerminal(`note: the link holds only the diagram ${diagram}.`),
    ...(left === '' ? [] : [`note: it leaves out ${left}.`]),
    ...(modelWide === ''
      ? []
      : [
          `note: it also carries what applies to the whole model: ${modelWide}.`,
        ]),
    ...(cut.freedEnds === 0
      ? []
      : [
          cut.freedEnds === 1
            ? 'note: 1 flow end drawn away from an element on another diagram is a free end in the link, where it was drawn.'
            : `note: ${String(cut.freedEnds)} flow ends drawn away from elements on another diagram are free ends in the link, where they were drawn.`,
        ]),
  ];
}

function counted(counts: readonly (readonly [number, string])[]): string {
  const named = counts.flatMap(([count, noun]) =>
    count === 0 ? [] : [`${String(count)} ${noun}${count === 1 ? '' : 's'}`],
  );
  return named.length < 2
    ? named.join('')
    : `${named.slice(0, -1).join(', ')} and ${named.at(-1) ?? ''}`;
}

function errorLine(sentences: readonly string[]): string {
  const text = sentences.join(' ');
  return `error: ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
}
