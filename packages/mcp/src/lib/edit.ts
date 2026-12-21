import {
  divergenceLines,
  divergenceSchema,
  featuresLostByEdit,
  quotedForTerminal,
  retainedSource,
  unreadByThisVersion,
  writeThrough,
  writtenSaerskrivenYamlVersion,
  type DetectedRead,
  type Divergence,
} from '@saerskriven/formats';
import {
  recordReferenceSchema,
  threatSchema,
  type Model,
  type RecordReference,
  type Threat,
} from '@saerskriven/model';
import { Result, pipe } from 'effect';
import { z } from 'zod';
import { divergenceOutputSchema } from './divergence-output.js';
import {
  applyEdits,
  mergeReportSchema,
  modelEditSchema,
  renderRefusedEdit,
  type MergeReport,
} from './edits.js';
import { besideAsYaml } from './import.js';
import { savedVersion } from './reading.js';
import { threatHeadingLine } from './threat-rows.js';
import {
  movedToVersion3Lines,
  namedFile,
  readBoundPhrase,
  renderWriteFailure,
  renderWriteReport,
  replacedFile,
  revisionArgumentSchema,
  serialized,
  unchangedSince,
  WriteFailure,
  writeReportSchema,
} from './write.js';
import {
  readModelFile,
  renderWorkspaceFailure,
  resultPath,
  type ModelWorkspace,
  type ReadModelFile,
} from './workspace.js';

export const editArgumentsSchema = revisionArgumentSchema.extend({
  edits: z
    .array(modelEditSchema)
    .min(1)
    .describe(
      'The edits to apply, in order. The batch is all or nothing: the first edit the model refuses stops it and nothing is written.',
    ),
  dropUndeclared: z
    .boolean()
    .default(false)
    .describe(
      'Whether to write a file holding what this version of saer cannot read, a key the wire schema does not declare or an accent value the model has no key for, dropping it. Left false, such a file is refused and nothing is written.',
    ),
});

export type EditArguments = z.infer<typeof editArgumentsSchema>;

export const editResultSchema = writeReportSchema.extend({
  applied: z.int().positive(),
  culled: z
    .array(recordReferenceSchema)
    .describe(
      'The mitigations and assumptions the file held before the batch that the batch culled by taking away their last reference: a threat link, or for an assumption its model link.',
    ),
  culledThreats: z
    .array(threatSchema)
    .describe(
      'The threats the file held before the batch that the batch culled by taking away their last reference, an element attachment or the model link, each as it stood before it went.',
    ),
  dropped: z
    .array(divergenceSchema)
    .describe(
      'What the file held that this version of saer cannot read and the write dropped, as `dropUndeclared` allowed: each key the wire schema does not declare, by its path, and each accent value the model has no key for, by its element.',
    ),
  merged: z
    .array(mergeReportSchema)
    .describe(
      'Each `merge_elements` edit of the batch, in order: the element merged, the element kept, the diagrams whose drawing of the merged element moved onto the kept one or was dropped where the kept one was already drawn, and the threats, assumptions and flows that moved with it.',
    ),
  movedToVersion3: z
    .boolean()
    .describe(
      'Whether the batch moved a Saerskriven YAML file read as version 1 or 2 to version 3, by making the model hold what version 2 cannot. A release that reads only versions 1 and 2 refuses the file whole from then on. Always false for a file read as version 3, and for a Threat Dragon file.',
    ),
});

/** {@link editResultSchema} as the tool advertises it. */
export const editOutputSchema = editResultSchema.extend({
  divergences: z.array(divergenceOutputSchema),
  dropped: z
    .array(divergenceOutputSchema)
    .describe(editResultSchema.shape.dropped.description ?? ''),
});

export type EditResult = z.infer<typeof editResultSchema>;

