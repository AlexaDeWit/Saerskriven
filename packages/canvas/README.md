# @saerskriven/canvas

The drawing primitives a diagram is made of, shared by the interactive studio
and by headless rendering: one glyph component per element kind, the flow
edge and its path maths, the threat badges, the handle geometry, the text
wrapping, label placement, and one stylesheet. Everything is presentational
and stateless, and every number it draws comes out of the model. Imports
`@saerskriven/model` and no other internal package.

React Flow renders a node as positioned HTML rather than as part of one SVG
document, so what is shared is not the canvas but the pieces inside it.
`packages/render` composes these primitives into a standalone SVG, and the
studio wraps the same ones in React Flow nodes and edges, so geometry, glyphs
and paths cannot drift between what a browser shows and what the CLI writes.

Behaviour is documented in TSDoc beside the code. This README says what each
module is for and what a consumer has to do.

## Laying a diagram out

[`layout.ts`](src/lib/layout.ts): `layoutDiagram(diagram, model)` turns one
diagram into `nodes`, `edges`, `unplaced` and `bounds`. Paint `nodes` and then
`edges`: boundaries come first so they sit behind what they enclose. A flow
end naming an element the canvas draws as no box leaves that flow out of the
layout and in `unplaced`. `canvasNodeOf` converts a single element and
`isBoundary` tells a trust boundary node apart.

[`away-ends.ts`](src/lib/away-ends.ts): a flow end attached to an element the
diagram does not place is drawn at the point its placement holds, as a free
end is, and the flow's `sourceAway` or `targetAway` names the element.
`awayEndLabels` hangs a dashed frame holding the element's name beyond that
point, on the side the line arrives from, and the glyph draws it apart from
the flow's scope and accent. `drawnBounds` holds the frame. The studio's sheet
always carries its rule, and `renderCanvasStylesheet` writes it only for a
drawing that holds such an end.

[`bounds.ts`](src/lib/bounds.ts): `bounds` and `drawnBounds` hold everything
the layout paints except stroke widths, which a caller sizing a viewBox pads
for. Nothing else needs padding.

[`layout-move.ts`](src/lib/layout-move.ts): `flowLabelFollows` and
`flowWithFollowedLabel` carry a settled flow label along a path the studio
changes, without the diagram-wide label search.

[`text-placement.ts`](src/lib/text-placement.ts): `nodeTextPlacement` and
`textPlacementCorners` say where an element's text hangs and what box it
fills.

[`flow-labels.ts`](src/lib/flow-labels.ts) draws a flow's badge and name as
one block, the badge first, on a backing in the canvas ground colour
([`flow-blocks.ts`](src/lib/flow-blocks.ts)). The block sits on the flow's
line, which it breaks, starting at the middle of the line's longest run. Where
it would cover a shape, a name, a badge, another block, another flow's line or
a trust boundary's line, it slides along its own line to the nearest clear
spot, leaving some line and every arrowhead showing at both ends. Where no spot
on the line is clear, it goes beside the line, alongside the run it hangs
beside: above a run nearer horizontal, right of one nearer vertical, wrapping
the name onto up to three lines where that helps, and on the other side only
where that side is blocked. It stands at most 16 units off the line through
that run and within 20 of the run as drawn wherever a spot that close is clear
on either side, so it still reads as the line's, and only then steps out as
far as 44, within 48 of the run. Where nothing is clear it takes the spot
that covers the fewest things, so no name is dropped. The search is
[`flow-block-search.ts`](src/lib/flow-block-search.ts). Flows are
placed in id order from the model alone, so the studio and the headless render
agree. During a drag, `flowLabelPlacementsDuringMove` keeps the block of every
flow the drag leaves alone and places a moving flow's block by the same rules.
A block cannot yet be dragged along its line and kept there, since the file
format has no field to hold it.

