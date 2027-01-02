# The studio's model store

One store holds the whole studio: the model, history, transient view state,
file lifecycle, last refusal, and recovery status. Outside a spec reset,
`dispatch(action)` is the only way the state moves. It applies one pure
`reduce(state, action)`. Views read through selectors.

Zustand hosts it because React Flow is built on it, so the canvas and the
studio subscribe the same way and a component re-renders only when the slice
its selector returns changes. React Flow's internal stores are its own, read
through its hooks. The reducer shape and the
immutable snapshots the undo stacks hold are the constraint, not something the
host provides.

## Modules

| Module                 | What it holds                                                                                                                             |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `state.ts`             | `State`, its enums, the initial state and the placeholder model                                                                           |
| `actions.ts`           | The `Action` union                                                                                                                        |
| `reducer.ts`           | `reduce`, the one pure function                                                                                                           |
| `store.ts`             | The store, `dispatch`, `useModelStore` and the canvas-or-panel change subscription                                                        |
| `selectors.ts`         | What views derive from the state                                                                                                          |
| `selection.ts`         | `sameSelection`, the comparison the reducer uses to keep an unchanged selection's array identity                                          |
| `deletion.ts`          | `deletionsOn`, what a Delete on the diagram on screen does to each element it names                                                       |
| `recovery-storage.ts`  | The recovery snapshot and the restore mark                                                                                                |
| `joined-history.ts`    | A history that starts where its tab opened, joined to the steps another tab took before                                                   |
| `sync.ts`              | The tab sync channel                                                                                                                      |
| `development-model.ts` | The model a development session injects, read in development builds only                                                                  |
| `../reason.ts`         | A thrown or rejected value as text, shared by the store, the file modules and the error boundary, so the store imports nothing from files |

## The shape

- `state.ts` holds `State`, the `FileLifecycle` and `StudioFailure` enums, the
  state a model starts in, and the placeholder model the studio opens on until a
  file is opened. The stacks hold whole models: the model's operations return
  new models sharing everything they did not change, so a snapshot is cheap. The
  placeholder is the smallest data-flow diagram, an actor, a flow and a store,
  sized on the studio's grid so no name wraps and the flow's name has room clear
  of both boxes. `placeholderIn` writes it in a language, one model for each, so
  its identity says whether it is still untouched. Its title is the
  `defaults.untitled-model` message, the name every caller with a translator
  passes `nameOf` for a model in no file, so the tab, the file controls and a
  saved file read one string.
