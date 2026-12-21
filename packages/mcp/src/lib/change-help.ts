import { Result } from 'effect';
import { z } from 'zod';
import { withinBudget } from './budget.js';
import {
  helpTopics,
  recordKinds,
  topicJsonSchema,
  type HelpTopic,
} from './change.js';

export const changeDescription = [
  'Apply an ordered, all-or-nothing batch of changes to one model file, saved in its own format.',
  '`put` with `record` and `id` creates the record or patches only the fields given. `remove` deletes one, culling what it was the last reference of. The other ops change a drawing.',
  'Before your first change of a kind, call saer_change_help with its topic for the fields and rules. Links between records may name what a later change adds. A refusal names the change and writes nothing.',
].join(' ');

export const changeHelpArgumentsSchema = z.object({
  topics: z
    .array(z.enum(helpTopics))
    .min(1)
    .describe(
      `Records a \`put\` writes (${recordKinds.join(', ')}), \`remove\`, or drawing ops.`,
    ),
});

export type ChangeHelpArguments = z.infer<typeof changeHelpArgumentsSchema>;

export const changeHelpResultSchema = z.object({
  topics: z.array(
    z.object({
      topic: z.enum(helpTopics),
      rules: z.string(),
      fields: z.record(z.string(), z.unknown()),
    }),
  ),
});

export type ChangeHelpResult = z.infer<typeof changeHelpResultSchema>;

export const changeHelpDescription =
  'The fields and rules of saer_change for the topics named: a record a `put` writes, `remove`, or a drawing op. Reads no file.';

const links =
  '`links` point to pages outside the model and nothing fetches them; `tags` mark sets a record belongs to, trimmed and kept once each, and change no status, flag or coverage. A list given replaces the held one, `[]` empties it.';

const culling =
  "Taking away a record's last reference removes it: a mitigation's references are its `threats`, an assumption's its `threats`, `elements` and `appliesToModel`, and a threat's its `elements` and `appliesToModel`. `culled` and `culledThreats` list, once each, what the file held before the batch that the batch culled, but not what `remove` deleted.";

const onDiagram =
  '`diagram` names the drawing to change, by id or by exact title, and is needed only for an element on several diagrams, which the op refuses without it, naming them.';

