# @saerskriven/render

Projections of a model. `renderSvg` draws one diagram as a standalone SVG
document, `renderRegister` writes the threat register as GFM Markdown, shaped
to replace a register a downstream site generator builds by hand, and
`renderTypst` writes the whole model, every diagram and that same register, as
the source of one Typst document.

Every projection is a pure function of the model, the locale it is framed in
and its render options.
[Render themes and embedded registers](../../docs/render-themes.md) describes
the shared theme, partial overrides, the stylesheet interface and heading
controls. The theme's schema and defaults, `renderThemeSchema` and
`defaultRenderTheme`, come from `@saerskriven/canvas`, which a caller imports
directly.

Behaviour is documented in TSDoc beside the code. This README says what each
entry point is for and what a caller has to supply.

## The main entry

[`svg-document.tsx`](src/lib/svg-document.tsx): `renderSvg(diagram, model,
locale, theme)` lays the diagram out with `@saerskriven/canvas` and draws the
canvas primitives through `renderToStaticMarkup`. The studio mounts the same
primitives in React Flow, so what the CLI writes and what a browser draws come
out of one set of glyphs and one path maths. The projection is per diagram:
which diagram to draw is the caller's decision.

`unplaced` is what the drawing left out: a flow whose endpoint names an
element the canvas draws as no box. A caller that drops that list drops the
only notice of it, and `renderUnplacedWarning(unplaced, locale)`
([`unplaced-warning.ts`](src/lib/unplaced-warning.ts)) words it.