export const editDescription = [
  'Apply an ordered batch of edits to an existing model file and save it in its own format. Saerskriven YAML is written as version 2, whichever version it was read from, while version 2 holds the model, and as version 3 once it holds an element on several diagrams, a flow end drawn away from its element, or a relationship list naming an element of another diagram. A release that reads only versions 1 and 2 refuses a version 3 file whole, and `movedToVersion3` says when a batch moved the file there.',
  'The batch is all or nothing: the first refused edit stops it and nothing is written, and the error names its index and reason.',
  "The ids in a boundary's or a flow's relationship lists, a threat's or an assumption's `elements`, and a mitigation's or an assumption's `threats` may name what a later edit of the batch adds: they are checked after the last edit, and one still naming nothing, or the wrong kind, refuses the edit that stored it. Every other check, an id already naming the wrong kind and flow ends included, runs as its edit does.",
  `A batch that would take the file past ${readBoundPhrase}, is refused: make a smaller change rather than retrying.`,
  "Each edit is an object with `op` and that op's fields.",
  '`add_element` creates an element with its first placement, last on its diagram, and the optional security facts and boundary relationships of its kind. A flow or a text note may have an empty name, or white space alone, stored as empty; every other kind refuses one, here and in `rename_element`. It refuses a flow end `reconnect_flow` would refuse. `set_element_properties` patches only those facts and relationships: the element id and `properties`, with the kind and the fields to change; there is no text note variant. Omitted fields stay, `unset` clears fields back to not recorded, and a field both set and unset is refused. False, empty text and empty lists are recorded values.',
  "`add_relationship` and `remove_relationship` change one id, `related`, in one `list`: a boundary's `containedElements` or `crossingFlows`, or a flow's `trustBoundaryIds`. Adding appends the id, creating a list that is not recorded, and ignores an id the list holds. Removing takes out every copy, leaves an empty list, still recorded, after the last, and ignores an id it does not hold. The list on the other side is not changed. A list the kind does not hold is refused.",
  "`set_element_details` sets any of `description`, `links`, `tags`, `outOfScope` and `reasonOutOfScope` on any kind; omitted fields stay, and `outOfScope: false` keeps the reason. `rename_element` changes the name alone and `edit_note` a text note's text alone. These three and `set_element_properties` keep every placement.",
  '`set_accent` gives every element in `elements` the `accent` key, or clears it with `none`; `add_element` and `place_element` take `accent` on every kind. An accent only draws an element strong or light in one of four colours. Only the native YAML format holds accents and elements on several diagrams, so a Threat Dragon file refuses both.',
  'An element can be on several diagrams with its own geometry and accent on each; everything else is the element\'s, so other edits change it on every diagram. `place_element` puts an element the model holds on one more diagram, last there. Its `placement` follows the kind: an actor, process, store or text note a `position` and `size`, or `"auto"` for the next place on the shared grid; a trust boundary a `shape`; a flow a `source`, a `target` and optional `waypoints`, each end `{}` or a pinned `side` where its element is on that diagram, else the `position` it is drawn at. A flow end there drawn away from the element attaches to it. It refuses an element already there and geometry the kind does not take. `unplace_element` takes an element off one diagram, keeping its threats and other placements, so nothing is culled; a flow there attached to it stays attached, its end drawn away at the element\'s anchor there. It refuses the last diagram: use `remove_element`. To move an element to another diagram keeping its id and threats, `place_element` it there and `unplace_element` it from the first in one batch. Its flows stay where they are, drawn away from it on the first diagram, so place and unplace them too. `move_element`, `resize_element`, `set_boundary_shape`, `set_accent`, `set_flow_waypoints`, `reconnect_flow` and `set_flow_end_position` take `diagram`, the drawing to change, needed only for an element on several diagrams, which they refuse without it, naming the diagrams. Every `diagram` but that of `add_diagram`, the new id, names a diagram the model holds by its id, or by its exact title where no diagram has that id; a title several diagrams have is refused, naming their ids.',
  '`merge_elements` merges `element` into `into`, two elements of one kind that stand for the same thing, such as per-diagram copies. `into` keeps its id, name, details and security facts, and takes the links and tags of `element` after its own, once each, and each of its relationship lists the ids of the same list of `element` after its own, once each and never naming `into`; the model no longer holds `element`, whose other details are dropped. Every threat, assumption, flow end and relationship list naming `element` names `into` instead, once each. Each drawing of `element` becomes a drawing of `into` with its geometry and accent, except on a diagram already drawing `into`, where it is dropped and its flows there attach to `into`. Nothing is culled. It refuses one id as both, two kinds, a flow joining the two, and two flows that do not join the same two elements in the same direction: merge their ends first. `merged` lists, for each merge, the diagrams its drawing moved on and was dropped on, and the threats, assumptions and flows that moved. A merge leaving `into` on several diagrams moves a version 2 file to version 3.',
  "`remove_element` deletes an element from the model and every diagram, culling the threats and assumptions it was the last reference of. Its flows stay, each attached end freed at its anchor on each diagram: the centre of an actor, process, store, text note or box boundary, the first point of a curve, or for a removed flow its first bend, else its first free end, else the origin. `move_element` translates by `offset`; an attached flow end stays on its element. `resize_element` sizes an actor, process, store, text note or box boundary, never a flow or a curve. `set_boundary_shape` makes a boundary a box or a curve and keeps its relationships, so nothing moves in or out. `set_flow_waypoints` replaces every bend. `reconnect_flow` attaches one end to an actor, process or store of the diagram it changes, never to the element at the other end. The end reaches that element on every diagram of the flow, and `anchor` pins its side on the changed diagram alone: another diagram placing the element leaves the side to the renderer, and one that does not draws the end away from it where it was. `set_flow_end_position` frees an attached end, at `position` on the changed diagram and where it was drawn on every other, or moves a free end. `reverse_flow` swaps the ends, with their sides or positions, and reverses the bends. `route_flows` draws the flows of `diagram`, all or the `flows` named and those with an end on `elements`, with horizontal and vertical segments: each end on an element is pinned to a side, bends are replaced, and boxes not at a flow's ends are avoided where there is a way round. Free and drawn-away ends keep their points and other flows their bends. The `drawing` section of saer_coverage counts the crossings left. `lay_out_diagram` sets the actors, processes, stores, notes and box boundaries of `diagram`, all or the `elements` named less those `pinned`, in layers along `direction` (`right` or `down`), inside and outside each box boundary, sizes each box boundary to fit, then routes every flow there as `route_flows` does. No element moves into or out of a boundary, and kept elements and free or drawn-away ends stay put as obstacles. Both give the same result for the same drawing every time. `remove_diagram` removes only an empty diagram: unplace what is also on another diagram and remove the rest first.",
  "No edit reorders elements or diagrams, changes an element's kind, or changes an id.",
  'Pass the `revision` of your latest read, in the same turn: a changed file is refused, so read again and reconsider the edit. The file is hashed again just before it is replaced, which is no lock: a save landing in between is overwritten.',
  "A mitigation is added on at least one threat, and an assumption on at least one threat or element or on the model. `link_mitigation`, `unlink_mitigation`, `link_assumption` and `unlink_assumption` take the record id and a threat id, `link_assumption_to_element` and `unlink_assumption_from_element` the assumption id and an element id, on every diagram the element is on, and `link_assumption_to_model` and `unlink_assumption_from_model` the assumption id. `set_mitigation_status` and `set_assumption_status` change that status alone, never a threat's. `add_assumption` starts `unconfirmed`, on no element and not on the model, where those fields are omitted. `replace_assumption` takes the whole record, `appliesToModel` included, and keeps its element links where `elements` is omitted.",
  '`set_threat_details` changes any of `title` and `description`, `set_mitigation_details` any of `title` and `prose`, and `set_assumption_details` the `prose`, keeping every other field and link. The replace ops take the whole record, so use these to change one text.',
  "A mitigation's references are its threat links, and an assumption's its threat, element and model links. An edit taking a record's last reference away, by removing or unlinking the last threat or element it links, unlinking its model link, or a replace leaving none, removes the record in that edit. `culled` lists, once each, every record the file held before the batch that the batch culled, even one added back later, but not one `remove_mitigation` or `remove_assumption` removed, nor one the batch added.",
  "A threat's references are the elements it attaches to and `appliesToModel`. `link_threat_to_model` and `unlink_threat_from_model` take the threat id. `add_threat` starts not on the model where that field is omitted, and `replace_threat` takes the whole record, `appliesToModel` included. An edit taking a threat's last reference away (`detach_threat`, `remove_element` on its last element, `unlink_threat_from_model` with no element left, or a `replace_threat` leaving none) removes it with the cascade of `remove_threat`. A threat on the model stays when its last element goes, a threat the file already held with no reference stays, and no read culls one. `culledThreats` lists culled threats as `culled` does, but not one `remove_threat` removed.",
  'Never supply threat numbers: the model assigns unique numbers on add and keeps them on replace.',
  '`links`, on an element, threat, mitigation or assumption, point to pages outside the model, and nothing fetches them. `tags`, on an element or threat, mark sets it belongs to, are trimmed, kept once each, and change no status, flag or coverage. Each add op takes them; `set_element_details` and the replace ops replace a list whole, `[]` emptying it and a replace omitting it keeping it. A link is no reference, so emptying the list culls nothing.',
  'A file holding what this release of saer cannot read, a key the wire schema does not declare or an accent value the model has no key for, which a read reports as divergences, is refused, naming a key by its path and an accent by its element, since the write would drop them. Upgrade saer, or pass `dropUndeclared: true` and find each one dropped under `dropped`.',
  'A Threat Dragon file refuses a batch that makes the model hold what the format does not keep as designed, such as a link, a tag, an assumption, an accent, a titled or second mitigation, a mitigation status its threat status does not give, a threat on the model or a boundary, an element on two diagrams, a size under 10 or a diagram id that is not a whole number. The refusal names each and writes nothing: convert the file with saer_import, which writes it beside itself as .yaml, and edit that. What a write still rounds or renumbers comes back in its divergences.',
  'Use saer_create for a new model and saer_import for a foreign file.',
].join(' ');