- `actions.ts` is the `Action` union, an Effect `Data.taggedEnum`. A model edit
  carries one operation and its arguments, so an unlink that removes a record
  from its last reference is one undo step. `MoveElements` and `RemoveElements`
  fold the matching operation over one ID array, and `DeleteFromDiagram` folds
  over its IDs taking an element on another diagram off the one it names and
  removing every other from the model, `SetAccent` hands its ID array to the one
  operation that takes several, and `PlaceElements`, `InsertFragment` and
  `ArrangeElements` apply an Add existing element, a paste or an arrangement
  atomically, before history records the result. `MergeElements` merges one
  element into another, and takes the merged id out of the selection and the
  inline editor as a removal does. `AddDiagram` appends a diagram and shows it,
  the one edit that moves the view as well as the model. The other tags cover
  history, the diagram on screen, selection, inline editing, files and failures.
  An edit that writes geometry carries `decimals`, the count of decimals its
  model operation stores at ([Stored decimals](#stored-decimals)).
  `DismissFailure` puts `lastFailure` away and touches nothing else. `Saved`
  names a file as `Opened` does, because a first save is a save-as, and folding
  both into `file` keeps "this model lives in this file" one fact. It carries
  the model that was written, so an edit made while the write ran stays unsaved.
  `Closed` returns to the state the studio booted in, placeholder model and all
  in the language it carries, so nothing of the file that was open survives for
  a later save to merge onto. `Imported`, a model converted from a format
  Saerskriven only reads, arrives unsaved under a new name, with no document
  retained.
- `reducer.ts` is the one pure function, beside the private helpers its arms
  share. It is total: an operation the model refuses leaves the present and
  both stacks alone and records the refusal in `lastFailure`, so no dispatch
  fails and no view handles an error. A successful edit pushes the old present
  onto `past` and clears `future`.
- `store.ts` creates the vanilla store. `dispatch` applies the reducer, writes
  recoverable changes, publishes the state, and sends the result to the other
  tabs ([Other tabs](#other-tabs)). `useModelStore(selector)` is the React
  half. The store opens from recovery, the development model, or the
  placeholder, in that order. `onCanvasOrPanelChange(changed)` subscribes to
  the model on screen, the selection and the open inline field, which is the
  lifetime of a transient status: it ends at the next action that moves one of
  the three, never on a clock.
- `selectors.ts` derives what views show. `isDirty` is `present !== saved` by
  identity, so undoing back to the saved point clears it with no bookkeeping.
  `holdsUnsavedWork` adds a recovery snapshot that startup could not read or
  left unrestored to that, for Open and New model, each of which would
  overwrite or clear it.
  `modelAsOpened` is the present model while both stacks are empty, which is
  how the canvas tells a model that arrived from one that was edited
  ([the canvas](../canvas/README.md#the-view)). `windowTitle` names the browser
  tab with `nameOf` the file ahead of the product name, so the tab and the menu
  cannot disagree. `showingPlaceholder` identifies the untouched opening state.

The active diagram, the selection, whether the model panel is shown, the inline
editor, the last refusal, and the file lifecycle stay out of the undo stacks.
`ShowModelPanel` shows the model panel and clears the selection, a `Select`
naming an element hides it, and `HideModelPanel` hides it. `activeDiagram`
names the diagram on screen, and nothing until one has been chosen or moved.
`MoveDiagram`, and a follow of another tab's edits, name the one on screen, so
a new order leaves it there. `DeleteDiagram` keeps naming the diagram it takes
away, so an Undo shows it again unless another diagram was named in between.
`SelectDiagram` sets it, clears the selection and closes the editor, since both
belong to the diagram left, and moves neither the model nor the history. The
`activeDiagram` selector falls back to the first diagram while the model does
not hold the one named, so an open, an undo or a redo that takes the diagram
away leaves the canvas on something. `selection` is a unique, ordered array of
element IDs, and an unchanged selection keeps its array identity, so repeated
canvas callbacks do not erase the announcement for the selection change they
completed. A removal drops every removed ID from it and closes a matching
editor. An undo or a redo drops an ID the model holds that the diagram on
screen no longer places, and keeps one the model no longer holds, so a redo
that brings an element back brings its selection back too. Following another
tab drops both. `inlineEditor` names the element and whether the field edits its name
or its Note text. It is in the store because a command reaches it from the
keyboard. Being total, the reducer cannot refuse `Opened` or `Closed` over
unsaved work, so those guards, and the one on closing the tab, belong in the
view ([the file bridge](../files/README.md)).

`FileLifecycle.Opened` carries the file's name and its `RetainedSource`: the
format it was read as, and the wire document that read produced. A save merges
the model onto that document, and what Saerskriven does not model survives
only that way. It rides in the store so that one dispatch settles which file
the model lives in and what a save merges onto, and it stays out of the stacks
with the rest of the file: an undo moves the model, never the file. The type
comes from `@saerskriven/formats`, where it is declared beside the detected-read
union it mirrors, so a document cannot be filed under the wrong format.

## Stored decimals

An edit that writes geometry carries `decimals`, and its arm hands the count
to the model operation it calls, which rounds what it writes
([the model](../../../../packages/model/README.md#operations)). The actions
are `AddElement`, `PlaceElements`, `MoveElement`, `MoveElements`,
`ArrangeElements`, `ResizeElement`, `RemoveElements`, `DeleteFromDiagram`,
`SetFlowWaypoints`, `SetFlowEndPosition`, `SetAwayEndPosition` and
`SetBoundaryShape`. The field is required, so an edit that means the operation
to store what it computes says `undefined`, and one that forgot does not
compile. The store holds no count of its own and rounds nothing itself. Which
count an edit names is the canvas's to say
([the canvas](../canvas/README.md#rules-for-changes)).

## Recovery

`recovery-storage.ts` owns loading, replacing, and clearing one snapshot under
`saerskriven:studio:recovery` in `localStorage`. Version 2 of the snapshot
stores the model as the Saerskriven YAML wire document a save writes, version
2 or version 3 by
[the write rule](../../../../docs/saerskriven-yaml.md#which-version-a-save-writes),
with dirty status, the file lifecycle (name, format, and the retained wire
document of a Threat Dragon file, since a Saerskriven YAML save projects the
model and reads none), the studio version that wrote it, and the active
diagram as an optional field, so a snapshot written before that field existed
still loads. A restored active diagram the model no longer holds is dropped.

The snapshot holds a document of [the native
format](../../../../docs/saerskriven-yaml.md) rather than the model, so it
inherits that format's compatibility contract: a session survives every
upgrade a file in that format survives, a field added to the model costs the
snapshot nothing, and a stored version 1 document, or the retained source of a
version 1 file, restores through the formats package's migration rather than
one of the snapshot's own. A document of a version this release does not know
is rejected like any malformed snapshot. The studio version in `writtenBy` is
information for a refusal, never a guard on what loads. Going through the
format costs the order of the threat register, which a restore puts in number
order as an open of the saved file does.

Version 1 of the snapshot held the model itself, and nothing maps it. It is
refused with a reason saying an earlier release wrote it, distinct from the
reason a malformed or unsupported snapshot gets, and the placeholder opens.

`dispatch` writes each changed recoverable field before it publishes the new
state, and the reducer performs no storage work. The snapshot excludes the
stacks, the selection, whether the model panel is shown, rename state,
and the last failure. Startup bounds and parses the stored text before its
schema validates the version, document, file data, and retained source.
Missing data opens the placeholder without a report, and rejected data opens it
and records `StoredRecoveryRejected`. A snapshot that was rejected, or that
storage would not hand over, also sets `recoveryUnread`, which stays set
through a dismissal of the notice and a failed write and clears at the first
recovery write that lands, since that write is what replaces the snapshot.

The snapshot is written before the model it holds is drawn, so a start cannot
assume the studio can draw what it restores. A start that restores a snapshot
first raises the restore mark, a flag under `saerskriven:studio:restoring` in
the tab's `sessionStorage`. A reload of the tab keeps it, a tab duplicated from
this one starts with a copy of it, and any other tab starts without it.
`useRestoreSettled` (`../app/restore-settled.ts`) lowers it once the studio's
first draw has stood for two animation frames, and leaves it raised where the
error boundary took over before then. A tab that is hidden as it first draws
has no frames, so there the mark also comes down after one second. A tab that
is shown waits on its frames alone, however long its first draw takes, and one
hidden between its first draw and its second frame keeps the mark until it is
shown again. A start that reads a snapshot and finds the mark raised takes it
that the last start in this tab did not draw the session: the draw threw, never
returned or ran the tab out of memory, or the tab was reloaded or closed before
the mark came down. It does not restore: it lowers the mark, leaves the
snapshot where it is, opens the placeholder, records `StoredRecoveryRejected`
with the problem `RestoreUnfinished`, and sets `recoveryUnread`, as a start
that could not read its snapshot does. The next reload finds the mark lowered
and tries the restore again, which gives a tab that was only reloaded while it
drew its session back. A start with no snapshot, or with one it could not read,
never raises the mark, and neither does following another tab. Storage that
throws reads as a lowered mark and skips a write.

A successful write marks the state recoverable. A failed write records
`RecoveryUnavailable` and leaves that mark false, and a later recoverable change
retries. The close guard reads that mark with dirty status (`needsCloseGuard`).
Close clears the snapshot, and a failed clear keeps the session open for retry.
The snapshot never holds a browser file handle.

### Other tabs

`sync.ts` carries every change that moved the model, a stack, the saved point or
the file to the other tabs of the origin over a `BroadcastChannel`, which never
delivers back to the sender, and the other tabs fold it into `Followed`. The
message is the model, both stacks, the saved point, the file, whether the
recovery storage holds it, and whether the change opens another model or saves
this one, sent by structured clone, which keeps the references the stacks and
the identity-based dirty check share. Selection, an open field, the diagram on
screen and whether the model panel is shown stay with the tab that made them,
the first two trimmed to the elements the adopted model still draws and the
diagram falling back to the first where the adopted model lacks it. A diagram
switch writes the shared snapshot, so a reload restores the diagram whichever
tab switched last, but publishes nothing. Following writes nothing and publishes
nothing. The file session watches the channel ([the file
bridge](../files/README.md)), because a model another tab wrote is one the
handle it holds does not describe.

A message is trusted on its build alone: it comes from this origin's own code,
and the envelope carries the commit CI built the bundle from (`studioBuildId`),
so a tab left open across a deploy and a tab on the new code ignore each other.
That is what lets a message carry the model as the running code holds it, with
no format in between. State that outlives a build travels in the recovery
snapshot instead, which is why the snapshot holds a document and the channel
does not. Two tabs editing at once each adopt the other's result, so they
diverge until the next change in either, while the recovery storage holds
whichever wrote last.

A tab opened later starts from the recovery snapshot, which holds no history, so
once it has mounted it asks the other tabs for the steps before it
(`joinOtherTabs`), under an id of its own. Until it knows them, its state and
every change it publishes carry that id as `begins`, which says that the stacks
go back only to the ask. Each tab answers with the state it holds, unless that
is the untouched placeholder, and remembers that state by the id. So every tab
joins the two halves for itself (`joinedHistory`): the tab that asked as the
first answer arrives, and the others as a change that begins at an ask they
heard does. Nothing is published for the join, and it moves no model: `Joined`
writes the stacks and the saved point alone, whatever order suspended tabs catch
up in. Where the later tab did not open on the model the other held, which tabs
on two builds or a failed recovery write can bring about, that model is kept as
a step between the halves (`restoresAlike`), and its saved point is not taken. A
tab remembers the last few asks that it or another tab answered.

The id travels with the history rather than the tab, so a third tab that starts
from a tab still waiting waits for the same answer, and an answer can itself
begin at an earlier ask. `savedUnknown` beside it says that the tab has not
saved since its start, which is when the saved point comes from the tab that
answered: a snapshot says at most that there is unsaved work, not what the file
holds, and can have been written by a tab that did not know of it yet. A
restored model that the other tab's unsaved one is kept as a step before reads
as unsaved as well, since replacing it would drop that step. Opening another
model ends the wait and forgets every remembered state. A start that left its
snapshot unread asks as any other does and keeps the placeholder on screen, with
the session as the step before it. So its first edit, which reaches every tab,
takes the work of none away. Where that step holds unsaved work, the placeholder
stops reading as the saved model with the tab's first change, unless that change
is a save, so undoing back to it leaves New model and Open asking, and the close
guard too where no snapshot holds the session. Until its first change the tab
answers an ask with what it was answered itself, so that its placeholder is a
step in no other tab, and a file that fails to open in it changes nothing for
the others.

## Rules for changes

- A reducer arm changes the model only by calling a `@saerskriven/model`
  operation and folding its `Result`. Never assign into `state.present` or
  into anything it holds: the stacks share those objects, so one write in
  place rewrites every snapshot at once and takes undo, redo and unsaved work
  down together. The spec that holds this clones the state with
  `structuredClone`, so `State` holds plain data: no function, class instance
  or ref goes in it. The state it clones has a file open, carrying the wire
  document a read retained, because a guard only covers what the clone is
  handed.
- A new mutation is a new action tag, a reducer arm, and a spec. Never a store
  method that edits the state beside the reducer, and never a copy of model
  state held in a component.
- A new kind of refusal is a `StudioFailure` member, not a second field beside
  `lastFailure`, so a view renders one value however the refusal arose.
  `failedSave` beside it is never rendered: it brings a refused save back into
  `lastFailure` once a later refusal is put away, since the file still lacks the
  work.
- `reduce` folds the action with Effect's `$match`, whose cases object is typed
  by the union, so a tag with no arm does not compile and an arm for a tag the
  union does not declare does not either. Keep it that way.
- The spec tables are typed over every model tag too, so a new operation cannot
  land without its happy-path case, its refusal, its undo round-trip and its
  purity case.
- Views read by selector. A selector that builds a fresh array or object needs
  zustand's `useShallow` at the call site, or the component re-renders on every
  dispatch.
- A high-frequency gesture reaches the store once, at its end. React Flow keeps
  positions during a drag, and a drop dispatches one `MoveElement` or one
  `MoveElements` for the full selection.