[`register-tree.ts`](src/lib/register-tree.ts) builds the register as one
mdast tree, and states what the register promises: stable threat anchors,
records on their threats, the assumptions on the model and on elements in one
section, those on elements grouped under each element by name, prose kept as
Markdown under `deepestProse`, and no label left blank. A record listed in
several places is written in full in the first, the section of assumptions
coming before the threats. Elsewhere it is one line: its status, its title or
the opening words of its prose, and a link to the first place. Flags, tags and
assumptions a threat does not have are left out, while a missing description
or mitigation reads None recorded. An element placed
on more than one diagram is followed by those diagrams' titles in a threat's
Elements field, and a model with no shared element writes the register it
always did.
[`markdown-register.ts`](src/lib/markdown-register.ts):
`renderRegister(model, locale, options)` serializes that tree. With
`includeDiagrams: true`, it adds Mermaid diagrams and structural notes before
the register. [Markdown diagram exports](../../docs/render-themes.md#mermaid-diagrams-in-markdown)
describes the approximation rules.

[`typst-document.ts`](src/lib/typst-document.ts): `renderTypst(model, locale,
theme)` walks it into Typst, so what a PDF says and what a Markdown file says
cannot drift. The PDF links each number in the overview to its section, repeats
the overview's header on every page it reaches, and keeps a section's label, a
record's status and a threat's facts on the page of what follows them.

Typst markup is a language, and threat prose is untrusted: `#` calls a
function, so a title reaching the source as markup could read a file. No value
out of the model is written as markup, which
`test-data/adversarial/typst-injection.yaml` holds the package to.

[`theme.ts`](src/lib/theme.ts): `readThemeOverrides` reads a partial theme
over the defaults, and `withBundledFonts` swaps a family the PDF and PNG
outputs do not carry for the default.
[`register-stylesheet.ts`](src/lib/register-stylesheet.ts):
`registerStylesheet` is the scoped CSS a styled register carries, for a host
that writes it to its own file.
[`register-options.ts`](src/lib/register-options.ts): `registerOptionsSchema`
holds the heading controls.

## Languages

Every entry point takes a required `Locale` from `@saerskriven/i18n`: `en-CA`,
`fr-CA` or `sv`. A caller resolves a language tag to one through `negotiate`
there. Nothing here picks a locale for a caller. The goldens are en-CA.

The locale words the framing: headings, column and field names, the labels of
the model's stored values, the lines standing for absent content, the badge
marks a drawing letters, and the warnings of an unplaced flow and of
characters no face draws. What an author wrote
passes through as written: names, titles, descriptions, record prose, and a
custom category with its methodology name. Ids, anchors (`threat-7`,
`model-assumptions`), the styled register's class names and the threat numbers
stay the same in every locale, and so do the model's YAML and JSON, which this
package never writes.

The catalogues live under [`src/messages`](src/messages), built on
`@saerskriven/i18n` with the studio's compile rule, in three sections: `terms`
for the stored values, the record-group headings and the badge marks,
`register` for the rest of the register's framing, and `warning` for those
two warnings. A message lands in `en-CA.ts`, `fr-CA.ts` and `sv.ts`
in the same change, and the typecheck fails until all three have it with its
declared parameters. An adjective agrees
with the noun it qualifies: a severity with the severity field (sv
`allvarlighetsgrad`, fr `gravité`), a threat status with the threat (sv `hot`, fr
`menace`), and a record status with its record. The marks of one locale are
one character each and differ from each other.

The French and Swedish terms, their sources and the words they replaced are
in the [terminology glossary](src/messages/GLOSSARY.md). A new term or a
rewording checks it first and lands in it.

`renderTerms(locale)` ([`terms.ts`](src/lib/terms.ts)) gives an app the same
words and marks for its screen: a function per stored value and the
`BadgeMarks` `@saerskriven/canvas` letters. `termMessages` and
`termCatalogues` are that section's contract and catalogues, for an app that
joins them to its own sections rather than keeping a second copy.

A French or Swedish Typst source sets its text language (`lang: "fr"` with
`region: "CA"`, or `lang: "sv"`), which Typst hyphenates by and writes into
the PDF. An en-CA source leaves Typst's English default and sets nothing.

A threat, a mitigation or an assumption holding links gets one line of them
under it: each label, escaped as the author's text, linked to its address,
with the host the address names in parentheses after it, so a label cannot
hide where the link goes. The PDF makes each one a Typst `link` to the
address. The register lists no element on its own, so an element's links are
not printed. Nothing here fetches a link.

A threat's tags are a field of their own in its section, joined with `, ` and
escaped as the author's text. A `tag` option, which `saer render --tag` and the
`register` report of `saer_report` pass, keeps the threats that carry the tag or
are attached to an element that carries it, writes one line under the title
naming the tag, and keeps the assumptions on the model and, of those on
elements, the ones under an element that carries the tag. The PDF's diagrams are
drawn whole.

Limits: a register joins element names, flags and links with `, ` and writes a
category's methodology in parentheses in every locale. The CLI's `--lang`
resolves to the locale it passes here, en-CA by default. The MCP render tool
takes no such option and always passes `en-CA`.

## Typst source as a PDF

`compilePdf(source, assets)`, on the `@saerskriven/render/pdf` subpath
([`pdf.ts`](src/pdf.ts)), returns the bytes of a PDF or a `PdfFailure`. Its
language is the one `renderTypst` framed the source in. It sits on a subpath
because it pulls in 28 MB of WebAssembly, which a caller drawing an SVG or
writing a register has no use for. Its JavaScript loads on the first
call, so a web build can keep it in a separate chunk.

This package reads no file. `assets.wasm` is the Typst WebAssembly module and
`assets.fonts` the faces, in compiler order. `apps/cli` reads them beside its
bundle, and `apps/studio` fetches the same build-time assets. The Node-only
`@saerskriven/render/build-assets` subpath
([`build-assets.ts`](src/build-assets.ts)) names the compiler module and the
five font files, so the CLI and the studio cannot choose different faces.

`undrawnCharacters(source, fonts)` ([`font-coverage.ts`](src/lib/font-coverage.ts)),
on the main entry, names the characters of a Typst or SVG source that none of
the faces holds, which the PDF or PNG shows as empty boxes. A caller asks for
them beside `compilePdf`, and `renderPng` answers them as `undrawn`.
`renderUndrawnWarning(undrawn, locale)` words them.

## An SVG document as a PNG

`rasterizeSvg(source, assets, longEdge)`, on the `@saerskriven/render/resvg`
subpath ([`resvg.ts`](src/resvg.ts)), returns the bytes of a PNG and its pixel
size, or a `ResvgFailure`. It sits on a subpath for the reason the `pdf` one
does: 2 MB of WebAssembly.

`assets.wasm` is the module the `resvg-wasm` project builds out of the `resvg`
crate, and `assets.fonts` the faces. Without a face the renderer draws no text
at all. The module runs through the driver
[`@saerskriven/wasm`](../wasm/README.md) holds for every flake-built module.
`build-assets` names the variable a build reads the module's path from and the
name it is carried under beside a bundle. Its spec skips where that variable is
unset, which is what running outside the flake shell looks like: inside it the
`resvg-wasm` build every carrying target depends on is what writes the module
the variable names, as
[Building the executables](../../docs/build.md#the-svg-rasterizer) describes.

## A diagram as a PNG

`renderPng(diagram, model, locale, options)`, on the `@saerskriven/render/png`
subpath ([`png.ts`](src/png.ts)), draws one diagram with `renderSvg` and
rasterizes it, for the CLI's `--format png`, the studio's PNG export, and an
MCP host, which takes an image block as PNG, JPEG, GIF or WebP and never as
SVG. `options.assets` is what `rasterizeSvg` needs, and a caller leads the
faces with `drawingFace`, which `ledBy` arranges or refuses.

## The goldens

This package's output is committed under
[`test-data/render/`](../../test-data/render), so a change to what it writes
arrives as a diff on a file. [`test-data/README.md`](../../test-data/README.md)
says what each golden holds and which other suites read it. The goldens come
from purpose-built models alone, so editing a real threat model never
regenerates one. The drawings and their rasters are `goldenDocuments` in
`src/render.fixtures.ts`, one per entry of `committedDiagrams` on
`@saerskriven/model/fixtures`, so a further diagram joins every check over them
by being added there. The Typst document and the Markdown register are written
from `test-data/two-diagrams.model.json`. Cached tests write no snapshot, so a
missing golden fails. Regenerate them in the commit that moved them, as
[`CODING.md`](../../CODING.md#build-targets) says, with the rasterizer module
built first ([Building the
executables](../../docs/build.md#the-svg-rasterizer)).

Unit tests: `pnpm nx test @saerskriven/render`.