[`flow-routes.ts`](src/lib/flow-routes.ts): `routeFlows(diagram, model, flows)`
computes right-angled routes for the flows named, for a caller to store with
the model's `setFlowRoutes`, as the MCP server's `route_flows` edit does and a
studio command could. It searches lines kept clear of every actor, process,
store and note, with a cost for each bend, for running near or through a box,
and for crossing or sharing the routes found before it, shorter flows first. A
line runs beside each box, between two boxes too close for both, and out of
each end, and is open only along the free stretch it starts in, between the
boxes it would enter, so a search turns where lines meet and runs on past the
rest; a search that finds no way there runs again on the whole grid, boxes
included at their cost. A line that starts inside a box, such as a port where
two boxes overlap or a box on a note behind the drawing, runs on through it,
and a box that holds a whole end of a flow costs that flow nothing to cross
where every box over the stretch holds that end, which the grid tells in one
step by keeping, for each stretch, the area all the boxes over it share.
Searches count the states they take up, against one budget for the whole call:
2,000,000 and 60,000 per flow, never more than 20,000,000. A quarter may go to
picking the sides, three quarters of the rest to routing, and three quarters of
what then remains to each round that routes again; one search takes at most
four times an even split of its share among the flows left. Picking the sides
would take most of the states if it could: with no bound, 300 flows among 300
boxes took 10 to 21 million states, 9 to 19 million of them picking sides and
1.4 to 2 million routing. Its searches buy fewer crossings between flows, while
routing's keep flows out of boxes, and a flow whose sides it did not pick still
routes clear of boxes, from the side facing its other end or, where a box
stands against that side, the next clear one, as long as routing has states
left; so picking gets the smaller share. The states a call needs grow with the
number of flows and the size of the drawing. On boxes that do not overlap and
cover about an eighth of the drawing, 250 flows among 250 boxes on 6,000 by
3,600 (11 seeds), 300 among 300 on 6,000 by 3,600 and on 8,000 by 4,800 (14
seeds each), and 400 among 400 on 8,000 by 4,800 (4 seeds) routed with no flow
through a box, in 3 to 16 million states. Past the budget some searches run out
and some routes go through boxes: 400 flows among 400 boxes packed on a grid
4,800 by 3,600 left 299 crossings of a box, and 500 among 500 on 9,000 by 5,400
left 9 and 426. A flow whose search runs out keeps the cheapest route found or
takes a plain one of one or two bends, so the searches are bounded and the same
on every machine. A grid holds at most 360,000 points, its lines merged, nearby
ones first, past that, so a grid takes at most about 50 MB, or 100 MB where a
box holds a whole end; a port off the merged lines joins its nearest line with
one more bend. The rest of the work, laying out, building the grid and moving
routes apart, is outside the budget and grows with the boxes and flows, but
compares no box with every other: boxes are found through cells of a grid over
the drawing, a channel runs from a box to the nearest eight boxes facing it and
past those only to a box no nearer one hides, and each line is opened by a
sweep that keeps the boxes it crosses in order. On one machine, with the test
runner's 140 MB in the peak memory, 169 boxes placed off any grid with 80 flows
took 0.7 s and 180 MB; 300 flows among 300 boxes that do not overlap 2.9 to 3.8
s and about 205 MB; 400 among 400 on 8,000 by 4,800 4.1 s; 400 among 400 packed
on a grid, which reach the ceiling, 5.0 s; 1,000 scattered boxes with 1,000
flows 5.3 s and 290 MB; 6,000 boxes piled into 500 by 300 with 300 flows 7.8 s
and 325 MB; two overlapping columns of 3,000 boxes, 1 to 21 apart, with 100
flows 3.2 s and 275 MB; 300 piled boxes with 5,000 flows 7.9 s and 335 MB; a
column of 10,000 boxes with 2,000 flows 6.3 s; and 20,000 flows between two
boxes 2.1 s and 390 MB. Nothing bounds the time of a larger drawing. The
estimate counts the bends a route still needs, so a search looks along its
likely course first. A first search
per flow picks the sides; the second, from the places the spread gives the
ends, keeps within `flowEndSpacing` times ten of the first route, and searches
the rest only where that finds no way. Each end on an element is pinned to a
side, ends that share a side are given the places the spread draws them at, in
the order their routes leave, and the first bend stands straight out from the
end, so the spread keeps it there. Routes sharing a corridor are then moved
apart as far as the boxes beside it allow, and a route the move would take into
a box it kept clear of stays where it was. Every bend stays within the model's
geometry limits, so a route around a box that reaches past them runs along the
limit, and the file that stores it reads back. The router lays the result out
again, without placing labels, and routes again, up to four more times, from
any end the spread drew elsewhere, which only an end sharing a side with a flow
it did not route can be. It depends on the diagram alone, not on the bends the
flows held, so a second run gives the same routes.

