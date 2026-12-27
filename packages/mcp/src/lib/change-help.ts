import { z } from 'zod';
import {
  helpTopics,
  kindsTaking,
  recordKinds,
  topicJsonSchema,
  type HelpTopic,
} from './change.js';
import { compactType, fieldNotes, propertiesOf } from './compact-type.js';

export const changeDescription = [
  'Apply an ordered, all-or-nothing batch of changes to one model file, in its own format.',
  '`put` with `record` and `id` creates the record or patches only the fields given. `remove` deletes one, culling what it was the last reference of. The other ops change a drawing.',
  'Before your first change of a kind, call saer_change_help with its topic for fields and rules. Add a diagram before what it draws and a flow after its ends; other links may name what a later change adds. A refusal names the change and writes nothing. The result numbers new threats and names drawing problems.',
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
      fields: z
        .string()
        .describe('The fields a change takes, as a TypeScript-like type.'),
    }),
  ),
});

export type ChangeHelpResult = z.infer<typeof changeHelpResultSchema>;

export const changeHelpDescription =
  'The fields and rules of saer_change for the topics named: a record a `put` writes, `remove`, or a drawing op. Fields sharing a type are written together. Reads no file.';

const shortestId = 'An `id` has at least two characters.';

const lists = 'A list given replaces the held one, and `[]` empties it.';

const culling =
  "A record goes with its last reference: a threat's are its `elements` and `appliesToModel`, a mitigation's its `threats`, an assumption's its `threats`, `elements` and `appliesToModel`. `culled` and `culledThreats` list what went this way.";

const elementRemoval =
  'Removing an element deletes it from every diagram, culls the threats and assumptions it was the last reference of, and keeps its flows, each attached end freed at its anchor.';

const onDiagram =
  '`diagram` names the drawing to change, by id or by exact title, and is needed only for an element on several diagrams, which the op refuses without it, naming them.';

const byIdOrTitle = '`diagram` is a diagram id or an exact title.';

const accents = '`s1` to `s4` are strong accents, `l1` to `l4` light.';