/** Validate the revision and batch, then check the revision again before replacement. */
export function editModel(
  workspace: ModelWorkspace,
  args: EditArguments,
): Result.Result<EditResult, readonly string[]> {
  return pipe(
    namedFile(workspace, args.file),
    Result.mapError(renderWriteFailure),
    Result.flatMap((named) =>
      Result.mapError(
        readModelFile(named.workspace, named.file),
        renderWorkspaceFailure,
      ),
    ),
    Result.flatMap((read) =>
      Result.mapError(
        unchangedSince(resultPath(workspace, read.path), args.revision, read),
        renderWriteFailure,
      ),
    ),
    Result.flatMap((read) =>
      Result.mapBoth(droppable(workspace, read, args.dropUndeclared), {
        onFailure: renderWriteFailure,
        onSuccess: (dropped) => ({ read, dropped }),
      }),
    ),
    Result.flatMap(({ read, dropped }) =>
      Result.mapBoth(applyEdits(read.read.model, args.edits), {
        onFailure: renderRefusedEdit,
        onSuccess: (batch) => ({ read, batch, dropped }),
      }),
    ),
    Result.flatMap((edited) =>
      Result.mapBoth(kept(workspace, edited.read, edited.batch.model), {
        onFailure: renderWriteFailure,
        onSuccess: () => edited,
      }),
    ),
    Result.flatMap(({ read, batch, dropped }) =>
      saved(workspace, read, batch.model, {
        applied: args.edits.length,
        culled: [...batch.culled],
        culledThreats: [...batch.culledThreats],
        merged: [...batch.merged],
        dropped: [...dropped],
        movedToVersion3: movedToVersion3(read.read, batch.model),
      }),
    ),
  );
}

