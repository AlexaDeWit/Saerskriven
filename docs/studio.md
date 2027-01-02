# Using the studio

The studio is the drawing UI: the diagram is the editor, and the threats are
recorded on the elements they attach to. It runs in the browser and keeps no
server-side state. How it is built is in the READMEs under
[`apps/studio/src`](../apps/studio/src/canvas/README.md).

The studio supports current Chrome, Firefox and Safari. The built site's
Content Security Policy requires Chrome 97, Firefox 102 or Safari 16 for
WebAssembly, according to the
[browser compatibility data](https://github.com/mdn/browser-compat-data/blob/main/http/headers/Content-Security-Policy.json).
These are policy requirements, not whole-app compatibility guarantees for
those older browsers. The policy permits same-origin scripts and assets,
the hashed startup scripts, WebAssembly compilation and inline styles.
It blocks other script sources, JavaScript evaluation, workers, objects
and form submissions. It applies to the built studio, not the development
server or exported documents.

## The window

The canvas fills the window. One card centred at the top holds the menu button,
the diagram switcher joined to it, the tool modes, and under them the [accent
bar](#accents). The threat panel floats over the right edge while one element or
flow is selected, a [toolbar](#moving-resizing-and-arranging) stands under
several, and the zoom controls float at the bottom right. Notices hang under the
card: a refused edit or file, and what a save or an open could not keep. A
refusal stands until you dismiss it or the state it describes resolves. The
notice of a failed save names the file and stands through your next changes, an
undo included, until a save or an open goes through. The notice on an export
with a flow end it could not place, or a character the fonts lack, goes with
your next change or selection, and so does the report on a save or an open once
another tab changes the model. No notice is removed by a timer.

Screen readers announce canvas activity through a hidden status region on
all layouts. These announcements take no space over the drawing. File notices
remain visible until dismissed or resolved.

A command that did nothing also draws one line under the card, where you would
otherwise take it as done or could not tell why it was refused:

- a copy or a cut the browser blocked
- a copy, a cut or a duplicate of a selection that is too large, or that the
  model refuses
- a cut dropped because the selection or the model changed meanwhile, or a
  paste because the model did
- a paste the browser blocked, or of a copied selection that cannot be added
- a paste, a duplicate, a merge or **Add existing element** whose result the
  open file's format does not keep
- **Add existing element** with nothing left to add to the diagram

An undo or a redo that changes another diagram and leaves the one on screen as
it is draws such a line too, naming the diagrams it changed.

The line is not a notice: it goes with your next change or selection, or after
ten seconds, moves nothing, and lets a press through to what is under it.
Nothing is drawn for a clipboard that holds something else, a copy with nothing
selected, or a limit the canvas shows.

The menu is headed by the open file's name and state, and holds what acts on the
file and the app, with Undo, Redo and Paste between the two. What acts on one
thing is with that thing: the diagram's commands under its name, an element's in
the actions menu beside its name in the panel, and those for several selected
elements in their toolbar.

**Appearance** in the menu selects System, Light or Dark, and the choice
persists across reloads. **Language** beside it selects English (Canada),
Français (Canada) or Svenska, and persists the same way. Until you choose
one, the studio starts in the first of those your browser asks for, or in
English (Canada) where it asks for none of them. The language decides
the studio's own words: the menus, the toolbox, the panel, every field label
and the words a stored value is shown under, such as a severity, a status or
a threat category. A model's names and descriptions are yours and are never
translated, and the file picker, the download dialog and the unsaved changes
question are the browser's own text. Key names in a shortcut, such as
`Ctrl+Shift+S`, and each language's own name in the Language list read the
same in every language.

A name the studio writes for you is written in the language you are in at the
time: Untitled, Untitled diagram, New actor, New flow, New threat and the rest.
It is part of the model from then on, so changing language later renames
nothing. The small model a new session or **New model** opens on is written in
that language too. The page before the app script runs, which is the loading
line and the message for a browser with JavaScript turned off, is fixed English,
because no language has been negotiated yet.

The last item of the menu links to GitHub. A released build shows its version
above the React Flow attribution, and any other build says `development`.

## Files

**Open** reads a Saerskriven YAML, Threat Dragon v2 JSON, OTM or TM-BOM file,
whatever its extension. What Save does next depends on the format:

- Saerskriven YAML and Threat Dragon: **Save** writes back to the file in the
  format it was read as, unless the save picker is used to choose another. A
  Saerskriven YAML file is written as version 2 while version 2 holds the
  model, and as version 3 once it does not
  ([which version a save writes](saerskriven-yaml.md#which-version-a-save-writes)).
- OTM and TM-BOM: Saerskriven reads these and does not write them, so the file
  opens as a new, unsaved model under a notice saying so, and no Save ever
  writes to it. Save makes a Saerskriven YAML file under the file's stem, as
  `example.yaml` for `example.json`, or `example.saerskriven.yaml` for
  `example.yaml`, so the new file never takes the source's name: the save
  picker proposes that name, and a browser without one downloads under it.
  What each format becomes is in
  [OTM and TM-BOM](#otm-and-tm-bom).

Saerskriven YAML alone keeps everything the model holds. A save in Threat
Dragon is best effort, and its report, **Not kept by this save**, names what it
loses ([what each format keeps](formats.md)).

While a Threat Dragon file is open, the studio leaves off what a save to it
would not keep as designed ([what each format keeps](formats.md)), so work the
file would lose is not done in the first place. Opening one shows a notice
naming what is left off, with **Convert to a Saerskriven model** and a Dismiss
button; it stays until you press one of them, or another tab changes the model.
Convert stays in the menu, and beside each line that says a control is left off,
for as long as the file is open. It makes the model a Saerskriven model under
the file's name with `.yaml`, as `model.yaml` for `model.json`, or with
`.saerskriven.yaml` where the file already ends `.yaml`, as the MCP server's
convert step does, and asks where to save it in the save picker, starting in the
Threat Dragon file's folder; a browser without one downloads it under that name.
The Threat Dragon file stays as it is, and no later Save writes to it, even when
the picker is dismissed, which leaves the converted model unsaved. Everything is
on again from then on.

What a Threat Dragon file leaves off:

- Links and tags: the Links group and the tag field of an element, a threat
  and a mitigation.
- Assumptions: adding or linking one, on a threat, on an element and on the
  model.
- Mitigations: a second mitigation on a threat, linking one from another
  threat, a mitigation's title and its status, which Threat Dragon gives from
  the threat's status. A new mitigation starts with that status, implemented
  on a mitigated threat and proposed otherwise.
- Threats on the whole model: Threat in the model panel, and the whole model in
  the list of what a threat is on.
- Threats on a trust boundary or a text: Threat with one selected, and both
  kinds in the list of what a threat is on.
- PLOT4ai categories, which Threat Dragon reads back as custom ones.
- Out of scope, and its reason, on a text and a trust boundary.
- Accents: the accent bar.
- An element on more than one diagram: Add existing element, whose key says
  why, and in Merge an element into this one each element whose merge would
  put the one kept on another diagram, with a line saying why.
- Note names: a new note takes no name, since Threat Dragon keeps a note's
  text alone. The studio names a note by its text, whatever the file
  ([Names and Note text](#names-and-note-text)).
- A relationship to an element of another diagram: a relationship list offers
  the elements of the diagram on screen.
- A width or a height under 10: Position and size refuses one.
- Paste, and a merge, where what it adds is something of the above; a line
  under the card says what.

A control is still shown where the model already holds what it edits, as a
model saved as Threat Dragon JSON from Saerskriven YAML can, so nothing the
model holds is hidden, and it keeps or clears that without adding more: the
Links group and the tag field where they hold some, each link and tag with
Remove alone, no Edit, Add link or field for a new tag, and the line saying
why with Convert in their place, staying once emptied while the element or
threat is selected; Out of scope on a text or a trust boundary that is out
of scope, a mitigation's title where it has one, and the whole model in the
list of a threat that applies to it. An open threat leaves the words it cannot
take off its last row, with one line after them that names what the file does
not keep, and Convert. A relationship to an element of
another diagram shows under that element's name, its row offering it and
the elements of the diagram on screen. The accent bar shows while the
selection holds an accent, or focus is in it, with No accent alone and the
line saying why; an accent command gives no accent, and the announcement
says why and that Convert keeps accents. A mitigation whose status is
not the one Threat Dragon gives from its threat's shows its status, offering
that status and the one Threat Dragon gives. An assumption's status stays
off. A new diagram takes the next whole number as its id, which Threat
Dragon keeps, and a position is rounded to a whole number on save as
before.

The notice offering to convert shows on opening a file, so a session
restored after a reload, with a Threat Dragon file open, shows none; Convert
stays in the menu. Undo and redo follow the model's history, not the
file's format: after a **Save as** Threat Dragon JSON, undo or redo can
bring back what Threat Dragon does not keep, such as a tag removed before
the save, and the next save reports it in **Not kept by this save**. The
offer to convert goes once a save makes the file Saerskriven YAML.

Where the browser offers the File System Access API, Save writes to the file
that was opened or last saved as, without asking. With no such file, as for a
new model or an OTM or TM-BOM file, Save asks where in the browser's save
picker, proposing the same name and formats as **Save as**, and later Saves
write to the file chosen there. A new model is proposed as `threat-model.yaml`,
or that name in the studio's language. Save and Save as write what you are
typing too, as leaving the field would, and focus stays in it. What you change
while a file is being written is not in it, and counts as unsaved. Dismissing
the picker, from Save or Save as, leaves the work unsaved in every tab.
Elsewhere, Firefox and Safari among them, Save downloads the file under its
name, and **Save as** turns into a list of formats in the menu, with the file's
own format where the item stood. The page cannot tell whether a download went
through, so a download counts as saved even where the browser's own download
dialog was cancelled. Saving in another format than the file was read as is
where most of a save's report, **Not kept by this save**, comes from, since only
the file's own format keeps what Saerskriven does not model. A Threat Dragon
file holds a threat only under an actor, a process, a store or a flow: a threat
that applies to the whole model is saved under those it is on, with its
attachment to the whole model reported as not kept, and a threat on none of them
is reported whole and not saved. It takes no width or height under 10 either, so
a smaller element is saved at 10 where it stands and the size it has is reported
as not kept, even on a save back to the Threat Dragon file it was read from. An
element on several diagrams is saved as a copy on each, the first under its own
id, each with its name, facts and threats, and reported once. A flow end drawn
away from its element is saved as a free end, and a link to an element on
another diagram is not kept. Opening a file reports too, under two headings,
each shown only when it has a line. **Converted on opening** comes first and
lists what the model holds in another form or place than the file had it, so it
can still be found in the studio: an OTM threat status read as open and kept in
the threat's description, OTM components read as processes, or a Threat Dragon
category no Threat Dragon language names, read as a custom category. **Not shown
in the studio** lists what the model has no place for or holds less exactly than
the file: keys the format's schema does not declare, the source fields of an OTM
or TM-BOM file the model has no place for, and values such as a Threat Dragon
Elevation of Privilege card. A line under that heading ends "Saving back keeps
it." where a save to the same file keeps the value. Each line names a threat by
its number and title, and anything else by the name the studio shows, and lines
that read the same are shown once with their count. Several lines of one kind
fold under a line naming the kind and how many there are, which opens to them. A
report leaves out what loses nothing, such as a raised threat number mark, which
the command line still prints. An OTM or TM-BOM report also leaves out a default
or a layout Saerskriven supplied where the file held none, which `saer convert`
and the MCP server still name. Nothing of that file is kept for a later save, so
keep it where what the report names matters.

**Open** and **New model** ask before replacing unsaved work, including text
typed in a field and not added, and text the model refuses: the item turns into
Discard changes and open, or Discard changes and create new model, and a second
press confirms. Asked for by its keys, the command opens the menu with focus on
that item, so Enter confirms and Escape keeps the work. A stored session the
studio could not read at startup, or left in storage undrawn as described below,
counts as unsaved work until the studio next stores one, since either command
would replace it. A failed open keeps the current model but lets go of its file,
so its next Save treats it as a new model rather than writing to either file.

**Recent files**, under Open, lists by name the last 10 files opened or saved
through the browser's picker as Saerskriven YAML or Threat Dragon, most recent
first. An OTM or TM-BOM file is not listed. The list is in Chrome and Edge,
which keep a reference to a file that a page can reopen. Firefox and Safari keep
none, so their menu has no Recent files. Choosing a file asks the browser for
permission to edit it where it needs to, then opens it as Open does, asking
first over unsaved work. A file that is no longer there leaves the list, under a
notice. A file whose permission is declined stays. After a reopen that did not
open its file, the next Open starts in that file's folder. **Clear recent
files** empties the list. The list keeps the browser's references to the files,
never their contents, survives a reload, and is the same in every tab. A
reference gives a file's name and not its folder, so two files of the same name
read the same in the list. In these browsers Open and Save as each start in the
folder they last used.

**Export** writes the diagram on screen as SVG or PNG, the register as Markdown,
or the whole model as Typst or PDF. **Threats as Markdown** writes the register
alone, where a mitigation or assumption several threats share is written in full
once and linked to from the others. **Model as Markdown** adds Mermaid diagrams
before it, as described in [Markdown diagram
exports](render-themes.md#mermaid-diagrams-in-markdown). An export proposes the
open file's name with the export's extension, or `Untitled`, and never changes
which file Save writes to. Where the browser asks where to save, an export
starts beside the file Save writes back to, or where the browser chooses while
there is none. A PDF or PNG that took so long to draw that the browser no longer
lets the page ask goes to the downloads folder. When the model has several
diagrams, the SVG and PNG names add the diagram's title, as `payments -
Checkout.svg`: characters a file name cannot hold become `_`, runs of white
space collapse, leading and trailing dots and spaces go, the title is cut to 80
characters, and an empty one reads as the untitled diagram. Diagrams with the
same title propose the same name. An export that could not place a flow endpoint
says so after it writes, and so does a PDF or PNG with characters [the bundled
fonts cannot draw](render-themes.md#partial-overrides). A refused PDF or PNG
export writes nothing and stands until dismissed or until a later export.

The studio keeps the current session in the browser's local storage. A reload
restores the model, whether it was saved, the file's name and format, and the
diagram on screen, without the selection or an open field, and without the undo
history unless another tab still has it. The browser's file handle does not
survive, so the next Save asks where to write, or downloads a copy where the
browser cannot ask. Closing the tab keeps what you are typing in a field too.
While unsaved work has not reached that storage, closing the tab asks first.

If a tab's last start did not finish drawing the stored session, its next start
leaves that session in storage and opens the Untitled model a new session starts
on, under a notice saying so. A reload after that tries the stored session
again. Until then the first edit replaces the stored session without asking,
while Open and New model ask first. Where another tab still shows that session,
the edit puts the Untitled model there too, and Undo in either tab goes back
past it to the session, which then counts as unsaved.

Every studio tab in one browser profile shows the same model. An edit, an undo,
an open or a save in one tab reaches the others, while each tab keeps its own
selection and diagram on screen. Once another tab has changed the model, Save
in this tab asks where to write, or downloads a copy, rather than writing back
to the file.

The tabs share one undo history too. A tab opened later, or reloaded, takes it
from the tabs already open, so Undo goes back through the same steps in any of
them. A tab that opened the Untitled model in place of a stored session can undo
back to the session another tab shows.

### OTM and TM-BOM

Open reads an OTM or TM-BOM file into a new native model, and so do
`saer convert` ([usage](../README.md#usage)) and the MCP server's
`saer_new` `import` ([the MCP server](mcp.md)). Content decides the format, in
JSON or YAML syntax alike, and the reading passes the same size, depth and alias
bounds as any other file. Ids Saerskriven generates use an ASCII alphabet the
canvas can address.

#### OTM 0.2.0

Open reads a file stamped `otmVersion: 0.2.0`. All components become process
nodes because OTM component types do not define a DFD vocabulary. Their
original types remain in their descriptions. Each diagram representation
becomes a diagram under its name. A file that declares none gives one diagram
under the project's name.

A component or trust zone stands on each diagram it has an entry for, at that
entry's geometry, as one element with one set of threats
([shared elements](saerskriven-yaml.md#shared-elements)). A second entry for
the same diagram is reported as an omission, and an entry's own id is not
kept. One with no entry stands on the first diagram. A dataflow stands on each
diagram that holds either of its ends. An end whose component is not on that
diagram is [drawn away](#flows) from it, beside the end that is: left of it
for a source, right of it for a target. Missing geometry receives a
deterministic layout. Code references and drawing attributes are reported as
omissions. Invalid geometry produces a model failure. A model with an element,
a dataflow included, on more than one diagram saves as
[version 3](saerskriven-yaml.md#which-version-a-save-writes).

Trust zones become drawn boxes. Parent relationships and numeric trust
ratings do not enter the core. A bidirectional dataflow becomes one
bidirectional flow. Referenced asset names and descriptions become prose on
the arrows and components. These copies no longer share an editable data
identity.

Each threat occurrence becomes a separate threat with its own status and
mitigations. This preserves different treatments on different components.
Threat definitions without occurrences become threats on no element, which
are not read as applying to the whole model. Known
threat statuses map to the corresponding core treatment. Unknown statuses
remain in the description and are read as open. Each mitigation an occurrence
names becomes a record linked to that occurrence's threat. Mitigations marked
implemented or verified retain that status. Other mitigation states are read
as proposed, with the source state kept in prose and differences reported. A
mitigation definition no occurrence names would link no threat, so it becomes
a line of the model description holding its name and description, with a
report line.

Threat severity remains undecided. OTM numeric risk values and category
lists have no exact core equivalent and appear in the omission report.
Threats receive an unspecified custom category. Numeric mitigation
reductions, asset risk assessments, tags, and extension attributes are also
reported as omissions.

#### TM-BOM 1.0.1 and 1.0.2

A TM-BOM file needs a `$schema` URI naming either supported release of the
OWASP Threat Model Library schema. The model's own `version` is not a schema
version. Later schema versions are refused.

Actors, components, data stores, and flows become their corresponding DFD
kinds. Saerskriven generates a diagram grouped by declared trust-zone
membership. Boxes show those zones, but membership is only drawn. Embedded
Graphviz, Mermaid, PlantUML, and SVG sources are reported as omissions.
Saerskriven does not execute or interpret them.

Flow encryption and sensitivity values remain in the flow descriptions.
Data-set names and descriptions appear on the stores named by their
placements. TM-BOM has no direct data-set reference on a flow, so none is
inferred. Shared data identity and other data-set properties are reported as
losses.

Threats preserve their declared component attachments and event descriptions.
A threat that declares no affected component applies to the whole model.
Threats are read as open, with undecided severity and an unspecified category.
Separate risk records and threat personas are reported as omissions.
Controls become mitigations linked to the threats they name. Active controls
become implemented mitigations. Suggested controls become proposed
mitigations. Other pending states remain in prose and are read as proposed.
A control naming no threat would link no threat, so it becomes a line of the
model description holding its title, its description and its mapped status,
with a report line. Retired and declined controls are reported as omissions
whether or not they name a threat.

TM-BOM assumptions name no threat, so every assumption becomes an assumption
that applies to the model, with its description as prose. Confirmed, rejected
and unconfirmed assumptions map to the valid, invalidated and unconfirmed
states. Topic links are reported as omissions.

## Diagrams

The switcher names the diagram on screen. Its menu lists every diagram of the
model, and holds the commands of the one on screen. A title that is empty or
contains only spaces displays and announces as Untitled diagram in the chosen
language. The stored title stays unchanged. **New diagram** adds an empty one
and opens its title for naming. **Rename diagram** turns the name into a field:
Enter or leaving it commits and Escape cancels. An empty name is refused, and
leaving the field on one keeps the old name. PageDown and PageUp step to the
next and previous diagram while the model has more than one.

A model of several diagrams also offers **Move diagram up**, **Move diagram
down** and **Delete diagram**, on the one on screen. The menu stays open after
a move. Where an element would leave the model with the diagram, deleting asks
first, on the same menu item, and counts what would go: the elements only that
diagram draws, and the threats that apply to nothing else. An element another
diagram draws stays there. One Undo brings the diagram back with all of it.

## Placing elements

The card's second row holds Select, Actor, Process, Store, Trust boundary,
Trust boundary curve, Note and Hand. A tooltip names each tool's shortcuts.

- A click with an element tool places its default size under the pointer, and
  a drag draws the box from the pressed corner to the pointer. The box is at
  least forty units wide and high: a shorter drag keeps the pressed corner and
  grows toward the pointer, and the preview shows the size that will be
  placed. On an axis the pointer has moved less than four screen pixels
  along, the box grows right and down. A drag under four screen pixels places
  the default.
- A process draws an ellipse filling its box, a circle when the box is square.
  Its name wraps to the width of the rectangle inside the ellipse, so a wider
  process takes more of its name on each line.
- Enter places the default at the centre of the view.
- An element placed with a tool arrives selected with a placeholder name ("New
  actor"), and its name field opens. A Note opens its text.
- The tool returns to Select after one placement. Double-click a tool to lock
  it for repeated placement, and press Escape to unlock it and return to
  Select.
- A trust boundary curve takes one waypoint per click and finishes on Enter or
  a double click once it has two. Escape drops the draft. Freehand drawing is
  not offered.

Hand, or H, pans with the pointer, and holding Space pans for as long as it is
held. Switching away from the window ends a held pan and keeps the current view.

## Adding an existing element

An element can stand on several diagrams. It is one element, with one name,
one set of facts and one set of threats, drawn on each, so renaming it or
changing one of its facts or threats changes it on every diagram.

**Add existing element**, under the diagram's name or E outside a form field,
opens a list under the card of the elements the diagram on screen does not draw,
and after them the flows it leaves out between two elements it does draw, each a
box with the diagrams it is already on. Focus moves to the first of them. A
click anywhere on a box, or Space or Enter on it, picks it, and the same again
puts it back. The list is one Tab stop: Up and Down move between its boxes, and
Home and End go to the first and last. A [filter](#finding-an-item-in-a-list)
heads it. What is picked stays picked while the filter changes, listed after
what matches, so several elements can be found one after another. Press Add: the
picks arrive at the centre of the view as one undo step, selected, each at the
size it has on the first diagram that draws it, and without that diagram's
accent. Picks from one diagram keep their layout there, and the picks of each
diagram stand side by side. Escape or Cancel adds nothing and puts focus back
where it was, and showing another diagram puts the list away. The menu item is
unavailable while the list would be empty, and E then says so.

A flow picked from the list is the same flow, with its threats and properties,
where drawing it again would make a second one without them. It joins its two
elements where they stand, without bends.

Where flows connect the elements picked, to each other or to an element already
on the diagram, a box under the list says how many, such as **Bring 2 connecting
flows**. It is picked from the start, so they come in the same undo step, with
their threats. Press it to leave them off, and the list offers them the next
time it opens. A flow between two picks that keep their layout keeps its route,
and any other is drawn without bends. A flow already on the diagram whose end
was drawn away from an added element attaches to it.

While a Threat Dragon file is open, Add existing element is unavailable and E
says why: Threat Dragon draws an element on one diagram ([Files](#files)).

An element on more than one diagram carries no mark on the canvas. Its
accessible name ends by naming the others ([Accessibility](#accessibility)),
and the threat panel shows an **Also on** line under the element's name,
naming its other diagrams. Each name shows that diagram with the element selected and
focused.

## Merging two elements

Two elements that stand for the same thing, such as the copies of one element a
model made for each diagram before an element could be on several, can become
one. Select the element to keep and choose **Merge an element into this one** in
the actions menu of its panel. It has no shortcut, and the menu holds it only
while the model has another element of its kind. The list under the card offers
every other element of that kind, each a box with the diagrams it is on, and
focus moves to the first. Pick one with a click anywhere on its box, Space,
Enter or the arrow keys, then press Merge. The same
[filter](#finding-an-item-in-a-list) heads the list. Escape or Cancel merges
nothing, and showing another diagram puts the list away.

The element kept keeps its id, name, details and security properties, and the
other goes with its own. The kept element's relationship lists (the boundaries a
flow crosses, a boundary's contained elements and crossing flows) take the
other's after their own, so a copied boundary keeps the members of every
diagram. The other's threats and flows move onto the element kept, and a threat
on both is attached once. Each of its placements becomes the kept element's,
where it was and with its accent. On a diagram that already draws the element
kept, its placement is dropped, its flows there attach to the kept one, and the
announcement names that diagram. The element kept stays selected, and one undo
step restores both.

A merge is refused for two kinds, for a flow joining the two, and for two flows
that do not join the same two elements in the same direction, since a flow has
the same ends on every diagram. To merge two copies of a flow, merge the
elements at its ends first. A merge that leaves an element on a second diagram
moves the file to
[version 3](saerskriven-yaml.md#which-version-a-save-writes).

## Finding an item in a list

Add existing element, Merge an element into this one, the words that add a
threat, a mitigation or an assumption, the line that names what a threat is on
and a relationship's line offer everything of a kind in the model, so each has a
**Filter** field above its list, or finds in the field it adds with. Type while
focus is anywhere in the list and the text goes to the filter. Typing on one of
those closed lines opens its list on that text. Down moves from the filter to
the list. An open list closes on Escape, and Enter, Space or a click chooses an
item.

A text note is listed by the opening words of its text, and two notes that open
alike also by the words from where their texts part. The filter reads the two
lines an item shows. An item is listed when it matches every word typed, in any
order, whatever the case or the accents. The closest match comes first: a whole
word of the name, the start of one, letters inside one, then the line under the
name, such as a kind, a diagram, a status or a threat number. Last come loose
matches of the name, which forgive a letter left out, wrong, added or swapped
with the next, and read three letters or more as the initials of words in a row
(`mst` finds "Message store token"). A loose match needs the first letter right
and three letters typed, four where one of them is wrong, added or swapped.

## Selecting

A click selects one element or flow. Shift-click, or Shift+Enter on a focused
element, adds or removes it. Select all selects every element and flow the
diagram draws. A drag in Select that starts on empty canvas draws a box that
takes every element and flow wholly inside it, unless it starts inside the
bounds of a selection that holds an element, which moves the selection instead.
The box stays inside the current view, so pan first to reach elements outside
it. A flow whose end names something the canvas cannot draw it to is not drawn,
so neither Select all nor a box selects it.

A click or tap on empty canvas clears the selection, and a pan keeps it. Select
a trust boundary by its outline, its name or its controls: the space inside a
boundary that is not selected is empty canvas.

## Moving, resizing and arranging

Drag any selected element to move the whole selection. Where the selection holds
an element, a drag that starts anywhere else inside the bounds of the selection,
a few pixels around them included, moves the selection too: on empty canvas,
inside a selected trust boundary, or on an element the selection leaves out. A
click there without a drag clears the selection, or selects that element alone.
With Shift held, or by touch, a press there acts as it does outside the
selection. An arrow key pressed with focus on a selected element, a selected
flow or the canvas itself moves the selection five model units, and Shift+arrow
twenty, or one grid interval and four with Snap to grid on, snapped as a drag
is. A flow does not move on its own, but a moved group carries its bends and
free ends along. After each arrow key a screen reader hears where Position and
size now places the selection, in the figures it shows, and the view follows
what the key moves out of the viewport: the focused element, or a box selection
as a whole ([Accessibility](#accessibility)). An arrow key stores a position to
one decimal, and a drag to three ([what a gesture
stores](#what-a-gesture-stores)). Pressing Escape, or leaving the browser
window, before the release puts every dragged element back where it was, with no
undo step. Escape also clears the selection, as it does anywhere.

A selected element carries a line on each side and a handle just outside each
corner. Drag a side to change one axis or a corner to change both, with the
opposite side fixed. The resize controls lie on a frame around the element,
outside it: a side takes the press anywhere on a strip along its whole length,
outside the element, and on its line, and a corner on a square just outside the
corner, where its handle is drawn. The frame is twelve pixels deep, or 24 where
a finger is the main pointer, as on a phone or a tablet, and keeps that depth on
screen when zoomed out. So no two resize controls share any of their area, and
none covers an element's connection handles inside it, at any size or zoom.
Each takes a press at its centre by mouse and by touch. A press that close outside a selected element resizes it
rather than reaching what lies beyond, so to reach a neighbour there, press
elsewhere first. Focus a control and press an arrow key to move that edge five
units, or twenty with Shift. The resize controls stop shrinking at forty units.
An element made smaller in Position and size or in a file keeps its size until
it is grown. While a width or height is under forty units the controls only grow
it, so Undo or Position and size makes it smaller again. An arrow key that would
shrink a width or height already at forty units or less changes nothing and says
so. An arrow key off the focused control's axis changes nothing: Up or Down on
the left or right line, Left or Right on the top or bottom line. On a trust
boundary curve the same controls scale its points
([Trust boundaries](#trust-boundaries)).

While an element with a threat badge is selected, the badge steps out past its
top-right corner, clear of that corner's part of the frame, so by touch too the
badge and the corner each take a press at their centres. Zoomed out, it stands
as far from the frame on screen as at 100%. It draws above neighbouring elements
and flow names. The bounds a drag starts in and **Fit selection** fits include
it there, at the zoom each works at. Deselected, the badge sits back on the
corner, and an export always draws it there.

Position and size opens a card for exact coordinates and dimensions beside the
element, headed with its name, and Apply commits the whole form as one edit.
Cancel or Escape leaves the model alone. The Up and Down arrow keys step a
number by one. The card stays beside the element as the view moves, inside the
canvas left of the panel, over a notice where one is in the way. It and the flow end editor take a coordinate from
-1,000,000 to 1,000,000 and a width or a height from 1 to 1,000,000, and refuse
a number outside that.

Right-click an element or flow with the Select tool, hold a finger on it, or
press Shift+F10 while it has focus to open its actions menu there: the one
beside its name in the panel, without the pane's width. On one of several
selected, it is the actions menu of their toolbar. Escape closes it and hands
focus back.

While several elements or flows are selected with the Select tool, a toolbar
under them says how many and holds Align, Distribute and an actions menu with
Duplicate, Copy, Cut, Fit selection, Delete and Delete from model. It stands
over them where the window has no room below, and is away while they are
dragged. Align needs two elements and Distribute three, counting no flow.

**Align** (left, centres, right, top, middles, bottom) uses the outer
bounds of the selected elements, and **Distribute** keeps the first and last
elements in place and evens the gaps. Flows follow their attached ends, and
bends and free ends stay put. **Snap to grid**, off at first, snaps dragging
and arrow-key moves to the visible grid. Typed coordinates are not snapped.

### What a gesture stores

A gesture rounds the numbers it writes as it stores them: to three decimals
when it is made with a pointer (a mouse, a pen or a touch), and to one decimal
when it is made with the keyboard. That covers a move, a resize, a placed
element, a bend, a free end and a point of a trust boundary curve, and the
bends, free ends and curve points a moved group carries.

- A move rounds the position, both coordinates, and leaves the size as stored.
  A resize rounds the position and the size. A bend or a curve point rounds
  every bend of that flow or point of that curve.
- A command that works geometry out stores three decimals, however it is
  invoked: Align, Distribute, Duplicate, Paste, Add point, Switch boundary
  shape, and the flow ends a deleted element leaves free.
- A number typed into Position and size or the flow end editor is stored as
  typed, up to six decimals.
- Applying either form stores each number it shows at six decimals at the
  most.
- A position typed for a group stores each element it moves at the decimals
  typed, and never fewer than three. Position and size stores the points of a
  trust boundary curve the same way.
- The Up and Down arrow keys keep the decimals the field has.
- Where a flow end was attached, the flow end editor starts from its anchor
  written at three decimals.
- A number that came from a file stays as it is until an edit writes it.
- With Snap to grid on, a snapped position is a grid multiple, which the
  rounding leaves as it is.
- In a group moved by arrow key, each element lands on one decimal of its own,
  so two of them can shift against each other by under a tenth of a unit.

## Flows

A flow runs between actors, processes and stores. Hover an element to show its
connection handles, then drag from a handle to a handle on another element.
Releasing anywhere else draws nothing. The flow keeps the sides of the two
handles it was drawn between, so moving either element leaves it on them. A
flow cannot start and end on one element, and cannot attach to a trust
boundary, a Note or another flow.

From the keyboard, select an element and run Start a flow: a list of targets
opens beside it, headed with Flow from and its name. The arrow keys move through
the list and typing narrows it, and the canvas shows the flow to the target the
list is on, or to the closest to what is typed. Enter draws it, and Escape
cancels. A flow started this way follows the route at both ends.

Select one flow to edit its route. While one flow is selected with the Select
tool and no name or note is open for editing, the **Flow route** icon toolbar
sits near the flow, inside the available canvas. It holds Add bend and the
flow direction and endpoint commands. Tooltips name the icons, and screen
readers announce placement instructions.

- Drag any segment to make a bend, with a mouse or touch. Add bend is optional.
  Its segment and preview also accept dragging. Drag a bend to move it. Click a bend for
  Remove bend or Move bend, which takes a destination click.
- **Add bend** highlights a segment. Left and Right choose the segment, Enter
  starts a bend at its midpoint, the arrow keys move it five units or twenty
  with Shift, and Enter commits. Escape, Tab or leaving the browser window
  cancels it without an edit.
- A focused bend moves with the arrow keys, and Delete or Backspace removes it,
  from its Remove bend and Move bend buttons too. While you choose a segment or
  place a bend, they cancel it as Escape does.
- An end handle sits where the flow meets its element. Drag it to another side
  of that element to pin the end there, onto another actor, process or store to
  attach the end there, following the route, or onto empty canvas to free the
  end where it is dropped. Dropped on the element the other end holds, or on a
  Note, it changes nothing. Click it for Auto and directional connection icons
  for Top, Right, Bottom and Left. A focused end handle takes an arrow key as
  the side it points at and keeps focus, and Delete or Backspace returns it to
  following the route. A pinned side is saved, and a Threat Dragon file carries
  it as a port.
- Ends that meet one side of an element, pinned or not, are spread evenly along
  it, in the order of where each flow heads, so they leave from separate points
  and two flows that share a side do not cross. On a process they sit on its
  outline, each side keeping to its own quarter of the ellipse. Where the side,
  or that quarter, is too short to keep sixteen units between the ends and from
  its corners, they all meet at its middle. Where the two ends of a flow with no
  bends are pinned to sides that face each other, and are less than ten units
  out of line, one moves along its side, where there is room, so that the flow
  runs straight. The places are drawn and never saved: a pin holds a side, not a
  place on it. The SVG, PNG and PDF exports place the ends the same way, and the
  Mermaid export leaves them to Mermaid.
- A free end has a handle too. Drag it, or focus it and press an arrow key to
  move it five units or twenty with Shift, and drop it on an actor, process or
  store to attach it there. Delete or Backspace on it leaves the end where it
  is and says so: select the flow itself to delete it.
- An end attached to an element on another diagram is drawn away from it, at
  a point of its own, in a dashed frame naming the element. Drag it or press
  an arrow key to move it, and it stays attached. The endpoint editor names
  that element as on another diagram, and Free point frees the end. Adding
  that element to this diagram with
  [Add existing element](#adding-an-existing-element) attaches the end to it.

The local bend, point and Close actions use icons with names in hover and
keyboard-focus tooltips. Auto keeps the end attached and releases its pinned side. The endpoint editor
keeps text in its native side selector.

While one flow is selected with the Select tool and no name or note is open for
editing, the **Reconnect flow** group in the route toolbar holds these icons: **Change flow source** (a dot at the start of an
arrow), **Change flow target** (an arrow ending on a dot), **Toggle
bidirectional flow** (a two-headed arrow, drawn pressed while the flow runs
both ways) and **Reverse flow** (two opposed arrows). A tooltip names each
command and its shortcut, as in the toolbox. The first two choose another actor,
process or store for one end, with a side to pin it to or Automatic, or Free
point, first in the list, which frees the end at the X and Y typed, starting
from where the end is drawn. Toggle bidirectional flow draws an arrowhead at both ends or one again,
and the flow keeps its source and target either way. Reverse flow swaps the
source and the target and runs the bends the other way, so the flow keeps its
route, its threats and whether it runs both ways. Escape on a focused icon
closes its tooltip first, and a second Escape clears the selection.

## Trust boundaries

While one trust boundary is selected with the Select tool and no name is open
for editing, the **Trust boundary** card, where a flow has its route toolbar,
holds **Switch boundary shape**, an icon of the two Trust boundary tools'
shapes, the box over the curve, with its name and shortcut in a tooltip. It
turns a box into the arch the Trust boundary curve tool draws in that box, and a
curve into the box around its points, at least forty units each way. A box at
least forty units each way, turned into a curve and back, is the same box. The
boundary keeps its name, its threats and the elements and flows it declares.

A trust boundary box's outline is its side lines, so once the box is selected a
press on its outline resizes it, as on any element. Drag it from just inside the
outline, or from its name.

A selected trust boundary curve carries a handle on each of its points, and a
smaller midpoint handle halfway along the curve between each point and the
next, wherever that stretch is drawn at least twice as long as a point handle.
Drag a point, or focus it and press an arrow key to move it five units or
twenty with Shift. Drag a midpoint handle to pull a new point out of the curve
there. A press anywhere else on the curve's line moves the whole boundary.
Escape drops either drag before its release, and each edit is one undo step.
The handles stand aside while the curve itself is moved or scaled, and the
midpoint handles while a point is dragged.

Click a point for Remove point and Add point, or press Delete or Backspace with
the point or one of those buttons focused to remove it. A curve keeps at least
two points. Add point puts a new point halfway along the curve to the next
point, or from the last point, halfway back to the one before it, and focuses
the new point so the arrow keys move it. For a midpoint handle and Add point
alike, halfway is measured along the curve's length and the new point lies on
the curve, so the curve stays close to its shape.

A selected curve also carries an element's frame of resize controls, twelve
pixels outside the box around its points, so that a point there keeps its own
handle, and so that its threat badge, unlike an element's, stays on the corner
while the curve is selected. A side's strip stops short of the curve's name, so
the name keeps its place and still takes a press, to move the curve or to rename
it. A strip never gets shorter than the frame is deep, though: a name wider than
the curve's frame, as a long name on a small curve can be, lies partly under the
corner targets and under a top strip that short, and a press there resizes. The
name's centre stays clear of them and takes a press. Where a point's handle lies over a side's strip, the point's handle takes
the press. Dragging a control, or pressing an arrow key on a focused one, scales
every point against the opposite side or corner as one undo step, and the
boundary keeps its name and its threats. The controls stop at forty units, as
they do on an element. Width and height in Position and size scale the points
the same way, to no less than ten units. A curve whose points all lie on one
horizontal or vertical line has only the two side lines that lengthen it, and
the form shows only the width or the height that does.

## Names and Note text

Double-click an element or flow, or press Enter or F2 with one selected, to edit
its name where the diagram draws it. Switching to another window leaves the
field open, with what you typed kept. A double click edits and does not zoom,
and a quick one still edits where its first click opens the threat panel over
the element. Enter commits and Escape keeps the old name, and leaving the field
commits too. A name the model cannot hold stays in the field with the refused
character named under it, until you correct it or press Escape. In a Note, Enter
adds a line, and Command+Enter on macOS or Control+Enter elsewhere commits.

A Note goes by its text everywhere it is named: its opening words, 40 characters
at most. Where it has none it goes by its name, or "Note". A screen reader hears
the whole text on the note itself.

A Note's text starts at its top left, in the field as in the diagram and its
exports. The diagram estimates where its lines wrap, so a line in the field
can break a word sooner or later than the drawn one.

A flow may be left unlabelled: clear its name, or leave only spaces, and commit.
The diagram and its exports draw no label for it, and the threat panel's lists
and the announcements name it from its ends instead, such as "Flow from Shopper
to Web shop", "Flow between Shopper and Web shop" for a flow that runs both
ways, or "a free point" for an end attached to nothing. Every other element
keeps a name, and its field refuses an empty one.

## Accents

An accent draws attention to an element or a flow: one path through a diagram
during a discussion, or the parts a copy of a diagram is kept to show. It
means nothing to the model: no rule reads it and no threat depends on it. A
set of accented Notes can serve as the diagram's legend.

While a Threat Dragon file is open the accent bar is left off, since Threat
Dragon keeps no accent ([Files](#files)).

The card's third row is the accent bar: no accent, four strong accents and
four light ones, each drawn as an element holding it. Select one or more
elements or flows and press a swatch. Everything selected takes it, as one
undo step. The pressed swatch is the accent the selection holds, and none is
pressed where the selected elements differ. The row is inactive while nothing
is selected.

Strong and light share four colours, numbered 1 to 4:

- A light accent draws the element's outline in the colour, at its usual
  weight.
- A strong accent draws the outline heavier and fills the element with a tint
  of the colour. A store, which has no fill, takes the tint as a band between
  its two lines.
- A flow and a trust boundary have no fill, so the line carries the accent:
  in the colour for a light one, and heavier too for a strong one. A flow's
  arrowhead takes the colour.
- A Note has no outline. Either accent draws a bar in the colour down the
  inside of its left edge, at one weight. A strong accent also fills the Note
  with the tint, and sets its text in the ink of a name so it stays legible on
  the tint.

An element out of scope keeps its dots, in the accent's colour. A Note out of
scope keeps its dotted frame as it is. Names, badges and flow names are drawn
as they are without an accent, and so are the selection frame and the focus
ring. A Note's text keeps its place. Light and dark each have their own four
colours, so an accent is the same number in both and not the same shade.
Under a system contrast theme no accent colour is drawn: a strong accent
keeps its heavier line, and a light one looks like no accent. A Note keeps its
bar, in the text colour.

An exported SVG, PNG or PDF draws accents in the light appearance's colours.
The Mermaid diagrams of a Markdown export draw none. Copy, paste and
duplicate keep an element's accent. Only the Saerskriven YAML format saves
accents ([the `accent` key](saerskriven-yaml.md#accents)): a Threat Dragon
save drops them and reports how many.

While something is selected, the accent bar is one Tab stop after the tools
and before the diagram. The arrow keys move between its swatches, and Enter or
Space applies the one focused.

## Copy, cut, paste and duplicate

Copy takes the selected elements, the attached ends of selected flows, flows
between copied elements, the threats attached to them, the mitigations and
assumptions those threats link, and the assumptions on the copied elements. The
copy goes to the system clipboard as Saerskriven YAML. While text of the page is
selected and focus is outside the canvas, Copy and Cut are the browser's, and
the diagram stays as it is. Cut removes the selection once the copy is written,
and removes nothing if the model or the selection changed meanwhile. A threat
the cut leaves on no element goes with it, and a threat that applies to the
whole model stays. The announcement counts the threats copied and how many of
them went.

Paste, which the menu also holds, adds the copy with new ids at the centre of
the visible canvas, and one grid interval right and down of an earlier copy that
still stands there. Duplicate adds the copy with new ids, offset by a grid
interval. A pasted threat keeps its number when no threat in the model holds it,
so pasting after a cut restores a removed threat under its own number. Otherwise
it takes a new number, as a copy or a duplicate does while its original stays. A
pasted mitigation or assumption identical to one the model already holds links
the pasted threats and elements to that record, and every other record is added
as a new one. A pasted assumption does not apply to the model, and neither does
a pasted threat.

A threat that applies to the whole model is not copied while the model still
holds it as it was copied: under the same number, with the same title,
category, description, severity and status. The pasted elements are attached
to that threat, so cutting an element and pasting it leaves one threat under
its number, and a copy of the element joins the same threat. Its mitigations
and assumptions stay as the model holds them. Where the threat was edited or
removed meanwhile, or no longer applies to the whole model, the paste adds a
copy that does not, as for any other threat.

The announcement counts the records linked and added, the threats attached in
place of being copied where there are any, and on a copy, a cut or a duplicate
the links left behind. A duplicate counts none for a threat it is attached to,
which keeps them all. Duplicate leaves the clipboard alone. Text fields keep
their own clipboard keys, and Copy takes the text you have selected in the
panel, the register or a notice while focus is outside the canvas.

Paste reads the clipboard within the same size, depth and alias bounds as a
file, and anything that is not a Saerskriven selection makes no edit. A
selection copied by a release whose assumptions linked elements in version 1
pastes with those links. Fields of the source file that the model does not hold,
such as a Threat Dragon file's extra keys, are not copied, and the
announcement says so.

## Deleting and undoing

Select an element or flow, then tap the trash control beside the drawing tools
to delete the selection. The control stays available while the threat pane is
collapsed or expanded. Undo restores the selection's elements and their threats.

Delete or Backspace removes the selection from anywhere in the studio outside a
form field (a text box or a drop-down list). A flow attached to a removed
element loses that end and keeps the other, and a threat loses the link. A
threat the deletion leaves on no element goes with it, together with the
mitigations left on no threat, and a threat that applies to the whole model
stays. An assumption goes when the deletion leaves it with no threat, no
element and no model link. The announcement counts the flows detached, the links
dropped from the threats that stay, the threats removed and the assumptions
removed, so a threat that goes is reported once. One Delete stays one undo
step, whatever it took.

An element can be on several diagrams. Delete on such an element takes it off
the diagram on screen only: it keeps its threats and its other diagrams, a flow
attached to it is drawn away from it there, and the announcement names the
diagrams it is still on. Delete on an element's only diagram removes it from the
model, as above. **Delete from model**, in the actions menu of the panel or of
the selection's toolbar, or Shift+Delete, removes the selection from every
diagram it is on. Cut takes a shared element off the diagram on screen too, so
pasting it makes a copy. To move an element other than a flow to another
diagram, add it there with [Add existing element](#adding-an-existing-element),
which brings the flows that connect it there, then delete it here.

Every edit is one undo step: a placement, a drag, a resize, a committed field, a
paste. Selecting, panning, zooming and switching diagrams add no undo step and
leave the file unmodified. Where an undo or a redo changes another diagram and
not the one on screen, a line under the card names that diagram.

In a field you have typed in, Undo and Redo belong to the field and take back
the typing, until you leave it, or until Enter or a save takes the text. In a
field you have only opened or moved to, they act on the model.

## The view

Opening a model, or switching to another diagram, centres the diagram in the
space below the top card, so nothing opens behind the card. **Fit to view** and
**Fit selection** centre in that same space, less what the open threat panel
covers. A tall diagram opens smaller than the window alone would allow, since
the card's height and a gap under it come off the room. On a phone the sides
keep smaller margins, and a fit stays above the bar a selection's panel folds
to. The zoom controls show
the current percentage, and pressing it resets the zoom to 100%. Selecting or
dropping an element does not move the view. Tab onto an item outside the
viewport, and an arrow key that moves the selected element out of it, bring the
item back inside by the shortest pan ([Accessibility](#accessibility)).

Scrolling pans in both directions and a trackpad pinch zooms. Holding Control
(or Command on macOS) turns scrolling into zoom. A touch drag pans in Select. A
mouse drag in Select draws a selection box, or moves the selection where it
starts inside the bounds of a selection that holds an element, while a
middle-button drag, Hand or held Space pans.

## The threat panel

The panel shows the one selected element or flow, headed by its name and, for an
element on more than one diagram, the [Also on
line](#adding-an-existing-element), on two tabs: **Threats**, which carries the
element's threat count, and [**Details**](#details), which holds what is
recorded about the element itself and carries the count of its assumptions still
`unconfirmed` while there is one. Every selection opens on Threats, or on
Details where a field there holds text you typed and did not add, and the arrow
keys move between the tabs. With several selected there is no panel. The icon of
three dots beside the name opens the actions menu, which holds what acts on the
element: Rename, Position and size, Duplicate, Merge an element into this one,
the pane's width and Delete from model, each only where it applies. Focus
threats shows the Threats tab and moves focus to **Threat** at its foot, or to
its field where that is open. Selecting alone never moves focus into the panel.

On phones, selection leaves the panel folded to a bar near the foot of the
window, which reads the element's name, how many threats it has and how many of
them are open. Pressing the bar opens the panel and **Collapse pane** folds it
again, preserving draft text. Focus threats also opens it, and an action that
opens a field or a card over the canvas folds it. On wider screens, **Widen
pane** in the actions menu widens the panel and **Restore pane width** returns
it to normal, for the rest of the session. The panel covers the diagram rather
than shrinking it, so pan to reach what it covers.

A heading shows up to three lines of a name. If the name overflows, Tab
reaches the heading and the arrow keys scroll the rest into view.

Close threats, or Escape, closes the panel and returns focus to the element,
which stays selected. A second Escape clears the selection. The panel stays
closed for that element until the selection moves or Focus threats runs again.

**Threat**, the word at the foot of the tab, opens one field that finds a threat
or writes one. It lists every threat in the register that this element does not
already name, the ones attached to no element first and then the closest to what
you type, as a [filter](#finding-an-item-in-a-list) does, and after them the
text itself as a new threat. Choose a threat and it joins the element, open.
Enter in the field, or choosing the last item, writes a new threat under that
title and opens it with focus in its description. Either is one undo step.
Escape, or the word again, puts the field away. Text you type and do not add is
there again when you come back to the element.

Each threat is a row of two lines: its number and title, then its severity, its
status with a glyph of its own, its category, and a mark for each flag it
raises. A threat still open has its title in bold, and Open is the one status
drawn as a filled pill. A threat that applies
to the whole model says so on a third line, and the line after names the other
elements the threat is on, where there are any. Threats are listed by how
much risk is still live: open, accepted risk, transferred, mitigated, avoided,
eliminated, then not applicable, each status from critical down to undecided and
equal threats by number. The order is set when the panel opens or the selection
moves, and holds while the panel stays open, so a threat whose status changes
keeps its place and a new one joins the end. The Status picker lists the
statuses in the same order.

Activate a threat to open it, one at a time. The one you leave open is open
again when you come back to the element. It opens as a card in its place in the
list and scrolls to the top of the panel. Its title, severity, status and
category head the card, with any raised flag beside them, and stay pinned there
while any of the threat is in view. That heading is where they are changed, and
the only place they show. The icon of three dots in it opens the threat's own
menu, with Take off this element on an element's panel, and Delete, which says
how many elements a threat is on when it is on more than one. The chevron beside
it folds the threat again.

Under the heading come the description, the mitigations, the assumptions, the
[Links](#links), the [Tags](#tags) and [what the threat is
on](#attached-elements), each group only where it holds something. The last row
is words that add what the threat can take: **Mitigation**, **Assumption**,
**Link** and **Tag**. Each opens its one field where its group is, and pressing
the word again, opening another, or Escape puts the field away and drops what
was typed in it but not added. So does folding the threat. Opening another
threat or selecting something else does not: the text is in its field when you
come back to its threat, until you open another file or a new model.

The title and the description read as text until they have focus. A field
commits when you leave it, and the title also on Enter. Text takes the lines it
needs, so the panel is the one thing that scrolls, and Tab keeps the field it
reaches below the pinned heading, with the next field in view under it. Text
the model cannot hold stays in the field with the refused character named, and
the threat stays open until you correct or clear it. Until then no other threat
opens, and finding or writing one adds nothing and moves focus to the field
holding the refused text. That draft survives closing the panel and selecting something
else, until the file changes. Deleting a threat removes it from the model, and
so from every element it names.

### Attached elements

A threat applies to the whole model, to the elements it names, or to both, as
an assumption applies to the model, to threats, or to both. An open threat
names what it is on in one line under **On**. Activating the line opens a list
of the whole model and every element of every diagram, under a
[filter](#finding-an-item-in-a-list), with what the threat is on first and
marked. Choose an item to put the threat on it, or to take it off. The list
stays open for the next choice until Escape or a click elsewhere, and each
change is one undo step. In an element's panel, **Take off this element** in
the threat's own menu does the same for that element.

The change that leaves a threat on nothing removes it: taking it off its last
element while it does not apply to the whole model, or off the whole model while
it names no element. The mitigations and assumptions left on no threat go with
it, and the announcement says so. There is no confirmation: Undo brings the
threat back with everything the removal took, as unlinking a record's last
threat does. A threat that applies to the whole model stays when it comes off
its last element, and the announcement says that it still applies. Taking a
threat off the element whose panel you are reading takes it off that panel, so
focus moves to the threat that takes its place, or to the word that adds one.

### Mitigations and assumptions

An open threat holds its mitigations and its assumptions in two groups, each
headed by how many records it holds and left off while it holds none. Nothing
done to a record changes a threat's status.

- Every record starts folded to one row: its title, or the start of its text
  where it has none, over two lines at most, and at the end its status, which
  you can change there. A record on
  other threats adds a line saying how many ("Also on 3 other threats"), and
  an assumption that applies to the model says so.
- Activating the row opens the record in place: its status and Unlink in its
  name row, the threats it is also on by number ("Also on threats 4 and 25"),
  the first three and a count of the rest where there are more, then its title
  and text, which show no label of their own, and its [Links](#links). The same
  control folds it again. An opened record stays open until its threat closes,
  and a field holding refused text keeps it open.
- **Mitigation** or **Assumption** in the threat's last row opens one field that
  finds a record or writes one. It lists the records of that kind the model
  holds and this threat does not, the closest to what you type first, as a
  [filter](#finding-an-item-in-a-list) does, and after them the text itself as a
  new record. Choose a record and it joins folded, as does one whose whole title
  you type, in any case, before pressing Enter in the field. Otherwise Enter in
  the field, or choosing the last item, writes a new record, `proposed` for a
  mitigation or `unconfirmed` for an assumption, as one undo step. It opens
  marked **Added** until its threat closes, with focus in a mitigation's
  description, and a screen reader hears that it was added.
- **Unlink** takes the record off this threat. A record left with no threat,
  and for an assumption no model link either, is removed, and Undo brings it
  back.

A new or returning row joins the end of the group while the group is open, so
the rows you are reading keep their place.

The assumptions of an [element](#details) and of the
[model](#the-model-panel) work the same way, from **Assumption** in the row of
words at the foot of Details and of the model panel.

### The model panel

M, or Model in the menu, opens the model's own panel, which clears the
selection. It is one page, headed by the model's title, which is edited there.
Below it come the model's description, its **Owner** and its **Contributors**,
one name to a line, each where the model names any, the way to the [threat
register](#the-threat-register) with how many threats the model holds and how
many have each status, the threats on the whole model, and the assumptions that
apply to it. Focus lands on the way to the register. Whether the panel is shown
belongs to each browser tab. Selecting an element brings its threat panel back.
Escape, Close model panel, or M closes the model panel and moves focus to the
canvas.

A row in the register opens its one threat in this panel, alone, whatever it is
on, a threat on no element included. Opening the panel again brings back the
threats on the whole model, except where a threat holds refused text. An open
threat stays open when what it is on changes. A threat is read and edited here
as on an element's panel, and each summary names every element its threat is
on, says when it applies to the whole model, and reads "On no element" for one
on neither. A change that leaves the threat on nothing removes it, and focus
moves to the threat that takes its place, or to the word that adds one.

The last row is the words **Threat** and **Assumption**, and **Owner** and
**Contributors** while the model names none or the field they opened is still
open. While the model names none, Escape puts such a field away with what is
typed in it, and so does the word again with text the model refuses. Threat
finds a threat that does not yet apply to the whole model, or writes one that
does and names no element. Assumption does the same for assumptions. A folded
assumption names the threats it is also on by number. Unlink stops an assumption
applying to the model, and removes it only where it links no threat and no
element.

### Details

The **Details** tab holds the selected element's **Description**, and under it
only what is recorded: its [assumptions](#assumptions-on-an-element), its
[properties](#properties), its [links](#links) and its [tags](#tags), each group
left off while it holds nothing. The last row is words that add what the element
can take: **Property**, **Assumption**, **Link** and **Tag**. Each opens its one
field where its group is, and pressing the word again, opening another, or
Escape puts the field away. Text typed in it and not added is there again when
you come back to the element.

Each field commits when you leave it, as one undo step. Text the model cannot
hold stays in the field with the refused character named, as in a threat's
fields, until you correct or clear it, and survives closing the panel and
selecting something else.

### Properties

**Property** lists what the element's kind can hold and has nothing recorded
for, out of scope included, for every element and flow. Choosing one records it
and moves focus to its value: a flag as Yes, a text as empty, a relationship as
none.

- **Flags** offer Yes, No and Not recorded, which is distinct from No and takes
  the property out again.
- **Texts**, such as a flow's protocol, may be recorded and empty. Remove beside
  the field takes the property out.
- **Relationships**, the boundaries a flow crosses and a boundary's contained
  elements and crossing flows, read as one line. Activating it opens a list of
  the valid targets anywhere in the model, a target on another diagram with that
  diagram's title beside it, and choosing one puts it in or takes it out. The
  list stays open until Escape. The order stays as it is, a target the file
  names twice is taken out whole, and Remove takes out the relationship itself.
  Naming an element of another diagram moves a Saerskriven YAML file to
  version 3.
- **Out of scope** offers Yes and No, with its reason under it, and No takes the
  line away. A reason the element holds stays, and shows under its name while
  the element is in scope.

The fields' meaning is in [the format](saerskriven-yaml.md#security-facts).

On the canvas and in exported drawings, an element out of scope has its
outline dotted and drawn in the muted ink. A solid outline is in scope, a
dashed one is a trust boundary, and a dotted one is out of scope: a trust
boundary out of scope is dotted in place of its dashes. A flow out of scope
has its line dotted and drawn in the muted ink, and its arrowhead filled with
it. A Note, which has no outline, takes a dotted frame just outside its box
while it is out of scope. Names and badges are drawn as they are in scope. An
[accent](#accents) on an element or a flow out of scope draws the dots and the
arrowhead in its own colour in place of the muted ink. The dots are a pattern,
not a colour, so they survive forced colours.

### Links

A **Links** group sits on an element's Details tab and in an open threat, where
there are links or one is being added, and in an opened mitigation or
assumption. It lists the pages a record rests on outside the model, such as a
source file, a ticket or a design page, each by its label with the host its
address goes to beside it, so a label cannot hide where a link leads. A link
opens in a new tab, and the studio never fetches one. **Link** in the last row,
or **Add link** in a mitigation or an assumption, opens a Label field and a Web
address field. **Save link**, or Enter in either field, adds the link as one
undo step, and **Cancel** or Escape leaves the list as it was. **Edit** opens
the link's fields in its place and **Remove** takes it off, each one undo step.
The fields stay with the link you are editing while links around it come and go,
and close if that link goes. What you type in them and do not save is there
again when you come back to the element, with the threat and the record it is in
open unless you left another threat open, until **Save link** or **Cancel**, or
until you remove a link of that group or press **Edit** on another. In a
mitigation or an assumption, **Add link** and **Edit** share one set of fields,
so opening either drops the other's text. Folding a record keeps it, and folding
a threat drops it. An edit you open and leave as it was is not kept. A label is
one line of text, at most 200 characters, and an address starts with `http://`
or `https://`, holds no spaces, no user name and no password, and is at most
2,048 characters. The studio trims the spaces around both, and refuses any other
with the reason under the fields, keeping what was typed. Taking every link off
a record changes nothing else on it. A Threat Dragon save keeps no links and
says so.

### Tags

A **Tags** group sits under the Links, on an element's Details tab and in an
open threat, where there are tags or one is being added. A tag marks a set the
element or threat belongs to, such as a release, a team or a part of the system,
and means nothing to the model: it changes no status, severity, flag or
coverage, and the canvas draws nothing for it. Each tag shows with a Remove
button beside it, named for the tag. **New tag**, which Tag in the last row
opens, suggests the tags the model's elements and threats already carry that
this one does not, and **Add**, or Enter in the field, adds what it holds as one
undo step, its spaces trimmed. The field stays for the next tag until Escape. A
tag is one line of at most 64 characters, matched exactly, case included, so
`v2` and `V2` are two tags. A tag the record carries already is not added twice,
and one of spaces alone or past 64 characters is refused with the reason under
the field. Remove takes a tag off as one undo step. The [threat
register](#the-threat-register) filters by tag. A Threat Dragon save keeps no
tags and says so.

### Assumptions on an element

The Details tab holds the element's **Assumptions**: facts about the element the
analysis rests on, whether or not a threat rests on them yet. **Assumption** in
the last row finds one that is not yet on the element, or writes an
`unconfirmed` one on this element alone. The status changes in place, and
Unlink takes the assumption off this element, removing it only where it links no
threat, no other element and not the model. An opened row names the threats it
is also on, whether it applies to the model, and how many other elements hold
it. Each change is one undo step. The link is to the element, so it holds on
every diagram that draws it, and taking the element off one diagram changes
nothing. Removing the element from the model removes its links, and an
assumption left on nothing goes in the same step; merging moves them to the
element kept. The Details tab counts the element's `unconfirmed` assumptions
while there is one, as Threats counts its threats. An assumption on an element
raises no flag and puts no mark on the canvas.

## The threat register

**Threat register**, in the menu or R outside a form field, opens a table of
every threat in the model over the canvas, left of the panel, with focus on its
first row. It has the panel's top and height, and keeps room for the panel while
none is open, so the panel opens beside it. Where the window leaves too little
room beside the panel, as on a phone, the register takes the window's width and
hides the panel under it until it closes, and each row folds to its title, its
marks and its elements. Up and Down move between the titles, Home and End go to
the first and last, and Down goes from Find to the first. R while the register
is open moves focus back into it, to the row last chosen.

Each row gives a threat's number, its title with its elements under it, its
severity and its status. A threat still open has its title in bold. The rows are in the threat list's order, by how much risk is still live, and hold
that order while the register stays open: an edit updates its row in place
and a new threat joins the end. A threat that applies to the whole model
leads its elements with "The whole model", and a threat on neither reads "No
element".

The register's header narrows the rows, and a row shows when it matches every
part that is set:

- **Find** reads what a row shows: the threat's number, its title and its
  elements. It matches words as [the filter of a
  list](#finding-an-item-in-a-list) does, but keeps the rows in the register's
  order, so loose matches show only where nothing closer does. A typing slip is
  forgiven in what a row shows, not in a mitigation or an assumption. The words
  a row does not show are looked for in the threat's mitigations and
  assumptions, and one record has to hold them all: in its title, or the first
  line of its text that is not blank where it has none, or in its kind and
  status by the start of a word. The row then names that record in a line of its
  own, with a count of any others that match, so `proposed` lists every threat
  with a proposed mitigation, `unconfirmed` every threat resting on an
  unconfirmed assumption, and `mitigations` every threat that has one. A number
  typed alone reads the rows only. In a Threat Dragon file a mitigation's status
  is the one its threat's status gives.
- **Severity** and **Status** each keep one value, and **All** lets it go.
- **Tag** is there where the model's elements or threats carry a
  [tag](#tags). It keeps the threats that carry the tag chosen and those
  attached to an element that carries it.

The count beside the heading then reads how many of all are shown ("2 of 11"),
and the announcement says so too. Where no threat is left, **Clear the filters**
brings every row back. A threat edited until it no longer matches leaves the
rows. The filters are the register's alone: they dim nothing on the canvas, and
they go when the register closes.

The Register is the global threat index. Choosing a row by its title opens
that threat alone in the [model panel](#the-model-panel), landed at the top, and
shows that panel where something else was in its place. The register stays open with the row
marked and focus on its title, and the announcement says which threat opened.
A threat holding refused text in the model panel stays open there, and
another row chosen meanwhile is not marked.

Where the register hides the panel under it, choosing a row closes the register
instead, and focus moves to that threat in the model panel, as it does on
Escape. The register then opens with that row marked and focus on it, until it
is closed another way. A row chosen while another threat holds refused text also
closes the register, with focus on the field holding that text. The chosen
threat does not open, and the register next opens with no row marked.

Each element name in a row selects that element, on whichever diagram draws
it, and closes the register, with focus on the element.

Escape, or Close threat register, closes it and leaves the model panel open.
Focus moves to the threat open in the model panel, and where none is, or without
the model panel, back to where it was before the register opened.

The register covers the toolbars and cards over a selection, such as Flow route,
which Tab skips while it is open. Position and size, Change flow source, Change
flow target and Start a flow close the register as they open their card.

## Keyboard

**Keyboard shortcuts**, in the menu, or ? or F1 outside a form field, toggles
the shortcut reference: every command that has a key and every key that acts
inside a control. It overlays the left edge on a wide screen and the lower part
of a narrow one, and does not trap focus. It shows the keys of one situation at
a time, and opens on the one you are in: the selected element by name, a
selected flow, several selected, or anywhere. The others are listed beside it,
as one Tab stop whose arrow keys move between them. **Filter** searches every
situation at once, by a command's name or its key, and heads what it finds with
what to select first where the selection does not do. Escape closes the
reference while focus is inside.

Every edit has a keyboard path. Below, Mod is Command on macOS and Control
elsewhere. Whether a chord acts depends on where keyboard focus is: Open, Save,
Save as, Undo and Redo also work while focus is in a form field, Undo and Redo
until you type in it, the rest only outside one, and none works while focus is
inside an open menu or list.

| Command                                | Keys                                         | Also on                          |
| -------------------------------------- | -------------------------------------------- | -------------------------------- |
| Open, Save, Save as                    | Mod+O, Mod+S, Mod+Shift+S                    | Menu                             |
| New model                              | Mod+Shift+X                                  | Menu                             |
| Undo                                   | Mod+Z                                        | Menu                             |
| Redo                                   | Mod+Shift+Z, or Control+Y off macOS          | Menu                             |
| Copy, Cut                              | Mod+C, Mod+X                                 | Selection toolbar                |
| Duplicate                              | Mod+D                                        | Panel actions, selection toolbar |
| Paste                                  | Mod+V                                        | Menu                             |
| Select all                             | Mod+A                                        | Keyboard only                    |
| Delete selection                       | Delete or Backspace                          | Trash control, selection toolbar |
| Delete from model                      | Shift+Delete or Shift+Backspace              | Panel actions, selection toolbar |
| Add existing element                   | E                                            | Diagram menu                     |
| Rename                                 | F2, or Enter with one selected               | Panel actions                    |
| Position and size                      | Shift+P                                      | Panel actions                    |
| Change flow source, Change flow target | Shift+S, Shift+T                             | Flow route toolbar               |
| Toggle bidirectional flow              | Shift+D                                      | Flow route toolbar               |
| Reverse flow                           | Shift+R                                      | Flow route toolbar               |
| Switch boundary shape                  | Shift+B                                      | Trust boundary card              |
| Align left, right, top, bottom         | Mod+Shift+Left, Right, Up, Down              | Selection toolbar                |
| Align centres, Align middles           | Mod+Shift+H, Mod+Shift+V                     | Selection toolbar                |
| Distribute horizontally, vertically    | Mod+Shift+D, Mod+Shift+B                     | Selection toolbar                |
| Model                                  | M                                            | Menu                             |
| Threat register                        | R                                            | Menu                             |
| Focus threats                          | T                                            | Keyboard only                    |
| Start a flow                           | F                                            | Keyboard only                    |
| Add bend                               | `+`                                          | Flow route toolbar               |
| Snap to grid                           | Mod+Shift+G                                  | Menu                             |
| Fit selection                          | Shift+F                                      | Selection toolbar, zoom controls |
| Fit to view                            | Mod+0                                        | Zoom controls                    |
| Zoom in, Zoom out                      | Mod+= or Mod++, Mod+-                        | Zoom controls                    |
| Reset zoom to 100%                     | Mod+1                                        | Zoom controls                    |
| Next diagram, Previous diagram         | PageDown, PageUp, with more than one diagram | Keyboard only                    |
| Select                                 | V, 1 or Escape                               | Toolbox                          |
| Actor, Process, Store                  | A or 2, P or 3, S or 4                       | Toolbox                          |
| Trust boundary, Trust boundary curve   | B or 5, C or 6                               | Toolbox                          |
| Note                                   | N or 7                                       | Toolbox                          |
| Hand                                   | H, or hold Space                             | Toolbox                          |
| Keyboard shortcuts                     | ? or F1                                      | Menu                             |

Enter on a focused element selects it, and a second Enter edits its name.

In the tools row, the accent bar and the selection's toolbar, Left and Right
move to the next or previous button and Home and End to the first or last, so
each row is one Tab stop ([Accessibility](#accessibility)). In the list of Add
existing element, of what a flow can run to, of a word that adds, of what a
threat is on and of a relationship, and between the titles of the threat
register, Up, Down, Home and End do the same ([Finding an item in a
list](#finding-an-item-in-a-list)).

## Accessibility

Tab reaches the card, its [accent bar](#accents) last and only while the bar is
active, then the diagram's flows and elements, every flow before every element,
then the threat register while it is open, then the panel. Where
the register covers the panel, in a window too narrow for both, Tab skips the
panel until the register closes.

The tools row, the trash included, the accent bar and the toolbar under several
selected elements are each a toolbar and one Tab stop. Inside a row, Left and
Right move to the next active button and stop at the ends, and Home and End go
to the first and last. Tab enters a row on the button last focused there, else
on the pressed one, else on the first active one, and skips a row with no active
button. Each button keeps its name, its pressed state and, where it runs a
command, its tooltip. When the button that holds focus goes inactive, as the
trash and the swatches do once nothing is selected, focus moves to the selected
element or flow, or else to the canvas.

Every element and flow is a tab stop whose accessible name comes from the
model: its name, its kind, what its badge says, and each flag its threats
raise. A flow also names the elements it runs between, and an end drawn away
from its element as on another diagram. An element on more than one diagram
ends by naming the others ("also on Payments"). Its description names the keys
that select it, open its menu and open the shortcut reference, which lists the
rest. The inline name field is
named "Name of" the element it renames. Selection is a dashed frame and a
heavier line, and focus is a separate ring, so neither depends on colour and
both survive forced colours. A picked box in the Add existing element and
Merge lists takes a heavier border and a fill, the system highlight in a
contrast theme. The diagram follows the system contrast theme,
whatever Appearance selects. The grid is not drawn in a contrast theme, but
snapping still works. A badge carries its open count over a severity
letter, and a flag is a triangle marked `!`.

A focused element or resize control that lies under the threat panel, the
threat register or the Reconnect flow or Trust boundary card shows its ring
under that pane, and the canvas does not move for it. What lies over the canvas
plays no part in where the view goes.

The view does move to bring an item into the viewport, the canvas's own area.
It pans the shortest distance that brings the item's whole focus ring inside,
to the border it had crossed, when:

- Tab or Shift+Tab puts focus on an element, a flow, a resize control, or a
  bend, flow end or curve point handle that lies partly or wholly outside.
- A key returns focus to such an item while Tab still steers, as Escape from a
  resize control does. Tab steers from the press until the next press of a
  mouse button, a finger or a pen.
- An arrow key moves the selection out of the viewport. No Tab is needed.
- An arrow key on a resize control carries that control out of the viewport.
- An arrow key moves a focused bend, free flow end or curve point out of it.
- An arrow key moves a bend being placed out of it, from Add bend or Move bend.
- Enter or Space chooses what a [flow](#flows) runs to, and the flow it draws
  lies partly or wholly outside. No Tab is needed.

What is followed is whatever holds focus. A box selection is followed as a
whole, by the frame around it. With several elements picked one at a time with
Shift, only the focused one is followed, and the others can leave the viewport.
The one exception is a bend being placed: the Flow route toolbar holds focus
then, and the view follows the bend, to just inside the border. Escape puts the
bend back where it was, and the view stays where the follow took it (focus
returning to the flow moves it only while Tab still steers).

The pan takes about half a second. It is a single step where the system asks
for reduced motion, and for each repeat of a held arrow key. It keeps the zoom
and never centres the item. Scrolling, dragging or zooming while it runs takes
the view over. For an item larger than the viewport, the view moves the least
that fills the viewport with the item, its nearer edge at the border.

No pointer action is followed.

The Position and size and flow end editors return focus to the selected element
when they close. Deleting the focused element from the canvas moves focus to the
canvas, and so does a delete, an undo or a redo that takes the panel with the
control that had focus. Escape clears the selection and leaves focus on the
element or flow that had it. From a resize control, a bend or end handle, a
point handle or the route toolbar, it moves focus to the selected element or
flow, and so does the second Escape on an icon of the Flow route toolbar or the
Trust boundary card, once the first has closed its tooltip. Straight after a box
selection, Escape moves focus to the canvas, and so does the second Escape on an
icon of the toolbar under several.

React Flow gives the canvas `role="application"`, which turns off a screen
reader's browse mode there: Tab reaches every element, but the reader's own
navigation keys do not.

## Current limitations

- The view is not brought to an item under a pane, nor to one a pointer action
  leaves outside the viewport, such as a flow drawn by dragging or by pressing
  its target in the list ([Accessibility](#accessibility)).
- Records have no list of their own: a mitigation is reached through its
  threats, which the register's Find reads, and an assumption through its
  threats, its elements or the model panel. Find does not reach a record
  on no threat, nor the text of a record past the line that names it.
  The model's explicit record removal has no control.
- In Safari, record rows in view move when another tab adds a record above them.
- The panel's threat list has no filter or search, and neither it nor the
  threat register has an order but the one above.
- A flow with a free end is not offered to another diagram. The MCP server's
  `place_element` places one ([shared elements](mcp.md#shared-elements)).
- A threat's id and number cannot be edited.
- A custom methodology cannot be created in the studio. A threat that arrived
  with one shows it and can be moved to a listed category.
- Markdown in a description is edited as source, with no preview. A source
  a record rests on can be a [link](#links), which opens.
- An element under the panel cannot be clicked. The keyboard still reaches it.
- On a touch screen, a double tap on an element the panel opens over can land
  in the panel, since two taps rarely fall as close together as two clicks.
