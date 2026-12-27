# Render themes and embedded registers

Change one severity colour with a separate YAML file:

```yaml
# theme.yaml
severity:
  high: '#b45309'
```

```sh
saer render model.yaml --format pdf --out model.pdf --theme theme.yaml
saer render model.yaml --format svg --out diagram.svg --theme theme.yaml
saer render model.yaml --format png --out diagram.png --theme theme.yaml
saer render model.yaml --format md --out register.md --styled --theme theme.yaml
```

The same theme controls diagram colours, the PNG background, and register badges.
PDF applies it to both the register and every embedded drawing.
Defaults come from the canvas light palette. Every badge keeps a readable label.
Diagram badges retain their threat count and severity letter.
Status, record status, and flag colours apply to register labels.
An [accent](studio.md#accents) is drawn in the light palette's four slot colours,
which the theme has no key for.
A strong accent's tint is the theme's `element` colour with 16% of the slot colour mixed in,
so a name stays nearly as readable on a tint as the theme makes it on an element.
Diagram badges summarize open threats by severity, and add a triangle marked `!` where a threat on that element carries a flag, in any status.
An element whose flagged threats are none of them open shows that triangle alone, with no count.
The triangle takes the `colours.text` colour and the `badges` appearance settings, not the `flag` colours.
Its `!` takes the light lettering of a filled badge, or the `background` colour where that lettering does not reach 4.5:1 on `text`, as on a theme with light text.

## Partial overrides

Omit any section or key to keep its default. No schema version is required.
An empty file or a file containing only comments uses the defaults.
Valid entries apply independently, including siblings inside the same section.
Unknown keys, invalid values, and malformed sections produce warnings naming the
file and key. Those entries keep their defaults.
An unreadable file, broken YAML, or a document that is not a mapping uses all defaults.

Warnings go to standard error. They do not change the successful render's exit code
or enter the document written to standard output with `--out -`.
Theme parsing uses the model reader's size, nesting, and YAML alias limits.
The theme accepts data only. It cannot load fonts, execute code, or contain CSS or Typst source.

| Section      | Keys                                                                                           | Values                                         |
| ------------ | ---------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `severity`   | `critical`, `high`, `medium`, `low`, `undecided`                                               | Quoted `#RGB` or `#RRGGBB` colours             |
| `status`     | `open`, `mitigated`, `transferred`, `avoided`, `accepted-risk`, `eliminated`, `not-applicable` | Quoted `#RGB` or `#RRGGBB` colours             |
| `mitigation` | `proposed`, `implemented`, `verified`                                                          | Quoted `#RGB` or `#RRGGBB` colours             |
| `assumption` | `unconfirmed`, `valid`, `invalidated`                                                          | Quoted `#RGB` or `#RRGGBB` colours             |
| `flag`       | `mitigated-without-implemented-work`, `rests-on-invalidated-assumption`                        | Quoted `#RGB` or `#RRGGBB` colours             |
| `colours`    | `background`, `text`, `muted`, `element`, `actor`, `process`                                   | Quoted `#RGB` or `#RRGGBB` colours             |
| `fonts`      | `body`, `code`                                                                                 | A single font family name, up to 80 characters |
| `badges`     | `style`                                                                                        | `filled` or `outline`                          |
| `badges`     | `text`                                                                                         | `auto` or a quoted colour                      |
| `badges`     | `borderWidth`                                                                                  | A number from 0 to 3                           |

`background` and `text` apply to drawings and register pages. `muted`, `element`,
`actor`, and `process` name diagram roles, and `muted` also draws the PDF's table
borders and rules. Website CSS exposes all these colours.
`body` selects register and diagram lettering. `code` selects register code text.
Font names contain letters, digits, spaces, periods, underscores, or hyphens.

Filled badges use their semantic colour as the background. Outlined badges use
that colour as the border and leave the background visible. `text: auto` uses
light lettering on filled badges and the semantic colour on outlined badges.
A text colour overrides that choice. `borderWidth` uses SVG units, CSS pixels,
or Typst points. In a PDF an outlined badge's border stands clear of its words, so
the register's lines are further apart than with filled badges. Diagram badges keep their geometry: circles for the counts and a triangle for the flag mark.
Default badge lettering meets a 4.5:1 contrast ratio. Custom colours are the
consumer's choice and can reduce contrast.

```yaml
# A consumer can change appearance without changing the model or generated prose.
fonts:
  body: Liberation Mono
badges:
  style: outline
  borderWidth: 1
status:
  accepted-risk: '#795900'
```

The CLI bundles Liberation Sans and Liberation Mono. PDF and PNG substitute the
corresponding default for any other requested family and report the substitution.
SVG and website output name the requested family. Their viewer must supply it.
Font overrides do not change the model's diagram geometry. Long labels still wrap
using the canvas's width estimate, so inspect drawings after changing the family.
A renderer API caller supplies any extra font bytes to its compiler or rasterizer.

The bundled faces cover Latin, Greek, Cyrillic and Hebrew. A PDF or a PNG shows
an empty box for any other character, such as a Japanese name or an emoji. The
export is still written, and `saer render`, the studio and `saer_draw` say how
many characters it lost and name the first few. For other scripts, use SVG,
Markdown or the website register, whose viewer brings its own fonts.

## Portable Markdown and website styling

Portable Markdown is the default. It keeps severity and status as text and retains
number-based navigation. A theme request with portable Markdown produces a warning
because the output cannot apply appearance settings.

GitHub's Markdown viewer strips CSS classes and appearance rules. Custom badge
colours are therefore unavailable there. GitHub Pages can host a Zola site whose
own CSS styles the generated register.
See [GitHub's Markdown rendering pipeline](https://github.com/github/markup#github-markup).

`--styled` adds semantic spans and a `saer-register` wrapper. It includes the light
stylesheet, with theme overrides applied. Every selector stays inside that wrapper.
No generated element has inline appearance rules. Defaults use zero specificity
so the host can override them without controlling stylesheet order.

Use `--styled --no-stylesheet` when the site supplies its own CSS. A theme file in
this mode produces a warning because the omitted stylesheet would carry its values.
The renderer API also exports `registerStylesheet(theme)` for a separate CSS file.
A consumer can load that file before its own overrides, or replace it completely.

Stable classes are `saer-register`, `saer-badge`, and `saer-badge-label`.
Severity badges also carry `saer-severity` and `saer-severity-<value>`.
Status badges carry `saer-status` and `saer-status-<value>`.
A mitigation's status badge carries `saer-mitigation` and `saer-mitigation-<value>`,
an assumption's `saer-assumption` and `saer-assumption-<value>`, and a threat's
flag badges `saer-flag` and `saer-flag-<value>`.
The values are the YAML keys above, including `accepted-risk` and `undecided`.
Labels remain readable if the site removes every stylesheet.

A diagram SVG's `saer-diagram-*` classes belong to the renderer and can change
between releases.

The stylesheet supports these CSS variables within `.saer-register`.
Unspecified badge fill and lettering values fall back to the current semantic tone:

| Variables                                                                                                                           | Purpose                             |
| ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `--saer-severity-<value>`, `--saer-status-<value>`, `--saer-mitigation-<value>`, `--saer-assumption-<value>`, `--saer-flag-<value>` | Semantic colours                    |
| `--saer-background`, `--saer-text`, `--saer-muted`, `--saer-element`, `--saer-actor`, `--saer-process`                              | Colour roles                        |
| `--saer-font-body`, `--saer-font-code`                                                                                              | Font families                       |
| `--saer-tone`                                                                                                                       | The current badge's semantic colour |
| `--saer-badge-text`, `--saer-badge-colour`                                                                                          | Lettering colours                   |
| `--saer-badge-background`, `--saer-badge-border-width`                                                                              | Fill and border                     |
| `--saer-badge-radius`, `--saer-badge-padding`                                                                                       | Website badge geometry              |

For example, a site's CSS can set `.saer-register { --saer-badge-radius: 0; }`
in its stylesheet. Default selectors use `:where()` with zero specificity, so
consumer class selectors win regardless of stylesheet order.

## Embed below an existing heading

```sh
saer render model.yaml --format md --out register.md --no-title --heading-level 3
```

Include that file beneath an existing H2 section. Threat headings start at H3,
with no generated document title. Add `--styled` for website badges.

`--heading-level` takes 1 to 6 and names the first included generated heading.
With the title included, it sets the title's level and threat headings start one
level lower. With `--no-title`, it sets the threat headings directly.
Defaults remain an H1 title and H2 threats. Prose headings shift below their threat
heading by their original depth. Levels beyond H6 clamp to H6, flattening the
remaining hierarchy while keeping every heading's text.

Title omission and heading levels never change the `threat-<number>` and
`model-assumptions` anchors or the links to them. These controls apply to both
Markdown modes. Other output formats ignore Markdown embedding options and
report that limitation.

## Zola inclusion

Save the generated register outside `content/`, for example at
`generated/threat-register.md`. Create `templates/shortcodes/threat_register.html`:

```html
{{ load_data(path="generated/threat-register.md", format="plain") | markdown |
safe }}
```

Include it below the existing heading in page Markdown:

```markdown
## Threats

{{ threat_register() }}
```

This path builds with Zola 0.22.1's default link checker and retains semantic
classes, heading levels, and named anchors. Direct inclusion in an ordinary page
also works. Direct inclusion in the root section, `content/_index.md`, makes
Zola's source-anchor checker report a missing named anchor. Use the shortcode
for that root-section case. Zola does not index links produced by the template's
Markdown filter, so check the rendered links when changing the integration.

## Renderer API

Code reaches the same controls through `@saerskriven/render`, whose
[README](../packages/render/README.md) names each entry point. The CLI parses a
theme file with the bounded `parseYaml` from `@saerskriven/formats` before
`readThemeOverrides`, and applies `withBundledFonts` before PDF and PNG
rendering, and a caller doing the same gets the same diagnostics.

## Mermaid diagrams in Markdown

Markdown exports contain only the threat register by default. To include every
diagram before the register:

```sh
saer render model.yaml --format md --include-diagrams --out model.md
```

In the studio's Export menu, choose **Model as Markdown** for diagrams and
the register, or **Threats as Markdown** for the register alone. Each command
chooses the content of its download. Neither changes the model or its saved file.

Each diagram becomes a fenced Mermaid flowchart. The reader must support
Mermaid to display it as a drawing. Ordinary Markdown readers show its source.
Heading controls and styled Markdown also apply to the combined document.
The host's Mermaid renderer controls diagram appearance, independently of the
register's stylesheet and render theme.

The drawing approximates the diagram. Mermaid chooses the layout, shapes,
and routes. Canvas positions, bends, attachment sides, colours and threat
badges are not preserved. Notes and out-of-scope labels remain visible, and
the register carries the threat details. Unattached flow ends appear as
separate free endpoints.

A trust boundary becomes a group around what it holds: every element drawn
wholly inside its box, every element the file lists in it, and what a boundary
it holds does. Mermaid draws an element in one group, so groups nest or stand
apart:

- A boundary goes inside another that holds all of the same elements and more,
  or the same elements and the boundary itself.
- Two boundaries that share an element and do not nest that way are both left
  out. An element they hold stays in any boundary around both.
- A boundary drawn as a curve has no inside, so it becomes a group only where
  the file lists elements in it. A boundary that holds no element is left out.

A group holds only what is on its diagram. A free flow end, and the reference
placeholder that stands for an element of another diagram, are drawn in the
group they stand in and change none of the above. Brief notes name the
boundaries left out and the connections that use placeholders. Cosmetic
differences do not generate notes.

Omit `--include-diagrams` to keep the existing register output, including when
your documentation uses separately exported PNG or SVG diagrams. This option
does not select an individual diagram or change PDF and Typst exports.