[`element-placement.ts`](src/lib/element-placement.ts):
`placeElements(diagram, model, options)` computes new boxes for the actors,
processes, stores, notes and box boundaries of one diagram, for a caller to
store with the model's `setElementBoxes` and then route with `routeFlows`, as
the MCP server's `lay_out_diagram` edit does and a studio command could. It
is a layered layout run once per box boundary, from the innermost out, and
once for what lies outside them all, where each box boundary is one block.
Flows give the edges between the blocks at each level: a cycle is broken by a
depth-first walk in diagram order, each block takes the layer after the
latest block a flow reaches it from, a block with flows only out of it moves
up to just before the first it reaches, and a block with no flow fills the
shortest layer, up to the square root of the blocks or the longest layer. A
flow that spans layers passes through a point in each layer between, so the
order of each layer, chosen by sweeping the layers down and up and sorting
each by the mean place of its neighbours, keeps the best of up to 24 sweeps by
count of crossings, stopping after three without a better count. Each block
is then pulled toward the mean of its neighbours across the layers, keeping
the order and the gaps, by pooling adjacent blocks that would cross, and a
block with no flow at either end of a layer closes up to its neighbour. The
gap between two layers is 100 units, or the widest label of the flows across
it with 50 either side, up to 300, and blocks in a layer stand 50 apart. Inside
a boundary, a block with a flow from outside joins a point before the first
layer and one with a flow to outside a point after the last, so flows enter
at the start and leave at the end. A box boundary is then sized to fit its
blocks with 50 units around them and its wrapped name above them, and every
position is rounded to the studio's grid of 25. An element `contain` names for
a box boundary is nested in it before any of this.

Only `contain` changes what a boundary holds. An element inside a box boundary
is laid out with the other blocks of that boundary, and the block of what one
boundary or the drawing holds is put where its elements were, or at the nearest
place 50 units clear of what stays in place, a box that reaches into the
boundary across its edge included, tried at the edges of those boxes, 40 places
along each axis, and then past them all along the direction. An element that is
pinned, left out of `elements`, or held by a box boundary that overlaps another
box boundary without holding it stays where it is. A flow end that is free, or
drawn away from an element the diagram does not place, keeps its point, so every
box boundary keeps exactly the ends of that kind it held: the moved blocks keep
50 units clear of those points, and a box boundary holding one does not move. A
box boundary that holds such an element or such an end, or that a curve boundary
crosses, keeps its top left corner and grows to the right and down to fit, where
it may move, and keeps its size where it may not. A curve boundary has no inside
and does not move: the blocks on each side of it, by where their centres lie,
are laid out apart, and each block must stay on its side, 50 units clear of the
curve and of the lines that continue it from its ends. Where no clear place is
found, a boundary that may not grow is too small, growing one would cover
something outside it, a box reaching into it across its edge or a free or away
end included, or reach a curve boundary it did not, or a boundary would need a
size or place within 1,000 units of the model's geometry limits or past them,
that boundary and everything it holds keep their places, so moved boxes never
overlap and every box can be stored. Boundaries are laid out from the innermost
depth out, and at each depth those moved as blocks come before those that grow
in place, so one that grows knows which neighbours could not be laid out and
stay where they were. Once a boundary's blocks, or the drawing's, are placed,
each element there that moved or grew is checked against the others and what
stays, and a boundary that grew over a box that stayed keeps its place and size.
Last, what each box boundary holds, its elements and its free and away ends, is
compared with what it held and what `contain` puts in it, and the boundary and
the elements that changed it go back with all that moved with them, until
nothing changes, or after four rounds everything does, so no case moves an
element `contain` does not name into a boundary or out of one. The work is
counted in steps against one budget, 1,000,000 and 10,000 for each element drawn
as a box, at most 10,000,000: no sweep or pull starts past three quarters of it
and no search for a place past all of it, so the result is the same on every
machine. The points of flows that span layers count too, 64 steps each, and a
flow gets them only while they fit in what is left of the three quarters,
shorter flows first; a flow without them takes no part in ordering or levelling,
so those points stay within the budget however far flows reach. The passes
outside the rounds count against the budget as well; they grow with the
elements, the flows, the pairs of an element and a box boundary, the pairs of a
box boundary and an element that stays beside it or beside a boundary holding
it, and the pairs of an element that moved or grew and an element near it. On
one machine, one case per process, placing 300 boxes with 300 flows took 0.06 s
and 185,000 steps, 1,000 boxes with 1,500 flows 0.8 to 1.2 s and 7.9 million,
and 3,000 with 5,000 flows 1.6 to 1.8 s, 8.1 million steps and 370 to 390 MB at
peak, test runner included, past which the sweeps stop early. A chain of 1,000,
2,000 or 3,000 processes with as many flows each spanning about half the layers,
which before the cap on those points took 14 to 69 million steps and up to 4.6
GB, took 0.8 to 1.5 s, 7.7 million steps and 340 to 370 MB. Positions depend on
the diagram, not on where the moved elements stood, except for the side of a
curve each is on and where a block is put, which is where they stood, so a
second run moves nothing.

