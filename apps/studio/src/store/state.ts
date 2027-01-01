import type {
  DetectionFailure,
  ReadFailure,
  RetainedSource,
} from '@saerskriven/formats';
import {
  emptyModel,
  parseDrawnModel,
  type DiagramId,
  type ElementId,
  type Model,
  type DrawnModelInput,
  type OperationFailure,
} from '@saerskriven/model';
import { translator, type Locale, type Translator } from '@saerskriven/i18n';
import { Data, Result } from 'effect';
import {
  studioCatalogues,
  studioMessages,
  type StudioMessages,
} from '../messages/catalogues.js';
import type { RecoveryProblem } from './recovery-storage.js';

/** The file name and source stay outside model history. */
export type FileLifecycle = Data.TaggedEnum<{
  NoFile: {};
  Opened: { readonly name: string; readonly source: RetainedSource };
}>;

/**
 * Constructors for {@link FileLifecycle}, plus Effect's `$is` and `$match`
 * helpers.
 */
export const FileLifecycle = Data.taggedEnum<FileLifecycle>();

/**
 * Why the studio refused an operation or could not keep its data. `Save` is
 * the one that later changes leave standing ({@link State}), since the file
 * still lacks the work.
 */
export type StudioFailure = Data.TaggedEnum<{
  Operation: { readonly failure: OperationFailure };
  Read: {
    readonly name: string;
    readonly failure: ReadFailure | DetectionFailure;
  };
  File: { readonly reason: string };
  Save: { readonly name: string; readonly reason: string };
  RecentFileGone: { readonly name: string };
  StoredRecoveryRejected: { readonly problem: RecoveryProblem };
  RecoveryUnavailable: { readonly problem: RecoveryProblem };
}>;

/**
 * Constructors for {@link StudioFailure}, plus Effect's `$is` and `$match`
 * helpers.
 */
export const StudioFailure = Data.taggedEnum<StudioFailure>();

/** A save that was refused. */
export type FailedSave = Extract<StudioFailure, { _tag: 'Save' }>;

/** The field open over one canvas element. */
export type InlineEditor = {
  readonly kind: 'name' | 'note';
  readonly elementId: ElementId;
};

/**
 * The model, history, transient view state, file, and recovery status.
 * `activeDiagram` is undefined until a diagram is chosen, and
 * `modelPanel` is whether the panel shows the model rather than the selection.
 * `recoveryUnread` is whether the snapshot found at startup could not be read,
 * or was left unrestored because the last restore was not seen to finish
 * drawing, and no recovery write has replaced it since. `lastFailure` is the
 * refusal shown, and `failedSave` the save that has been refused and neither
 * dismissed nor followed by one that went through, which is shown again once
 * another refusal is put away. `sitting` counts the models this tab has opened
 * or followed another tab to, so that what a view keeps for one is not shown
 * over the next: a save under another name keeps the count, and a model of the
 * same name does not.
 */
export type State = {
  readonly present: Model;
  readonly past: readonly Model[];
  readonly future: readonly Model[];
  readonly saved: Model;
  readonly activeDiagram: DiagramId | undefined;
  readonly selection: readonly ElementId[];
  readonly modelPanel: boolean;
  readonly inlineEditor: InlineEditor | undefined;
  readonly file: FileLifecycle;
  readonly lastFailure: StudioFailure | undefined;
  readonly failedSave: FailedSave | undefined;
  readonly recoveryCurrent: boolean;
  readonly recoveryUnread: boolean;
  readonly sitting: number;
};

/** The name the placeholder model carries, before any locale is chosen. */
export const untitledModel = 'Untitled';

/**
 * The open file's name, or `untitled` while there is none. A caller with a
 * translator passes the name in the active locale.
 */
export function nameOf(
  file: FileLifecycle,
  untitled: string = untitledModel,
): string {
  return FileLifecycle.$match(file, {
    NoFile: () => untitled,
    Opened: ({ name }) => name,
  });
}

const placeholderDocument = (t: Translator<StudioMessages>['t']) =>
  ({
    metadata: {
      title: t('defaults.untitled-model'),
      owner: '',
      description: '',
      contributors: [],
    },
    diagrams: [
      {
        id: 'placeholder-diagram',
        title: t('defaults.untitled-diagram'),
        elements: [
          {
            kind: 'actor',
            id: 'placeholder-actor',
            name: t('defaults.start-actor'),
            description: '',
            outOfScope: false,
            reasonOutOfScope: '',
            position: { x: 40, y: 40 },
            size: { width: 100, height: 60 },
          },
          {
            kind: 'store',
            id: 'placeholder-store',
            name: t('defaults.start-store'),
            description: '',
            outOfScope: false,
            reasonOutOfScope: '',
            position: { x: 280, y: 40 },
            size: { width: 100, height: 60 },
          },
          {
            kind: 'flow',
            id: 'placeholder-flow',
            name: t('defaults.start-flow'),
            description: '',
            outOfScope: false,
            reasonOutOfScope: '',
            source: { kind: 'attached', element: 'placeholder-actor' },
            target: { kind: 'attached', element: 'placeholder-store' },
            waypoints: [],
            bidirectional: false,
          },
        ],
      },
    ],
    threats: [
      {
        id: 'placeholder-threat',
        number: 1,
        title: t('defaults.start-threat'),
        category: { methodology: 'STRIDE', category: 'tampering' },
        severity: 'medium',
        status: 'open',
        description: '',
        elements: ['placeholder-actor'],
        appliesToModel: false,
      },
    ],
    lastIssuedThreatNumber: 1,
    mitigations: [],
    assumptions: [],
  }) satisfies DrawnModelInput;

const placeholders = new Map<Locale, Model>();

/**
 * The editable model shown before a file or recovery snapshot opens, its
 * names written in `locale`. Each locale has one, so it can be told by
 * identity ({@link isPlaceholder}).
 */
export function placeholderIn(locale: Locale): Model {
  const known = placeholders.get(locale);
  if (known !== undefined) {
    return known;
  }
  const { t } = translator(studioMessages, studioCatalogues, locale);
  const made = Result.getOrElse(
    parseDrawnModel(placeholderDocument(t), 'diagram'),
    () => emptyModel,
  );
  placeholders.set(locale, made);
  return made;
}

/** Whether `model` is what {@link placeholderIn} gives for some locale, unchanged. */
export function isPlaceholder(model: Model | undefined): boolean {
  return [...placeholders.values()].some((made) => made === model);
}

/** Starts a clean session with empty history and transient state. */
export function initialState(model: Model): State {
  return {
    present: model,
    past: [],
    future: [],
    saved: model,
    activeDiagram: undefined,
    selection: [],
    modelPanel: false,
    inlineEditor: undefined,
    file: FileLifecycle.NoFile(),
    lastFailure: undefined,
    failedSave: undefined,
    recoveryCurrent: false,
    recoveryUnread: false,
    sitting: 0,
  };
}
