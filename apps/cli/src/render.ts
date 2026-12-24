import type { RenderTheme, UnplacedEndpoint } from '@saerskriven/canvas';
import {
  collapsedWhitespace,
  escapedForTerminal,
  quotedForTerminal,
} from '@saerskriven/formats';
import {
  defaultLocale,
  locales,
  supportedLocale,
  type Locale,
} from '@saerskriven/i18n';
import {
  chosenDiagram,
  DiagramChoiceFailure,
  modelTags,
  type Diagram,
  type Model,
} from '@saerskriven/model';
import {
  diagramOptionsSchema,
  renderRegister,
  registerOptionsSchema,
  markdownOptionsSchema,
  renderSvg,
  renderTypst,
  renderUndrawnWarning,
  renderUnplacedWarning,
  type ThemeRead,
} from '@saerskriven/render';
import { Result } from 'effect';
import { z } from 'zod';
import { runtimeAssets } from './assets.js';
import { writeFile } from './files.js';
import { readModel } from './input.js';
import {
  delivered,
  lines,
  usageError,
  type CommandOutcome,
  type CommandOutput,
} from './outcome.js';
import { compilePdf } from './pdf.js';
import { drawPng } from './png.js';
import { commandTheme, themeWarnings } from './theme.js';

/** Validated arguments for the render command. */
export const renderOptionsSchema = registerOptionsSchema.extend({
  threatLabels: diagramOptionsSchema.shape.showThreatLabels,
  theme: z.string().optional(),
  styled: z.boolean().optional(),
  includeDiagrams: markdownOptionsSchema.shape.includeDiagrams,
  stylesheet: z.boolean().optional(),
  headingLevel: z.coerce
    .number({ error: 'must be a whole number from 1 to 6' })
    .pipe(registerOptionsSchema.shape.headingLevel.unwrap())
    .optional(),
  format: z.enum(['svg', 'png', 'md', 'pdf'], {
    error: 'must be svg, png, md or pdf',
  }),
  out: z.string({ error: 'must be a path, or - for standard output' }),
  diagram: z.string().optional(),
  lang: z.string().optional(),
});

/** The options a render was asked for. */
export type RenderOptions = z.infer<typeof renderOptionsSchema>;

type DiagramFormat = 'svg' | 'png';

type WholeModelFormat = Exclude<RenderOptions['format'], DiagramFormat>;

const wholeModelFormats = {
  md: 'writes the whole register',
  pdf: 'writes every diagram and the register',
} satisfies Record<WholeModelFormat, string>;

/** Runs the CLI render command, with the assets beside the built bundle. */
export function render(
  file: string,
  options: RenderOptions,
  assets: string = runtimeAssets,
): Promise<CommandOutcome> {
  return Result.match(chosenLocale(options.lang), {
    onFailure: (message) => Promise.resolve(usageError(message)),
    onSuccess: (locale) => withLocale(file, options, assets, locale),
  });
}

function withLocale(
  file: string,
  options: RenderOptions,
  assets: string,
  locale: Locale,
): Promise<CommandOutcome> {
  return Result.match(readModel(file), {
    onFailure: (outcome) => Promise.resolve(outcome),
    onSuccess: async (read) => {
      const selected = commandTheme(
        options.theme,
        options.format,
        options.styled === true,
      );
      const outcome = await projection(
        read.model,
        options,
        assets,
        selected.theme,
        locale,
      );
      const diagnostics = [
        ...selected.diagnostics,
        ...stylesheetDiagnostics(options),
      ];
      return {
        ...outcome,
        err:
          themeWarnings(options.theme, diagnostics) +
          unusedOptionWarnings(options) +
          outcome.err,
      };
    },
  });
}

function chosenLocale(lang: string | undefined): Result.Result<Locale, string> {
  if (lang === undefined) {
    return Result.succeed(defaultLocale);
  }
  const locale = supportedLocale(lang);
  return locale === undefined
    ? Result.fail(refusedLanguage(lang))
    : Result.succeed(locale);
}