## Drawing

[`glyphs.tsx`](src/lib/glyphs.tsx): `ElementGlyph` draws an element in its own
coordinates, and `boxElementStrokeInsets` says how far an outline's stroke
reaches past its box. Glyphs are the ones Threat Dragon draws, since the
corpus round-trips through that tool, except a process: Threat Dragon draws
the circle inscribed in its box, and this package draws the ellipse filling
it. [`scene.tsx`](src/lib/scene.tsx): `DiagramGlyphs` draws a whole layout in
painting order with no root element, so the `<svg>`, its viewBox and its
`<style>` belong to whoever composes the document.

[`badges.tsx`](src/lib/badges.tsx) counts open threats on the model's own
definition of open and marks any flagged threat, so a badge, the register and
the CLI count one set. A badge letters the `BadgeMarks` its caller passes as
`marks`, one per severity and one for the flag, since a mark abbreviates a
word in the reader's language. `DiagramGlyphs`, `ElementGlyph` and the React
Flow bodies each require them, and `@saerskriven/render` supplies them from
its catalogues.

[`handles.ts`](src/lib/handles.ts): every box element exposes four handles at
its side midpoints. An attached flow end takes its pinned side, or else
`nearestHandleSide` to its next point. An unpinned end can change sides as a
waypoint moves, and several flows can meet at one midpoint.

[`paths.ts`](src/lib/paths.ts): `polylinePath` and `smoothPath` write SVG
paths, and `curveMidpoints` finds where a smooth path passes halfway along
the length of each segment between a pair of its points, and how long that
segment is. In [`geometry.ts`](src/lib/geometry.ts), `boxOfPoints` bounds a
list of points and `boxesOverlap` tests whether two boxes overlap.

## The visual system

[`stylesheet.ts`](src/lib/stylesheet.ts): primitives carry class names from
`canvasClassNames` and never inline styles, and one stylesheet styles them.
The headless render embeds `renderCanvasStylesheet` for a theme, and the
studio injects `themedCanvasStylesheet`, the same sheet with every colour
read from a custom property. `wrappedTextStyles` pairs each run of text with
its class, font size and `text-anchor`, and `severityToneClass` names each
severity's tone.
Nothing in the sheet is faded, so every ink is drawn at the ratio
`tokens.spec.ts` measures for it. An out-of-scope element is marked by round
dots on its outline, where an outline in scope is solid and a trust boundary's
is dashed. A note has no outline, so while it is out of scope its glyph draws
a dotted frame `noteFrameOffset` outside its box, clear of the selection frame
and focus ring the studio draws inside the box. `drawnBounds` holds the frame,
and a flow's block is held clear of it.