const rules: Record<HelpTopic, string> = {
  element: [
    'A new element takes `kind` (actor, process, store, flow, trust-boundary or text), `name` (empty only for a flow or a text note) and `diagram`, and joins it last. An actor, process, store or text note takes `placement`: a `position` and `size`, or `"auto"` for the next place on the shared grid. A trust boundary takes `shape`: a box with `position` and `size`, or `{kind: "curve", waypoints}` through at least two points. A flow takes `source` and `target`, each an attached end `{kind: "attached", element}` with an optional `side`, a free end `{kind: "free", position}`, or an end `{kind: "away", element, position}` on an element this diagram does not draw, and optional `waypoints` and `bidirectional`; an end attaches only to an actor, process or store of that diagram, never to the element at the other end. Optional on every kind: `description`, `links`, `tags`, `outOfScope`, `reasonOutOfScope`, `accent` (`s1` to `s4` strong, `l1` to `l4` light), and the security facts and relationship lists of its kind (`containedElements` and `crossingFlows` on a boundary, `trustBoundaryIds` on a flow).',
    "A held element takes any of `name`, `text` (a note), the details, the security facts and relationship lists, `unset` (facts or lists to clear back to not recorded), `accent` (`none` clears it), and on a held boundary `shape` or a held flow `waypoints` and `bidirectional`, for the drawing `diagram` names. False, empty text and empty lists are recorded values. No change changes an element's kind or id, or moves a held element: use place_element, move_element, reconnect_flow or set_flow_end_position.",
    'Removing an element deletes it from every diagram and culls the threats and assumptions it was the last reference of; its flows stay, each attached end freed at its anchor. A Threat Dragon file refuses what it does not keep (an accent, a link, a tag, an element on two diagrams): convert it with saer_new `import` and change the copy.',
    links,
  ].join(' '),
  threat: [
    'A new threat takes `title`, `category` (`STRIDE/tampering` and the like, or any methodology/category for a custom one), `severity` (low, medium, high, critical or undecided), `status` (open, mitigated, transferred, avoided, accepted-risk, eliminated or not-applicable), `description` and `elements`, the element ids it attaches to, and optionally `appliesToModel`, `links` and `tags`. The model numbers it; a number is never given and never changes. A held threat takes any of those fields and keeps the rest.',
    'A threat stays while it attaches to an element or applies to the model. Taking its last reference away removes it, with every mitigation and assumption left linking nothing.',
    links,
    culling,
  ].join(' '),
  mitigation: [
    "A new mitigation takes `title`, `prose`, `status` (proposed, implemented or verified) and `threats`, at least one threat id, and optionally `links`. A held one takes any of those fields and keeps the rest. A mitigation status never changes a threat's.",
    culling,
  ].join(' '),
  assumption: [
    "A new assumption takes `prose` and at least one of `threats`, `elements` or `appliesToModel`, and optionally `status` (unconfirmed, valid or invalidated; left out, unconfirmed) and `links`. A held one takes any of those fields and keeps the rest; a held one's `elements` left out keeps its element links.",
    culling,
  ].join(' '),
  diagram: [
    'A diagram takes `id` and `title`: a new id adds an empty diagram, a held one is retitled. Removing a diagram removes only an empty one: unplace_element what is also drawn elsewhere and remove the rest first.',
  ].join(' '),
  metadata: [
    'Sets any of the model `title`, `owner`, `description` and `contributors`, which replaces the whole list; a field left out keeps its value. Takes no `id`.',
  ].join(' '),
  remove: [
    'Deletes the `record` (element, threat, mitigation, assumption or diagram) with that `id`.',
    culling,
  ].join(' '),
  place_element: [
    'Draws an element the model holds on one more diagram, last there, with its own geometry and `accent`. Its `placement` follows the kind: an actor, process, store or note a `position` and `size`, or `"auto"`; a trust boundary a `shape`; a flow a `source`, a `target` and optional `waypoints`, each end `{}` or a pinned `side` where its element is on that diagram, else the `position` it is drawn at. Refuses an element already there. To move an element to another diagram keeping its id and threats, place it there and unplace it from the first in one batch, its flows too.',
  ].join(' '),
  unplace_element: [
    "Takes an element off one diagram, keeping its threats and other drawings, so nothing is culled; a flow there attached to it stays attached, its end drawn away at the element's anchor. Refuses the last diagram: remove the element instead.",
  ].join(' '),
  merge_elements: [
    '`element` merges into `into`, two elements of one kind standing for the same thing. `into` keeps its id, name, details and facts, and takes the links, tags and relationship ids of `element` after its own, once each. Every threat, assumption, flow end and relationship list naming `element` names `into` instead. Each drawing of `element` becomes one of `into`, except on a diagram already drawing `into`, where it is dropped. Nothing is culled. Refuses one id as both, two kinds, a flow joining the two, and two flows not joining the same two elements the same way. `merged` reports what moved.',
  ].join(' '),
  move_element: [
    'Translates an element by `offset`; an attached flow end stays on its element.',
    onDiagram,
  ].join(' '),
  resize_element: [
    'Sizes an actor, process, store, note or box boundary, never a flow or a curve.',
    onDiagram,
  ].join(' '),
  set_boundary_shape: [
    'Makes a trust boundary a box or a curve and keeps its relationships, so nothing moves in or out.',
    onDiagram,
  ].join(' '),
  set_accent: [
    'Gives every element in `elements` the `accent` key (`s1` to `s4` strong, `l1` to `l4` light), or clears it with `none`. Only Saerskriven YAML holds accents.',
    onDiagram,
  ].join(' '),
  set_flow_waypoints: ['Replaces every bend of a flow.', onDiagram].join(' '),
  set_flow_direction: [
    'Sets whether data moves both ways along a flow; the flow keeps its id and threats.',
  ].join(' '),
  reconnect_flow: [
    'Attaches one end (`side` source or target) to an actor, process or store, `endpoint`, of the diagram it changes, never to the element at the other end. The end reaches that element on every diagram of the flow, and `anchor` pins its side on the changed diagram alone.',
    onDiagram,
  ].join(' '),
  set_flow_end_position: [
    'Frees an attached end at `position` on the changed diagram, and where it was drawn on every other, or moves a free end.',
    onDiagram,
  ].join(' '),
  reverse_flow: [
    "Swaps a flow's ends, with their sides or positions, and reverses its bends.",
  ].join(' '),
  route_flows: [
    "Draws the flows of `diagram`, all or the `flows` named and those with an end on `elements`, with horizontal and vertical segments: each attached end pinned to a side, bends replaced, and boxes not at a flow's ends avoided where there is a way round. Free and drawn-away ends keep their points. saer_report `coverage` with section `drawing` counts the crossings left.",
  ].join(' '),
  lay_out_diagram: [
    'Sets the actors, processes, stores, notes and box boundaries of `diagram`, all or the `elements` named less those `pinned`, in layers along `direction` (right or down), inside and outside each box boundary, sizes each box boundary to fit, then routes every flow there as route_flows does. No element moves into or out of a boundary. The same drawing always gives the same result.',
  ].join(' '),
  add_relationship: [
    "Appends `related` to one `list` of `element`: a boundary's `containedElements` or `crossingFlows`, or a flow's `trustBoundaryIds`, creating a list that is not recorded and ignoring an id it holds. The list on the other side is not changed.",
  ].join(' '),
  remove_relationship: [
    'Takes every copy of `related` out of one `list` of `element`, leaving an empty list, still recorded, after the last, and ignoring an id it does not hold.',
  ].join(' '),
};

/** The fields and rules of each topic named, in the order named. */
export function changeHelp(
  args: ChangeHelpArguments,
): Result.Result<ChangeHelpResult, readonly string[]> {
  const topics = [...new Set(args.topics)].map((topic) => ({
    topic,
    rules: rules[topic],
    fields: topicJsonSchema(topic),
  }));
  if (withinBudget(renderChangeHelp({ topics }))) {
    return Result.succeed({ topics });
  }
  const first = topics.filter((_, at) =>
    withinBudget(renderChangeHelp({ topics: topics.slice(0, at + 1) })),
  );
  return Result.fail([
    `The fields and rules of ${String(topics.length)} topics come to more than one result holds, so ask for fewer at a time: ${first.map(({ topic }) => topic).join(', ')} fit in one.`,
  ]);
}

/** The help as the lines its text result carries. */
export function renderChangeHelp(result: ChangeHelpResult): readonly string[] {
  return result.topics.flatMap(({ topic, rules: said, fields }) => [
    `${topic}:`,
    said,
    `fields: ${JSON.stringify(fields)}`,
  ]);
}
