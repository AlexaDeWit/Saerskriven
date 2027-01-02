# Studio UI components

Behaviour comes from [Radix](https://www.radix-ui.com/) headless primitives,
imported from the single `radix-ui` package, and nothing here adopts a
component kit. Styling is a CSS module per component, drawing every colour,
space and radius from the design tokens, with Radix state read through its own
`data-state` and `data-highlighted` attributes rather than through classes a
component would have to keep in step. No CSS-in-JS, no Tailwind, and no second
stylesheet.

## Modules

| Module                                                         | What it holds                                                                                                                                |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `enum-field.tsx`                                               | `EnumField`, the listbox control                                                                                                             |
| `choice-field.tsx`                                             | `ChoicesField`, a line that opens a list under a filter, for a choice of several among all a model holds                                     |
| `filter-field.tsx`, `filtered-list.ts`, `fuzzy-search.ts`      | The filter over a list, the keys between the two, and what a search matches and in what order                                                |
| `option-text.tsx`, `scroll-box.ts`                             | An option's label, suffix and detail as every list draws them, and the box a field's list is placed within                                   |
| `capped-list.tsx`                                              | `CappedList`, the select overlay with a height cap and a cue at each cut edge                                                                |
| `cursor-row.module.css`                                        | The row under a list's or a menu's cursor, which every listbox and menu row takes beside its own class                                       |
| `severity-field.tsx`, `status-field.tsx`, `category-field.tsx` | `EnumField` bound to a model schema                                                                                                          |
| `text-field.tsx`, `grow-to-content.ts`                         | `TextField` and `ProseField` with their draft state, and textarea growth                                                                     |
| `typed-text.ts`                                                | What is typed in a field and not committed: its commit for a save, whether any is yet to be added or is refused, and whose undo the chord is |
| `live-region.tsx`, `failure-notice.tsx`, `detail-lines.tsx`    | Announcements, the refusal notice, and notice lines as a list, folded under a summary when one is given                                      |
| `error-boundary.tsx`                                           | The last stop for a throw                                                                                                                    |
| `control-tooltip.tsx`                                          | Pointer and keyboard tooltips shared by icon controls and export menu items                                                                  |
| `visually-hidden.tsx`                                          | Text for assistive technology that is not drawn                                                                                              |
| `external-store.ts`                                            | The subscription helper every module-level store in the studio shares                                                                        |
| `handler-slot.ts`                                              | The slot a module keeps for the one handler a mounted component lends it                                                                     |
| `close-focus.ts`, `measure.ts`                                 | Keeping a closed dropdown from taking focus back, and measuring an element                                                                   |
| `review-order.ts`                                              | The order threats are reviewed in: by status from the most risk left live, then by severity                                                  |
| `listed.ts`                                                    | A list in the locale's words, its items left in place for a caller that draws them as controls                                               |
| `toolbar-row.ts`                                               | One Tab stop for a row of buttons, with the arrow keys, Home and End inside it                                                               |

## Tokens

The values are the canvas package's `tokens.ts`
([the visual system](../../../../packages/canvas/README.md#the-visual-system)),
projected as the `--saer-*` custom properties `tokenStylesheet` writes into the
document head through [`../../initial-page.mts`](../../initial-page.mts). The
browser receives that sheet before the app script, so the loading indicator
and the diagram use the same canvas ground. A blocking script beside the sheet
applies a saved Light or Dark choice before the first paint, and
[`../theme.tsx`](../theme.tsx) applies later choices by setting
`data-saer-colour-mode` on the document root. The choice persists in
`localStorage` under `saerskrivenColourMode`, through
[`../preference-storage.ts`](../preference-storage.ts), which the language
choice reads and writes the same way, and invalid or unavailable stored data
selects System. A colour written into another stylesheet is a failing
spec, `../styles.spec.ts`, which walks the production files of this app and of
the canvas package for one.

Every colour token is declared for the light table, again under
`prefers-color-scheme: dark` from the dark table, and again under each forced
mode. That is the whole of dark mode: a control reads the same property either
way and no component asks which mode it is in. The type scale, spacing, radius
and focus ring are declared once. Every colour role has a property whether a
control reads it yet or not, so the light and the dark blocks stay one list.

Several properties are read by both the chrome and the diagram: the raised
surface is a panel in the chrome and the fill inside every element outline,
the canvas colour is the ground and the backing under a flow's name, and the
two inks letter both. The actor and process washes, the badge ground and the
severity tones are the diagram's own, and the threat summary uses the same
tone classes as the canvas. `--saer-chrome-block-size` and
`--saer-chrome-reports-block-size` are placeholders the chrome card
(`../app/chrome.tsx`) overwrites with the measured heights of the card and the
notices under it. `--saer-pane-block-start` adds those heights and the gutters.
Activity announcements remain available to screen readers without taking space,
and the line of a refusal is left out of those heights, so it moves nothing.

A control never suppresses the focus indicator and never invents its own: it
applies the focus tokens in `:focus-visible`, swapping the ring's colour only
where the accent is the background it would be drawn on. On a panel's text
field the ring takes the place of the field's own border rather than standing
outside it. A heading that takes focus only so a screen reader starts there
draws none. A list or menu row draws a thinner line in the ring's colour round
the row under the cursor, pointer or keyboard alike, over the accent's tint
(`--saer-colour-accent-tint`), so the solid accent marks only a state that is
switched on, such as the selected tool.

## Adding a control

1. Take the primitive from `radix-ui`, and read its options from the model
   rather than retyping them.
2. Add a CSS module beside it, built from the tokens.
3. Give it a visible `<label>` tied to the primitive's own control element.
4. Keep an overlay inside the control's own element rather than letting the
   primitive send it to the document body, so it sits in whichever landmark
   the panel declares.
5. Add a spec beside it.

## What a composed control owes

The primitive underneath is not the bar, the component here is. Every control
carries a label association, a keyboard path from Tab through commit, and the
role a screen reader expects, and a spec proves all three. `jsx-a11y` in
`.oxlintrc.json` is the static half of that, and the axe-core run in
`apps/studio-e2e` is the runtime half, auditing the page at rest and every
open overlay in its own scope.

A control takes its value as a prop and reports an edit through one commit
callback, so the edit becomes a store action and is undoable. No form library
holds it and no control holds model state of its own. A commit that would not
change the value dispatches nothing ([the commit
rule](../panel/README.md#the-commit-rule)).

`EnumField` is the worked example, and `SeverityField`, `StatusField` and
`CategoryField` are it three times: each reads its options from a model schema,
so the field offers what the model names and nothing else, and each maps the
stored value to a catalogue message. `StatusField` lists them in the order the
threat panel lists threats, from `review-order.ts`. `labelOf` is required, so a
stored value is never drawn as its own label. It can return an `OptionText`: a
`suffix` that tells two like labels apart, drawn on its own line so the cut
below cannot hide it, and a `detail` line under the option. The trigger and
each option draw at most two lines of their label, so a long label cannot grow
the trigger past the room its listbox needs, and a caller can cut the trigger
shorter. The accessible name is still the whole label, its suffix and its
detail, in visible order. The listbox keeps to the sides and the top of the box
the field scrolls in, the panel body, so it opens clear of the chrome card and
the pane header, and has the window's room below it (`paneClearance`), since a
pane that holds little is shorter than a list. Radix hides the listbox's scrollbar, so where the options run past
that room a chevron at the cut edge says the list goes on, and scrolls it while
a pointer rests on it. The trigger and the options draw a label in the case it
arrives in, the catalogue's or its author's, so a value reads in the field as
it does in the threat summary.

`ChoicesField` is for a list as long as the model is. Radix's select matches
typing against the start of a label and has no room for a text field, so this
is a Radix popover instead: a button, and a filter over a list of buttons, the
shape the Add existing element picker has. The two share the filter and its
keys, which find their parts by the attributes `filtered-list.ts` names. Focus
opens on the list, and a character typed there moves focus to the filter as the
key goes down, so it lands in the field and a touch screen raises no keyboard
until the field is touched. `fuzzy-search.ts` ranks by how a word matched
rather than by a score, so a loose match never stands above a sure one. The
threat register keeps its own order, so it takes loose matches only where there
is no other. An option goes in or out as it is pressed and says which it is
(`aria-pressed`), and the list stays open.

`EnumField`, `TextField` and `ProseField` take a `shownLabel` that draws a
shorter label, or none, where the surroundings already say what the field is.
The control keeps `label` as its accessible name, and a refusal still names
the field by it. `EnumField` and `ChoicesField` drawn quiet, and a `ProseField`
whose `look` is `text` or `title`, read as the text they hold until a pointer or
focus reaches them, for a value that is read far more than it is changed. A
`title` is one line that wraps: Enter commits it, and a pasted line break
becomes a space.

A text field is the one control that holds anything: what is typed is its own
until it is committed, which is what keeps text the model refuses on screen to
be corrected. It commits when it is left rather than as it is typed, and it
lends that commit to `typed-text.ts` meanwhile, so that a save, the
tab closing, and Open or New model before it asks take the text without moving
focus. It follows the value it is given
whenever that value moves, which is how an undo lands in a field a person is
looking at. The one exception is a value that is only the kept form of what is
typed, which `stored` gives, as the names of contributors are: the field leaves
the text as it was typed. Every change to whether the model is refusing what it
holds is reported through a second callback, because a refusal shown in the
field alone is one nothing announces and nothing can keep on screen. The field
shows the character clause alone, the label above it already naming the field,
and the sentence the callback carries names the field and goes with the text. A
field can be opened on a draft reported that way, which is how the threat panel
puts a refused draft back after the panel itself has been unmounted ([the
panel](../panel/README.md)).

`ProseField` starts at eight lines and grows with its text to 24, past which it
scrolls. A `compact` one, as every description in the threat panel uses, starts
at two lines and grows with its text without a bound, so it never scrolls inside
its own box. Both keep manual vertical resizing, which one that reads as text
gives up, along with the two lines, where the browser sizes it to its text. CSS `field-sizing: content`
does the growing where the browser supports it (`sizesFieldsToContent`).
Elsewhere, Firefox among them, `growUnlessResized` sets the height from the text
after each render through `growToContent`, which the canvas rename field also
uses, under the same CSS bounds. Once a person drags the resize handle, the
field keeps that height and stops growing.

## What is here that is not a control

`LiveRegion` is the one way anything here announces. An unnamed use is an
atomic polite status whose empty host stays mounted before and after each
message, so assistive technology observes later content changes. A transient
edit status ends at the next action that moves canvas or panel state, on the
store's subscription ([the store](../store/README.md#the-shape)), and repeated
words use a new sequence key to announce again. A named use holds durable
feedback.

`FailureNotice` renders `StudioFailure` inside a named region, whatever
produced it, so one region shows the model refusing an edit, a codec refusing a
file, and the platform refusing to hand one over. It words every variant, and
keeps a codec's paths because they say which line of a file was refused. Its
Dismiss button dispatches `Action.DismissFailure` rather than taking a
callback. Several paths fold behind a disclosure naming how many there are
(`DetailLines`, which the file reports use too), so a refusal naming a path per
line does not fill a phone screen. `FailureNotice`, inline field errors and the
loss report stand until the state they describe resolves or the person
dismisses them, never on a timer.

`ErrorBoundary` is the last stop for a throw from anywhere below it, and is a
class because React offers no other way to catch one. It holds the only
component state in this directory for that reason, and needs no live region,
because it replaces the tree it was guarding rather than announcing into it.

A module-level store built with `external-store.ts` holds its value, calls
`notify` after the value moves, and components read it through `use`, which
wraps `useSyncExternalStore`.