An [accent](../../docs/studio.md#accents) is paint alone: the layout carries
an element's key to its glyph, which marks its group with the classes of
`accentClassNames`, and no box, bound or flow name placement reads it. A note
draws its accent as a bar `noteAccentBar` wide down the inside of its left
edge, narrower than the padding its text starts inside, and a strong one also
fills its box with the tint and sets its text in a name's ink. Its
out-of-scope frame keeps the outline ink and weight. The slot colours and
tints are palette roles like any other. The studio's sheet
always carries the accent rules, and `renderCanvasStylesheet` writes them only
for a drawing its `holds` say holds an accent, so a drawing without one keeps
the sheet it had. It mixes each tint from the theme's element colour, so a themed
drawing keeps a name readable on one.

[`render-theme.ts`](src/lib/render-theme.ts): `renderThemeSchema` and
`defaultRenderTheme` are the theme headless output is drawn with, and
`badgeTextColour` resolves a badge's lettering under it.
[Render themes](../../docs/render-themes.md) describes overriding it.

[`tokens.ts`](src/lib/tokens.ts) decides every colour, size and step of
spacing, for the diagram and the studio's chrome: `lightPalette`,
`darkPalette`, `canvasType`, `gridSpacing` and `panelCover` among them.
`tokens.spec.ts` holds every text and mark pair of both palettes to its WCAG
floor through `contrastRatio`. `rgbColour` writes a token the way a browser
serializes a computed style, for a browser spec to compare against.
`tokenStylesheet`, on the `@saerskriven/canvas/tokens` subpath, is the table
as the `--saer-*` custom properties the studio's CSS modules read.

## Measuring nothing, and the same bytes every time

Nothing reads a glyph's extent back out of a layout engine, and a spec walks
the package to check it. [`typography.ts`](src/lib/typography.ts) wraps text
by one ratio of glyph width to font size (`wrapText`, `textExtent`,
`lineHeight`, `lineHeightRatio`), so headless and interactive output wrap
alike. `xmlSafeText` replaces characters XML 1.0 forbids, and a document
composed around these glyphs applies it to its own text. Every number
reaching an SVG attribute goes through `svgNumber`
([`numbers.ts`](src/lib/numbers.ts)), so one model gives one set of bytes on
every run and platform. The writing itself is the model package's
`fixedNumber`, which its geometry operations round with. `svgNumber` raises a
`RangeError` for a number that is not finite, so no attribute reads `Infinity`
or `NaN`. A boundary curve's
box, worked out from its points and the stroke width, is written at the most
decimals any of them has, so Position and size in the studio shows it without
the noise of that arithmetic.

The bytes are pinned once, by the SVG goldens of
[`packages/render`](../render/README.md#the-goldens), which draws these glyphs.
The diagrams this suite lays out whole, for its element count and label
placement checks, are `committedDiagrams` on `@saerskriven/model/fixtures`:
`test-data/every-glyph.model.json`, the two diagrams of
`test-data/two-diagrams.model.json`, and `test-data/accents.model.json`. They live under `test-data` because
`packages/render` draws them too and cannot import this package's spec
fixtures, which no entry point exports.

## React Flow

[`react-flow.tsx`](src/lib/react-flow.tsx): `CanvasNodeBody`,
`CanvasEdgeBody` and `CanvasFreeEndBody` are the node, edge and free-end
components. `toReactFlowNodes`, `toReactFlowEdges` and `freeEndNodes` carry a
layout over with every node position and extent explicit. A flow end at a
free position rides on an anchor node named by `flowEndNodeId`, of type
`freeEndNodeKind`. Each anchor declares its fixed handle geometry through
React Flow's public `handles` field and draws the same invisible handle.
Resolving a free end does not wait for browser handle measurement.
`layoutAtReactFlowNodes` lays the
diagram out at the node positions React Flow holds during a gesture.
A selected node's resize controls lie on a frame outside it: each corner's
target is a square just outside its corner and each side's a strip along the
side, `resizeFrame` thick (12 pixels, 24 under `(pointer: coarse)`, published
as `--saer-resize-frame`) and kept that size on screen when zoomed out. A strip
reaches `resizeFrame.overLine` (`--saer-resize-over-line`) past the drawn line,
and the left and right strips stop that far short of each end, so no two
targets share a point. A boundary curve's frame sits `resizeHandle.curveGap`
outside its points, and a side strip there stops short of the curve's name,
though never shorter than the frame is deep.
`CanvasNodeBody` draws a selected node's badge at `selectedBadgeAnchor`,
stepped out past its top-right corner and clear of that corner's target by
the frame's reach, which `resizeFrameReach` gives for a zoom and a pointer.
The mounting canvas says whether the pointer is coarse through the
`CoarsePointer` context, from the query the token sheet reads. That is drawing
only: the layout, flow name placement and every export keep the badge on the
corner. A canvas measuring a selection as drawn passes `selectedBadgeAnchor`
with that reach to `drawnBounds`.
[`resizing.ts`](src/lib/resizing.ts): `resizeKeys`, `keyboardResizeStep` and
`shiftedKeyboardResizeStep` are the keyboard resize the node body's controls
use, one control per `resizeControlPositions` entry, less those a boundary
curve's points give nothing to stretch. `scaledCurvePoints` fits a curve's
points to a resized box, for the node body's live drawing and for the edit the
mounting canvas commits. `isResizeKey` tells whether a key is one of
`resizeKeys`. `GestureInput` names what a gesture is made with, a pointer or
the keyboard, and the resize controls hand it to `onResizeEnd` beside the
settled box. They call `onResizeRefused` for an arrow key on a control's axis
that `minimumNodeExtent` blocks, so the mounting canvas can say so.

A canvas mounting these passes `connectionMode={ConnectionMode.Loose}`, gives
each node its accessible name, hands `CanvasNodeBody` the `resizeLabels` its
resize controls are named by and both bodies the badge `marks`, and loads
`@xyflow/react/dist/style.css` beside the canvas stylesheet. The package words
nothing a reader sees or hears, so the mounting app supplies that text in its
own language. The sheet styles React Flow's container, viewport, handles and
controls, none of which a primitive draws. `canvasInteractionClassNames` names
the node body's badge layer and a boundary's pointer target, which the canvas
stylesheet leaves for the mounting canvas to stack and hand the pointer to.

Unit tests: `pnpm nx test @saerskriven/canvas`.
