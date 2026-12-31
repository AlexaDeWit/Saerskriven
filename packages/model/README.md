# @saerskriven/model

Zod schemas and inferred types for the threat model core: ids, geometry,
elements, their placements on diagrams, threats, mitigations, assumptions, and
model metadata. `parseModel` is the parse boundary every `Model` value comes
through: the native read and the OTM import call it, and so does
`parseDrawnModel`, the entry point of the Threat Dragon and TM-BOM reads.
`emptyModel` is the one model the package parses for you, where a model that
has not been drawn starts. Fallible exports return Effect's `Result` with a
package-owned tagged failure, and an infallible operation returns its result
bare, on the terms [`CODING.md`](../../CODING.md#error-handling) sets. Each
export's TSDoc states its behaviour.

## Elements and placements

The model holds each element once, in `elements` at its root: its id, kind,
name, description and scope, its security facts and relationship lists, a
note's text, and for a flow its direction and the element each end attaches
to, or none for a free end. A diagram holds `placements` in the order it draws
them. A placement names an element and holds what that diagram draws it with:
an optional `accent`, and the geometry the element's kind takes, `position` and
`size` for an actor, a process, a store or a note, `shape` for a trust
boundary, and for a flow its `waypoints` and, for each end, the `side` an
attached end is pinned to or the `position` it is drawn at. A placement has no
id of its own: its diagram and its element name it.

One element can stand on several diagrams. `parseModel` holds every element
to at least one placement and at most one on each diagram, each with the
geometry its kind takes. A flow end attached to an element its diagram places
holds no `position`. One attached to an element the diagram does not place is
drawn away from it, at the `position` its placement holds, and a free end
holds a `position` too. A boundary's and a flow's relationship lists name
elements anywhere in the model, and a reader of one diagram shows the members
that diagram places. `parseModel` and `parseDrawnModel` take a
`RelationshipScope`: `model`, or `diagram`, which keeps each list inside the
diagram drawing its element. Each format's read names the scope it keeps, so a
version 1 or 2 file, a Threat Dragon file and a TM-BOM import read as they
did, and the OTM import, which can place one element on several diagrams,
takes `model`.

A reader of a diagram takes its elements as it draws them: `drawnElements`
gives a diagram's elements in draw order, each a `DrawnElement`, the
element's facts with that diagram's accent and geometry inline, the shape a
version 2 file writes a diagram's elements in. A drawn flow end is `attached`,
`free`, or `away`: attached to an element the diagram does not place, and
drawn at a position. `drawnElementOn`
gives one of them, `placementOn` an element's placement on a diagram, and
`diagramsOf` the diagrams that place an element. `drawnElement` joins an
element to a placement, and `elementOf` and `placementOf` split a drawn
element back into the two. Drawing an unchanged element and placement again
gives the same object, so a store selector can compare drawn elements by
identity.

`parseDrawnModel` parses a model whose diagrams own their elements, each
drawn on the one diagram that holds it, which is the shape a file format with
no shared elements reads into. Each element moves to the root in diagram
order, and leaves its placement on its diagram. Every issue it reports points
into that input, whichever check found it, so a read names the field as the
file holds it. `atDrawnPaths` moves the issues of a model split that way back
to the paths of the input it was split from, for a read that splits a file of
its own before calling `parseModel`, as the native read does with a version 2
file.

## Text

Every string the model holds is text of a defined character set: an allowlist
of the letters, marks, numbers, punctuation, symbols and space separators
Unicode defines, tab, line feed and carriage return, and the format characters
a script owns. [`SCHEMA.md`](SCHEMA.md) states the set in full, and what it
refuses.

Which format characters that rule reaches depends on the Unicode data the
runtime carries, so
[`src/lib/text.format-characters.snapshot.txt`](src/lib/text.format-characters.snapshot.txt)
pins the set. The suite walks every Cf code point the runtime knows and
writes the accepted ones there as a file snapshot, so a Node or ICU upgrade
that moves the set arrives as a diff on that file rather than as a silent
change, and the diff is a question to answer: a character an upgrade gives a
script is a widening to keep, and one that leaves is a refusal of text a
model in the wild may already hold.

A control character or a bidirectional override from a foreign file is
refused at the parse boundary, with a path to the field that carried it,
rather than reaching a diagram. `firstRefusedCharacter` gives the index of
the first character a string carries that the rule refuses, so an editor can
point at it rather than at the field alone.

`parseDrawnModel`, which calls `parseModel`, is the whole of that gate for a
foreign file. `renameElement`, `editNote`, `setElementDetails`,
`setElementProperties`, `addDiagram`, `renameDiagram` and `setModelMetadata`
screen the strings that an editor commits after parsing, and
`selectionFragment`, `remapFragment` and `insertFragment` pass what they
produce through `parseModel`. The other edit operations take a caller's
strings as given, a model assembled in memory being the caller's to assemble.
A boundary that renders a model escapes or replaces what its output format
forbids instead of resting on this rule.

## Geometry

Every coordinate and size the model holds lies inside `geometryLimits`, both
ends included: a coordinate from -1,000,000 to 1,000,000, and a width or a
height from 1 to 1,000,000. `pointSchema` and `sizeSchema` carry the bound, so
`parseModel` refuses a number outside it with a path to the field, and a
caller validating a typed or passed number with either schema refuses the same
ones. Nothing is clamped.

`selectionFragment`, `remapFragment` and `insertFragment` pass what they
produce through `parseModel`, so a paste offset that would carry an element
past the bound is refused. The other geometry operations store the numbers a
caller hands them and what they compute from those, unchecked: a caller hands
them numbers inside the bound, and a move from a position at the edge of it
can still store one past it, which the next read refuses.

## Operations

Operations are pure functions returning new models: graph edits (add, remove,
move, resize, rename, edit Note text, set description and scope, reconnect,
set flow route and direction, free or move one flow end, reverse a flow, set a
trust boundary's shape, set an accent, set security properties), diagram
edits (add, rename, move, remove), a metadata edit, fragment edits (copy, remap,
insert), and register edits for threats (add, remove, replace, attach, detach,
link to the model, unlink from it), mitigations and assumptions (add, replace,
remove, link, unlink, set status, and for an assumption link to or unlink from
an element or the model). Coverage queries read a model without
changing it: open threats by severity, the threat count of every element, and
the threats on given diagrams. `autoPlacement` gives a position to a caller
that has none to read, as the OTM and TM-BOM imports do.

An operation that writes geometry takes, as its last argument, how many
decimals to store (`Decimals`, a whole count from 0 to 100): `addElement`,
`removeElement`, `moveElement`, `resizeElement`, `setFlowWaypoints`,
`setFlowEndPosition`, `setBoundaryShape` and `remapFragment`. Handed a count,
it rounds the numbers it writes to that many decimals, the nearest such number
with no negative zero, so a move by an offset from 123.63636363636364 lands on
128.6 at one decimal. It rounds what it writes and nothing else: a move the
positions, bends, free ends and curve points it carries and not a size, a
resize the size and not the position, and no element it was not asked about.
Rounding keeps a number inside [the bound](#geometry), whose ends are whole.
Handed no count, an operation stores what it computes, which is what a file,
the CLI and the MCP server get. A geometry edit that would store every number
as it already is returns the model it was given, at a count or at none.
`setFlowWaypoints`, `setFlowEndPosition` and `setBoundaryShape` return it too
for geometry given as it is stored, so they keep a stored number the count
would round, where `moveElement` by a zero offset and `resizeElement` to the
size held round it. The model holds no count of its own: the caller names one.
`fixedNumber` writes a number at a count of decimals, `storedNumber` rounds
one, `storedPoint` rounds both coordinates of a point, and `decimalsOf` counts
the decimals a number is written with, which is the count that stores it
unchanged. The canvas package's `svgNumber` writes through the first.

An operation that writes an element's geometry or accent takes the id of the
diagram it writes on, and changes that diagram's placement alone:
`moveElement`, `resizeElement`, `setBoundaryShape`, `setFlowWaypoints`,
`setFlowEndPosition` and `setAccent`. One naming an element the diagram does
not place refuses with `ElementNotOnDiagram`. A name, details, security
facts, a note's text and threats belong to the element, so an edit of them
shows on every diagram it is on. Which element a flow end reaches is the
flow's too: `reconnectFlow` moves the end on every diagram, drawing it away
where a diagram does not place the new element, and `setFlowEndPosition`
frees an attached end, or one drawn away, on every diagram, each keeping the
point it was drawn at there. `setAwayEndPosition` moves an end drawn away and
keeps the attachment, refusing any other end with `FlowEndNotAway`.
`reverseFlow` swaps the ends of the flow and reverses its bends on every diagram
that draws it.

`addElement` adds the element and its first placement, on the diagram it
names. `placeElement` places an element the model holds on one more diagram,
refusing one already there (`ElementAlreadyOnDiagram`) and geometry or flow
ends the diagram cannot draw (`InvalidPlacement`). A flow end that diagram
drew away from the element attaches to it there. `placementAsElsewhere` gives
it the geometry the first other diagram with the element has. `unplaceElement` takes a
placement off one diagram, drawing each flow end attached to the element away
at its anchor there, and refuses the element's last placement with
`LastPlacement`, since that takes `removeElement`. Neither culls a threat:
threats name elements, not placements. `removeElement` removes the element
and its placements, and frees each flow end attached to it at its anchor on
each diagram drawing that flow.

`mergeElements` makes two elements of one kind one, as two copies a model made
before sharing existed: the element kept holds its id, name, details and
security facts, and the merged one's are dropped. Each relationship list of the
element kept takes the merged element's ids after its own, once each, so a
copied boundary keeps the members of every diagram. Every other threat, flow
end and relationship list naming the merged element names the kept one
instead, once.
Each placement of the merged element becomes the kept element's, except on a
diagram already placing the kept element, where it is dropped and the flows
there attach to the kept one. It culls nothing. It refuses one id named twice
(`MergeIntoItself`), two kinds (`MergeKindsDiffer`), a flow joining the two
(`MergeJoinedByFlow`), and two flows whose ends do not attach to the same
elements in the same direction (`MergeFlowEndsDiffer`), since a flow's ends are
the same on every diagram. `mergeOutcome` reads what a merge would move and
drop, before it runs.

A diagram's threats are the ones referencing an element drawn on it, which
`threatsOnDiagrams` reads for one diagram or several. A threat attached to no
element is on no diagram, whether or not it applies to the model.

A threat number never moves: the model carries the highest number it has ever
issued or kept by a paste, so a removed threat leaves a gap and
`nextThreatNumber` never hands its number back. A paste is the one way a number
returns: `insertFragment` lets a pasted threat keep a number no threat in the
model holds, so cut then paste restores a threat under its own number, and it
never leaves the last issued number below one it kept. A threat that applies
to the model survives the cut, so its paste issues no number at all, as the
fragment rules below set out.

`addDiagram` appends an empty diagram, `moveDiagram` moves one a place towards
the start or the end of the list, and `removeDiagram` refuses a diagram
that still places elements. A cascade would delete records the caller never
named, which no other operation does, so a caller removes the elements with
`removeElement` first.

Element variants hold optional security facts and declared boundary
relationships, with the absence semantics of
[the native format](../../docs/saerskriven-yaml.md#security-facts).
`setElementProperties` patches the existing kind: omitted keys keep their
values, keys set to `undefined` clear them, and a patch that changes nothing
returns the same model. Geometry edits do not change these facts.

`setElementDetails` changes the `description`, `links`, `tags`, `outOfScope`
and `reasonOutOfScope` of an element of any kind, a Note included, and the name
stays with `renameElement`, which refuses an empty one on every kind but a
flow. An empty `links` or `tags` takes every link or tag off.

A placement of any kind, a Note's included, may hold an `accent`, one of the
eight keys of `accentSchema`, which
[the native format](../../docs/saerskriven-yaml.md#accents) describes.
`accentParts` names the strength and the palette slot of each key, and
`accentField` gives a placement's or a drawn element's accent as a field to
spread. `setAccent` gives one or more elements a key on one diagram, or
clears theirs there, in one model, and refuses the whole edit where an id
names no element that diagram draws. A cleared accent is an absent key. No
other operation reads an accent or changes one.

A copied threat or assumption leaves its `appliesToModel` behind, since the
link belongs to the model it was copied from: `selectionFragment` clears it. A
paste then links to what the target model already holds in place of copying
it, wherever the copy is identical to a held record:

- A mitigation or assumption is identical when the model holds one of the same
  kind, id and content: a mitigation's title, prose, status and links, or an
  assumption's prose, status and links. `appliesToModel` is not compared.
  `insertFragment` adds the pasted threat links, and an assumption's pasted
  element links, to the held record, which keeps its own `appliesToModel`.
- A threat is identical when the model holds one under the same id that
  applies to the model and has the same number, title, category, description,
  links, tags, severity and status. Its elements and its model link are not compared, since
  the copy carries its own element list and no link. `insertFragment` attaches
  the pasted elements to the held threat and changes nothing else on it, so
  the links a copied record holds to it are not pasted.

Everything else is copied: a record as a clone, an assumption with no model
link, and a threat as a new threat with no model link, a threat identical to a
held one that does not apply to the model included. So cutting the last
element of a threat that applies to the model and pasting it leaves one threat
under its number, and copying one of its elements attaches the copy to the
same threat. `fragmentRecordCounts` says how many of a fragment's records an
insert links and how many it copies, and `fragmentHeldThreats` names the
threats it attaches to in place of copying.

## Links

An element of any kind, a threat, a mitigation and an assumption may hold
`links`: each a one-line `label` of at most 200 characters and a `url` of at
most 2,048 that is an absolute `http` or `https` address with no user name or
password. `linkSchema` refuses the rest with the parse issues
`link-label-refused` and `link-url-refused`, and `linkRefusal` names the reason
as a closed code for an editor to word. Nothing fetches a link, and
`linkHost` gives the host a reader shows beside the label, so a label cannot
hide where the link goes. An absent list and an empty one both mean none:
`linksOf` reads either as empty and `withLinks` sets a record's list. A link is
not a reference, so taking every link off culls nothing. A merge gives the
element kept the merged element's links after its own, once each, a paste
counts a record's links when it asks whether the copy is identical to a held
one, and `compareModels` compares links on every register.

## Tags

An element of any kind and a threat may carry `tags`, short texts marking the
sets it belongs to, such as a release or a team. Each is one line of at most 64
characters with text in it and no space at either end, and a record carries
each once: `tagSchema` and `tagsSchema` refuse the rest with the parse issues
`tag-refused` and `tag-repeated`, and `tagRefusal` names the reason as a closed
code for an editor to word. Tags are free text with no list in the model,
matched exactly, case included. `normalizedTags` trims what an editor or a
reader is given and keeps a tag given twice once, and `givenTagsSchema` takes
tags before that, refusing only what trimming does not mend. An absent list
and an empty one both mean none: `tagsOf` reads either as empty and `withTags`
sets a record's list. A tag means nothing to the model, so it changes no
status, severity, flag or coverage, and it is not a reference, so taking every
tag off culls nothing. `setElementDetails` trims and collapses the tags it is
given, a merge gives the element kept the merged element's tags after its own,
a paste counts a threat's tags when it asks whether the copy is identical to a
held one, and `compareModels` compares tags as a set. `modelTags` lists every
tag the model uses, and `taggedThreats` keeps the threats that carry a tag or
name an element that carries it, the set a filter by tag keeps.

## Records, culling and flags

A mitigation has meaning on the threats it links, and one mitigation can link
many threats. An assumption has meaning on the threats it links, on the elements
it links, on the model as a whole, or on any of these together. The links live
on the record, and a threat or an element carries no link back and a threat no
mitigation text of its own. An assumption's model link is its stored
`appliesToModel` flag, never inferred from empty `threats` and `elements` lists.
An element link holds on every diagram that places the element. `addMitigation`
refuses a mitigation linked to no threat, and `addAssumption` an assumption that
links no threat and no element and does not apply to the model.
`linkAssumptionToElement` and `unlinkAssumptionFromElement` add and take away
one element link. A link that is already there, an unlink of a link that is not,
or the status a record already has return the model they were given. A replace
is whole-record replacement, as editing a threat is.

Culling is edit-triggered. A mitigation's references are its threat links, and
an assumption's are its threat links, its element links and its model link,
which `mitigationHasReference` and `assumptionHasReference` read.
`removeThreat`, `removeElement`, an unlink, `unlinkAssumptionFromModel`, and a
replace that take a record from one
or more references to none remove the record in the same operation, so one
undo step restores both. A record that already had no reference, which a file
can hold, stays through a replace or a status change, and `parseModel` keeps
it. `removeMitigation` and `removeAssumption` are explicit removals, not culls.
`droppedRecords` names the records one model holds and another does not, which
is how a caller reports what an edit culled.

A threat applies to the model as a whole, to the elements it names, or to
both, and its model link is its stored `appliesToModel` flag, never inferred
from an empty `elements` list. `linkThreatToModel` and `unlinkThreatFromModel`
set and clear it, and a link that is already there or an unlink of one that is
not returns the model it was given.

A threat is culled on the same terms as a record, its references being its
element attachments and its model link, which `threatHasReference` reads.
`detachThreat`, `removeElement`, `unlinkThreatFromModel` and `replaceThreat`
remove a threat whose last reference they take, carrying `removeThreat`'s own
cascade, so the records left with no threat go in the same operation and one
undo step restores all of them. A threat that applies to the model stays when
its last element goes, attached to nothing. A threat that had no reference
before the edit stays through any of them: `parseModel` keeps it, an unrelated
`removeElement` keeps it, and a `replaceThreat` that leaves it with none keeps
it too, whatever else it changes. `addThreat` accepts a threat with no
reference. `droppedThreats` names the threats one model holds and another does
not, the way `droppedRecords` does for records. No new threat takes a culled
threat's number.

`threatFlags` derives the flags a threat's records raise, as `threatFlagSchema`
values: `mitigated-without-implemented-work` for a `mitigated` threat with no
linked mitigation `implemented` or `verified`, and
`rests-on-invalidated-assumption` for a threat with a linked `invalidated`
assumption. An assumption is `unconfirmed`, `valid` or `invalidated`, and only
`invalidated` flags. A model link or an element link flags no threat. Flags are
never stored and never change a threat's status.

## Tests

The suite pins the decisions the schemas and `parseModel` make over small
hand-written models: the refusals a schema holds, each model-wide rule
`parseModel` adds, and the operations, each of which leaves its input
untouched and returns a model that parses. Spread across the whole
vocabulary is the job of `modelInputArbitrary`, which the formats suite
writes and reads back ([`packages/formats`](../formats/README.md)).
`parseDrawnModel` is pinned on the same hand-written fixture, which is
written with its diagrams owning their elements, and each rule reports the
path the fixture holds the field at.

`@saerskriven/model/fixtures` is the one home for the fixture helpers every
suite in the workspace shares: the id parsers (`elementId`, `diagramId`,
`threatId`, `mitigationId`, `assumptionId`), `modelInputArbitrary`, the
fast-check generator of `parseDrawnModel` input, `parsedFixture` and
`drawnFixture`, which parse a fixture document through `parseModel` and
`parseDrawnModel` and throw where it stops parsing, since that is a broken
suite rather than a case under test, `committedModel`, which reads a model
under `test-data`, and `committedDiagrams`, the diagrams the canvas and render
suites draw from those files. `sharedModel` is a model of two diagrams sharing
elements, with a flow end drawn away from its element. `elementIn`, `drawnAt`
and `drawnAcross` read elements as their diagrams draw them, `placementIn` an
element's placement, and `redrawn` and `drawnOnto` build a model from drawn
elements without a parse. The subpath resolves to source and stays out of the
library build. Who may import it is a workspace rule, stated in
[`CODING.md`](../../CODING.md#tests).

[`SCHEMA.md`](SCHEMA.md) is the whole model expanded from the schemas
themselves, regenerated and checked on every test run. Snapshots are updated as
[`CODING.md`](../../CODING.md#build-targets) says.

Unit tests: `pnpm nx test @saerskriven/model`.