/** The edited file as the lines its text result carries. */
export function renderEdit(result: EditResult): readonly string[] {
  return [
    `edits applied: ${String(result.applied)}`,
    ...movedToVersion3Lines(result.movedToVersion3),
    ...(result.merged.length === 0
      ? []
      : ['merged:', ...result.merged.map(mergedLine)]),
    'culled:',
    ...(result.culled.length === 0
      ? ['No record culled.']
      : result.culled.map(culledLine)),
    'threats culled:',
    ...(result.culledThreats.length === 0
      ? ['No threat culled.']
      : result.culledThreats.map(culledThreatLine)),
    'dropped:',
    ...(result.dropped.length === 0
      ? ['Nothing dropped.']
      : divergenceLines(result.dropped)),
    ...renderWriteReport(result),
  ];
}

function mergedLine(merge: MergeReport): string {
  return `element ${quotedForTerminal(merge.element)} into ${quotedForTerminal(merge.into)}: placement moved on ${listed(merge.movedOn)}, placement dropped on ${listed(merge.droppedOn)}, threats moved ${listed(merge.threats)}, assumptions moved ${listed(merge.assumptions)}, flows moved ${listed(merge.flows)}`;
}

function listed(ids: readonly string[]): string {
  return ids.length === 0
    ? 'none'
    : ids.map((id) => quotedForTerminal(id)).join(', ');
}