function refusedLanguage(lang: string): string {
  return lines(
    `error: --lang names no supported locale: ${quoted(lang)}`,
    `  supported locales: ${locales.join(', ')}`,
  );
}

function stylesheetDiagnostics(
  options: RenderOptions,
): ThemeRead['diagnostics'] {
  return options.format === 'md' &&
    options.styled === true &&
    options.stylesheet === false &&
    options.theme !== undefined
    ? [
        {
          key: '',
          message:
            'the stylesheet is omitted, so the host CSS controls appearance',
        },
      ]
    : [];
}

function unusedOptionWarnings(options: RenderOptions): string {
  const markdown = options.format === 'md';
  const unused = [
    ['--include-diagrams', options.includeDiagrams === true && !markdown],
    ['--styled', options.styled === true && !markdown],
    ['--no-stylesheet', options.stylesheet === false && !markdown],
    ['--no-title', options.title === false && !markdown],
    ['--heading-level', options.headingLevel !== undefined && !markdown],
    ['--no-threat-labels', options.threatLabels === false && markdown],
  ] as const;
  return lines(
    ...unused.flatMap(([option, given]) =>
      given
        ? [
            `warning: ${option} changes nothing in --format ${options.format}, only in ${markdown ? 'svg, png or pdf' : 'md'}.`,
          ]
        : [],
    ),
  );
}

function projection(
  model: Model,
  options: RenderOptions,
  assets: string,
  theme: RenderTheme,
  locale: Locale,
): Promise<CommandOutcome> {
  return options.format === 'svg' || options.format === 'png'
    ? drawing(model, options.format, options, assets, theme, locale)
    : wholeModel(model, options.format, options, assets, theme, locale);
}

function wholeModel(
  model: Model,
  format: WholeModelFormat,
  options: RenderOptions,
  assets: string,
  theme: RenderTheme,
  locale: Locale,
): Promise<CommandOutcome> {
  return options.diagram === undefined
    ? document(model, format, options, assets, theme, locale).then(
        (outcome) => ({
          ...outcome,
          err: unheldTagWarning(model, options.tag) + outcome.err,
        }),
      )
    : Promise.resolve(usageError(lines(refusedDiagram(format))));
}

function unheldTagWarning(model: Model, tag: string | undefined): string {
  const held = modelTags(model);
  return tag === undefined || held.includes(tag)
    ? ''
    : lines(
        `warning: no element or threat is tagged ${quotedForTerminal(tag)}, so the register lists no threat.`,
        held.length === 0
          ? 'The model holds no tags.'
          : `The model's tags: ${held.map(escapedForTerminal).join(', ')}.`,
      );
}

function refusedDiagram(format: WholeModelFormat): string {
  return `error: --diagram chooses one diagram, and --format ${format} ${wholeModelFormats[format]}.`;
}

function document(
  model: Model,
  format: WholeModelFormat,
  options: RenderOptions,
  assets: string,
  theme: RenderTheme,
  locale: Locale,
): Promise<CommandOutcome> {
  return format === 'md'
    ? Promise.resolve(
        written(
          options.out,
          renderRegister(model, locale, {
            tag: options.tag,
            title: options.title,
            headingLevel: options.headingLevel,
            styled: options.styled,
            includeDiagrams: options.includeDiagrams,
            stylesheet: options.stylesheet,
            theme,
          }),
          '',
        ),
      )
    : compiled(model, options, assets, theme, locale);
}

async function compiled(
  model: Model,
  options: RenderOptions,
  assets: string,
  theme: RenderTheme,
  locale: Locale,
): Promise<CommandOutcome> {
  const { out } = options;
  const source = renderTypst(model, locale, theme, {
    showThreatLabels: options.threatLabels,
    tag: options.tag,
  });
  return Result.match(await compilePdf(source.typst, assets), {
    onFailure: (reason) => usageError(lines(`error: ${reason}`)),
    onSuccess: ({ pdf, undrawn }) =>
      written(
        out,
        pdf,
        unplacedWarning(source.unplaced) + undrawnWarning(undrawn),
      ),
  });
}