const rules: Record<HelpTopic, readonly string[]> = {
  element: [
    shortestId,
    'The first line of `fields` is for every kind, and each line after it adds the fields of the kinds it names.',
    'A new element takes `kind`, `name` (empty only for a flow or a text note), `diagram`, which draws it last, and, by its kind, `placement`, `shape`, or `source` and `target`. To draw without coordinates, end the batch with one lay_out_diagram, whose `contain` says what each boundary is to hold. For a new diagram, give `"auto"` for every `placement` and `shape`. To add to a drawing, put each part `{beside}` what it has a flow with, "auto" for one a new boundary will hold, and name the new parts in `elements`, which leaves the rest alone.',
    'A flow end attaches only to an actor, process or store its diagram draws, never to the element at the other end; `away` draws an end on an element this diagram does not draw.',
    'A box boundary holds what is drawn wholly inside it, and a curve nothing; `containedElements`, `crossingFlows` and `trustBoundaryIds` add what the drawing does not show.',
    'A held element takes any field its kind has but `placement`, `source` and `target`: move it with place_element, move_element, reconnect_flow or set_flow_end_position. Its kind and id never change. False, empty text and empty lists are recorded values.',
    lists,
    '`accent` `none` clears it.',
    accents,
    elementRemoval,
    'A Threat Dragon file refuses what it does not keep (an accent, a link, a tag, an element on two diagrams): convert it with saer_new `import` and change the copy.',
  ],
  threat: [
    shortestId,
    'A new threat takes `title`, `category`, `severity`, `status`, `description` and `elements`, the element ids it attaches to. The model numbers it; a number is never given and never changes. A held threat keeps every field left out.',
    lists,
    culling,
  ],
  mitigation: [
    shortestId,
    "A new mitigation takes `title`, `prose`, `status` and `threats`, at least one threat id. A held one keeps every field left out. A mitigation status never changes a threat's.",
    lists,
    culling,
  ],
  assumption: [
    shortestId,
    'A new assumption takes `prose` and at least one of `threats`, `elements` or `appliesToModel`; its `status` left out is unconfirmed. A held one keeps every field left out.',
    lists,
    culling,
  ],
  diagram: [
    'A new id adds an empty diagram, a held one is retitled. Only an empty diagram is removed: unplace_element what is also drawn elsewhere and remove the rest first.',
  ],
  metadata: [
    'Describes the model and takes no `id`. `contributors` replaces the whole list; a field left out keeps its value.',
  ],
  remove: ['Deletes the `record` with that `id`.', elementRemoval, culling],
  place_element: [
    'Draws an element the model holds on one more diagram, last there. Without a `placement` it is drawn as on the first diagram that has it: place, size, shape, bends and accent. Refuses an element already there. An element on two diagrams takes a Saerskriven YAML file to version 3.',
    'To move elements to another diagram, or split one, with their ids and threats: in one batch, place each there without a `placement`, flows after their ends, then unplace_element each that is to leave the first. lay_out_diagram closes the gaps.',
    'A `placement` follows the kind: an actor, process, store or text note a `position` and `size`, or `"auto"` for the next clear place outside every box boundary; a trust boundary a `shape`, or `"auto"` for an empty box above the drawing; a flow a `source`, a `target` and optional `waypoints`, each end `{}` or a pinned `side` where its element is on that diagram, and otherwise the `position` it is drawn at. Which elements a flow joins never differs between diagrams.',
    byIdOrTitle,
    accents,
  ],
  unplace_element: [
    "Takes an element off one diagram, keeping its threats and other drawings, so nothing is culled; a flow there attached to it stays attached, its end drawn away at the element's anchor. Refuses the last diagram: remove the element instead.",
    byIdOrTitle,
  ],
  merge_elements: [
    '`element` merges into `into`, two elements of one kind standing for the same thing. `into` keeps its id, name, details and facts, and takes the links, tags and relationship ids of `element` after its own, once each. Every threat, assumption, flow end and relationship list naming `element` names `into` instead. Each drawing of `element` becomes one of `into`, except on a diagram already drawing `into`, where it is dropped. Nothing is culled. Refuses one id as both, two kinds, a flow joining the two, and two flows not joining the same two elements the same way. `merged` reports what moved.',
  ],
  move_element: [
    'Moves an element alone, by `offset` or to a `position`: a boundary leaves behind what it holds, and an attached flow end stays on its element.',
    onDiagram,
  ],
  resize_element: [
    'Sizes an actor, process, store, note or box boundary, never a flow or a curve.',
    onDiagram,
  ],
  set_boundary_shape: [
    'Makes a trust boundary a box or a curve and keeps its relationships, so nothing moves in or out.',
    onDiagram,
  ],
  set_accent: [
    'Gives every element in `elements` the `accent`, or clears it with `none`. Only Saerskriven YAML holds accents.',
    accents,
    onDiagram,
  ],
  set_flow_waypoints: ['Replaces every bend of a flow.', onDiagram],
  set_flow_direction: [
    'Sets whether data moves both ways along a flow; the flow keeps its id and threats.',
  ],
  reconnect_flow: [
    'Attaches one end (`side`) to an actor, process or store, `endpoint`, of the diagram it changes, never to the element at the other end. The end reaches that element on every diagram of the flow, and `anchor` pins its side on the changed diagram alone, or is left to the renderer.',
    onDiagram,
  ],
  set_flow_end_position: [
    'Frees an attached end at `position` on the changed diagram, and where it was drawn on every other, or moves a free end.',
    onDiagram,
  ],
  reverse_flow: [
    "Swaps a flow's ends, with their sides or positions, and reverses its bends.",
  ],
  route_flows: [
    "Draws the flows of `diagram`, all or the `flows` named and those with an end on `elements`, with horizontal and vertical segments: each attached end pinned to a side, bends replaced, and boxes not at a flow's ends avoided where there is a way round. Free and drawn-away ends keep their points. saer_report `coverage` with section `drawing` counts the crossings left.",
    byIdOrTitle,
  ],
  lay_out_diagram: [
    'Sets the actors, processes, stores, notes and box boundaries of `diagram`, all or the `elements` named less those `pinned`, in layers along `direction` (default right), inside and outside each box boundary, sizes each box boundary to fit, then routes the flows as route_flows does. A boundary named moves with all it holds, and a curve stays, its two sides laid out apart. Laying out again changes nothing.',
    'With `elements`, only the flows this moves, blocks or pushes aside are routed and all else stays as drawn, which is how to add parts to a drawing somebody arranged.',
    '`contain` says which elements each box boundary is to hold: the layout draws them inside it, out of any boundary that does not hold that one, and nothing it does not name moves into or out of a boundary. It changes the drawing alone, never `containedElements`.',
    byIdOrTitle,
  ],
  add_relationship: [
    "Appends `related` to one `list` of `element`: a boundary's `containedElements` or `crossingFlows`, or a flow's `trustBoundaryIds`, creating a list that is not recorded and ignoring an id it holds. The list on the other side is not changed.",
  ],
  remove_relationship: [
    'Takes every copy of `related` out of one `list` of `element`, leaving an empty list, still recorded, after the last, and ignoring an id it does not hold.',
  ],
};

/**
 * The fields and rules of each topic named, in the order named. A sentence
 * several of the topics share is said by the first of them alone.
 */
export function changeHelp(args: ChangeHelpArguments): ChangeHelpResult {
  const said = new Set<string>();
  const unsaid = (sentence: string): boolean =>
    !said.has(sentence) && said.add(sentence).has(sentence);
  return {
    topics: [...new Set(args.topics)].map((topic) => ({
      topic,
      rules: [...rules[topic], ...fieldNotes(topicJsonSchema(topic))]
        .filter(unsaid)
        .join(' '),
      fields: topicFields(topic),
    })),
  };
}

/**
 * A topic's fields as a type. Those of an element that only some kinds take
 * follow it, a line for each set of kinds.
 */
function topicFields(topic: HelpTopic): string {
  const schema = topicJsonSchema(topic);
  if (topic !== 'element') {
    return compactType(schema);
  }
  const fields = Object.entries(propertiesOf(schema));
  const only = (kinds: string | undefined) => ({
    ...schema,
    properties: Object.fromEntries(
      fields.filter(([name]) => kindsTaking.get(name)?.join(', ') === kinds),
    ),
  });
  const sets = new Set(
    fields.flatMap(([name]) => kindsTaking.get(name)?.join(', ') ?? []),
  );
  return [
    compactType(only(undefined)),
    ...[...sets].map((kinds) => `${kinds}: ${compactType(only(kinds))}`),
  ].join('\n');
}

/** The help as the lines its text result carries. */
export function renderChangeHelp(result: ChangeHelpResult): readonly string[] {
  return result.topics.flatMap(({ topic, rules: said, fields }) => [
    `${topic}:`,
    said,
    `fields: ${fields}`,
  ]);
}