function culledLine(record: RecordReference): string {
  return `${record.kind} ${quotedForTerminal(record.id)}`;
}

function culledThreatLine(threat: Threat): string {
  return `threat ${threatHeadingLine(threat)}`;
}

function movedToVersion3(read: DetectedRead, model: Model): boolean {
  return (
    read.format === 'saerskriven-yaml' &&
    read.statedVersion < 3 &&
    writtenSaerskrivenYamlVersion(model) === 3
  );
}

function kept(
  workspace: ModelWorkspace,
  read: ReadModelFile,
  model: Model,
): Result.Result<void, WriteFailure> {
  const source = retainedSource(read.read);
  const features = featuresLostByEdit(source, read.read.model, model);
  if (features.length === 0) {
    return Result.succeed(undefined);
  }
  const file = resultPath(workspace, read.path);
  return Result.fail(
    WriteFailure.NotKept({
      file,
      format: source.format,
      features,
      target: besideAsYaml(file),
    }),
  );
}

function droppable(
  workspace: ModelWorkspace,
  read: ReadModelFile,
  drop: boolean,
): Result.Result<readonly Divergence[], WriteFailure> {
  const dropped = read.read.divergences.filter(unreadByThisVersion);
  return dropped.length === 0 || drop
    ? Result.succeed(dropped)
    : Result.fail(
        WriteFailure.WouldDrop({
          file: resultPath(workspace, read.path),
          dropped,
        }),
      );
}

function saved(
  workspace: ModelWorkspace,
  read: ReadModelFile,
  model: Model,
  batch: Pick<
    EditResult,
    | 'applied'
    | 'culled'
    | 'culledThreats'
    | 'merged'
    | 'dropped'
    | 'movedToVersion3'
  >,
): Result.Result<EditResult, readonly string[]> {
  const file = resultPath(workspace, read.path);
  return pipe(
    serialized(file, () => writeThrough(model, retainedSource(read.read))),
    Result.flatMap((written) =>
      Result.map(
        replacedFile({ file, path: read.path }, written.output, read.revision),
        (revision): EditResult => ({
          file,
          format: read.read.format,
          ...savedVersion(read.read.format, model),
          revision,
          ...batch,
          divergences: [...written.divergences],
        }),
      ),
    ),
    Result.mapError(renderWriteFailure),
  );
}