function drawing(
  model: Model,
  format: DiagramFormat,
  options: RenderOptions,
  assets: string,
  theme: RenderTheme,
  locale: Locale,
): Promise<CommandOutcome> {
  if (options.tag !== undefined) {
    return Promise.resolve(
      usageError(
        lines(
          `error: --tag narrows the register, and --format ${format} draws one diagram.`,
        ),
      ),
    );
  }
  return Result.match(chosenDiagram(model.diagrams, options.diagram), {
    onFailure: (failure) => Promise.resolve(usageError(refusedChoice(failure))),
    onSuccess: (diagram) =>
      drawn(
        diagram,
        model,
        format,
        options.out,
        assets,
        theme,
        locale,
        options.threatLabels,
      ),
  });
}

function drawn(
  diagram: Diagram,
  model: Model,
  format: DiagramFormat,
  out: string,
  assets: string,
  theme: RenderTheme,
  locale: Locale,
  showThreatLabels?: boolean,
): Promise<CommandOutcome> {
  return format === 'svg'
    ? Promise.resolve(
        vector(diagram, model, out, theme, locale, showThreatLabels),
      )
    : raster(diagram, model, out, assets, theme, locale, showThreatLabels);
}

function vector(
  diagram: Diagram,
  model: Model,
  out: string,
  theme: RenderTheme,
  locale: Locale,
  showThreatLabels?: boolean,
): CommandOutcome {
  const rendered = renderSvg(diagram, model, locale, theme, {
    showThreatLabels,
  });
  return written(out, rendered.svg, unplacedWarning(rendered.unplaced));
}

async function raster(
  diagram: Diagram,
  model: Model,
  out: string,
  assets: string,
  theme: RenderTheme,
  locale: Locale,
  showThreatLabels?: boolean,
): Promise<CommandOutcome> {
  return Result.match(
    await drawPng(diagram, model, assets, locale, theme, showThreatLabels),
    {
      onFailure: (reason) => usageError(lines(`error: ${reason}`)),
      onSuccess: (image) =>
        written(
          out,
          image.png,
          unplacedWarning(image.unplaced) + undrawnWarning(image.undrawn),
        ),
    },
  );
}

function unplacedWarning(unplaced: readonly UnplacedEndpoint[]): string {
  return renderUnplacedWarning(unplaced, 'en-CA');
}

function undrawnWarning(undrawn: readonly string[]): string {
  return renderUndrawnWarning(undrawn, 'en-CA');
}

function written(
  out: string,
  content: CommandOutput,
  warning: string,
): CommandOutcome {
  return delivered(out, content, warning, (path, bytes) =>
    Result.mapError(writeFile(path, bytes), (reason) => [`error: ${reason}`]),
  );
}

function refusedChoice(failure: DiagramChoiceFailure): string {
  return DiagramChoiceFailure.$match(failure, {
    NoDiagram: () =>
      lines('error: the model holds no diagram, so there is nothing to draw.'),
    SeveralDiagrams: ({ diagrams }) =>
      lines(
        'error: --diagram chooses which diagram to draw, and the model holds several:',
        ...diagramList(diagrams),
      ),
    NoDiagramNamed: ({ name, diagrams }) =>
      lines(
        `error: the model holds no diagram named ${quoted(name)}.`,
        ...diagramList(diagrams),
      ),
  });
}

/** Each diagram as one indented line of its id and title, for a refusal. */
export function diagramList(diagrams: readonly Diagram[]): readonly string[] {
  return diagrams.map((diagram) =>
    escapedForTerminal(
      `  ${diagram.id}: ${collapsedWhitespace(diagram.title)}`,
    ),
  );
}

function quoted(text: string): string {
  return JSON.stringify(text);
}
