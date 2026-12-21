# Saerskriven

**Threat Modelling for Developers**

Saerskriven is an open-source threat modelling tool built for working with AI
agents. It provides a browser editor and MCP support through the `saer` CLI.
You and your agent work on the same model: diagrams, threats, mitigations,
and assumptions, stored as a file alongside your code.

Use it while you design and build. Ask your agent to explore threats when you
add a component, change a data flow, or revisit a trust boundary. Review the
model changes alongside the code and use the browser editor to examine the
diagram. The CLI validates models and exports diagrams and threat registers
for reviews and documentation.

The focus is development, not compliance management. The model records your
security reasoning and changes with the system.

See [Using the studio](docs/studio.md) and [MCP support](docs/mcp.md)
to get started.

The name `Saerskriven` is a simplified spelling of Swedish _särskriven_,
"written separately." It nods to _särskrivningar_, compound words split into
their parts. Threat modelling does similar work: it breaks apart a complex
problem or design so each risk can be examined.

## Design

Saerskriven keeps the paradigm of [OWASP Threat Dragon](https://github.com/OWASP/threat-dragon),
element-attached threats edited in place on a data-flow diagram, and rebuilds
it on a typed core:

- **A typed internal model** as the single authority, richer than any one file
  format, with codecs at the edge.
- **File formats as codecs**: [Saerskriven YAML](docs/saerskriven-yaml.md),
  our own format, is the native and complete one, holding everything the
  model holds. Other formats are best effort: Threat Dragon v2 JSON is read and
  written, with every loss reported but a rounded coordinate and a
  mitigation's id, and OTM and TM-BOM are read only. A model file in git is
  the source of truth, and a codec names every place a file and the model do
  not correspond, rather than passing over it in silence.
  [What each format keeps](docs/formats.md) compares them part by part.
- **A drawing UI** (React) where the diagram is the editor, not a picture
  beside a form.
- **A CLI** for headless work: validate a model, render it to SVG, PNG,
  Markdown, or PDF, in CI or a docs build.

## Relationship to OWASP Threat Dragon

Saerskriven is inspired by Threat Dragon and derives material from it, starting
with its model schema. We consider this project a derived work of Threat
Dragon and license it under the same Apache License 2.0. See
[`NOTICE`](NOTICE) for the upstream attribution.

## Structure

| Project                             | What it holds                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/model`                    | The internal data structures and operations on them                                                                                                                                                                                                                                                                                                                                  |
| `packages/wire-saerskriven-yaml`    | The Saerskriven YAML format, version 1, as a schema and nothing else. A read migrates it to version 3, through version 2                                                                                                                                                                                                                                                             |
| `packages/wire-saerskriven-yaml-v2` | The Saerskriven YAML format, version 2, as a schema and nothing else. A read migrates it to version 3, and a write emits it while version 2 holds the model                                                                                                                                                                                                                          |
| `packages/wire-saerskriven-yaml-v3` | The Saerskriven YAML format, version 3, as a schema and nothing else. A write emits it for a model version 2 cannot hold                                                                                                                                                                                                                                                             |
| `packages/wire-threat-dragon`       | The Threat Dragon v2 format as a schema and nothing else                                                                                                                                                                                                                                                                                                                             |
| `packages/formats`                  | File-format codecs, and the mappings between a file and the model                                                                                                                                                                                                                                                                                                                    |
| `packages/i18n`                     | Typed messages over `Intl`: locales, plural categories, catalogue checks, locale negotiation                                                                                                                                                                                                                                                                                         |
| `packages/wasm`                     | The WebAssembly boundary every flake-built Rust module shares: the driver, the compile cache, the module locator, and their fixtures                                                                                                                                                                                                                                                 |
| `packages/canvas`                   | React canvas components, shared by the UI and headless rendering                                                                                                                                                                                                                                                                                                                     |
| `packages/render`                   | Projections of a model: SVG, markdown, Typst source, the `pdf` subpath that compiles that source, the `resvg` subpath that rasterizes a drawing, and the `png` subpath that draws one diagram through it                                                                                                                                                                             |
| `packages/mcp`                      | The MCP server object: tools over the model and the codecs, with no transport of its own                                                                                                                                                                                                                                                                                             |
| `apps/studio`                       | The drawing UI: its [canvas](apps/studio/src/canvas/README.md), its [threat panel](apps/studio/src/panel/README.md), its [model store](apps/studio/src/store/README.md), its [file bridge](apps/studio/src/files/README.md), its [commands](apps/studio/src/commands/README.md), its [controls](apps/studio/src/ui/README.md) and its [messages](apps/studio/src/messages/README.md) |
| `apps/cli`                          | The command-line interface                                                                                                                                                                                                                                                                                                                                                           |
| `apps/studio-e2e`                   | The studio's [browser suite](apps/studio-e2e/README.md)                                                                                                                                                                                                                                                                                                                              |

A wire package declares one file format and depends on zod alone, so no
change to the internal model can change what a released format version
means. `packages/formats` is the only project that knows both a format and
the model. `packages/wire-otm` and `packages/wire-tmbom` hold the schemas of
the two formats Saerskriven
[reads and does not write](docs/studio.md#otm-and-tm-bom).

[`threat-modelling/`](threat-modelling/README.md) holds Saerskriven's own threat
model, in the native format, kept valid by the same suites that read it as a
fixture.

## Documentation

| Page                                                          | For                                                                                    |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| [The Saerskriven YAML format](docs/saerskriven-yaml.md)       | The native file format and its compatibility contract                                  |
| [What each format keeps](docs/formats.md)                     | Saerskriven YAML, Threat Dragon, OTM and TM-BOM compared, part by part                 |
| [Using the studio](docs/studio.md)                            | Drawing, editing threats and records, files including OTM and TM-BOM, and the keyboard |
| [Render themes and embedded registers](docs/render-themes.md) | Appearance overrides, website badges, heading controls                                 |
| [The MCP server](docs/mcp.md)                                 | `saer mcp`: tools, resources, prompts, host registration                               |
| [Nix](docs/nix.md)                                            | Consuming the released CLI from a flake                                                |
| [Building the executables](docs/build.md)                     | Packaging, the WebAssembly modules, reproducible builds                                |
| [Cutting a release](docs/release.md)                          | The release procedure and the website deployment                                       |

## Install

The CLI ships as one executable per platform, attached to every
[release](https://github.com/AlexaDeWit/Saerskriven/releases). It carries its own
runtime: no node, no npm and no browser has to be installed. On Linux it needs
three system libraries, which [the next section](#macos-and-linux) names.

| Executable                                  | Platform              |
| ------------------------------------------- | --------------------- |
| `saer-<version>-x86_64-unknown-linux-gnu`   | Linux, Intel or AMD   |
| `saer-<version>-aarch64-unknown-linux-gnu`  | Linux, 64-bit ARM     |
| `saer-<version>-aarch64-apple-darwin`       | macOS, Apple silicon  |
| `saer-<version>-x86_64-pc-windows-msvc.exe` | Windows, Intel or AMD |

No executable is built for an Intel Mac. v0.8.3 is the last release with one,
and the `install.sh` on
[its page](https://github.com/AlexaDeWit/Saerskriven/releases/tag/v0.8.3)
installs it.

### macOS and Linux

Download `install.sh` from the [latest release](https://github.com/AlexaDeWit/Saerskriven/releases/latest).
The installer selects your platform and checks the executable against its
embedded SHA-256 before installing it as `~/.local/bin/saer`.
The compatibility command `saerskriven` is a symbolic link to `saer`.
It needs Bash, curl, and either `sha256sum` (Linux) or `shasum` (macOS).

A Linux executable needs glibc 2.28 or newer (Debian 10, Ubuntu 20.04, RHEL 8
and later), libstdc++ and libatomic. A slim container image may lack
libatomic: its package is `libatomic1` on Debian and Ubuntu and `libatomic` on
Fedora and RHEL. On Linux the installer starts the new executable once before
it installs it. When that fails it names these libraries and changes nothing,
so a previous installation stays as it was. Alpine Linux's musl is not
supported. Where the libraries cannot be installed, the
[Nix package](docs/nix.md) brings its own.

Download the script to a file, inspect it, then run it as your own user:

```sh
curl -q --fail --show-error --location --proto '=https' --proto-redir '=https' \
  --output install.sh \
  https://github.com/AlexaDeWit/Saerskriven/releases/latest/download/install.sh
less install.sh
bash install.sh
```

The script embeds its release tag and all binary hashes at build time.
It downloads only the selected binary. A newer release appearing during installation
cannot mix the selected executable and checksums. To choose an older release,
download its `install.sh` from that release's page. Releases published before
this installer was added require a manual download.

If `~/.local/bin` is absent from your PATH, add this line to `~/.bashrc` (Bash)
or `~/.zshrc` (zsh), then open a new terminal:

```sh
export PATH="$HOME/.local/bin:$PATH"
```

Run `saer --version` to check the installed version.
Use `bash install.sh --bin-dir "$HOME/bin"` to select another absolute directory.
The installer never uses sudo or edits your shell configuration. Running a new
release's installer replaces the existing regular file after verification.
A failed download or verification leaves the existing executable unchanged.
It refuses symbolic links and directories at the `saer` executable path.
It also refuses an unrelated `saer` in the destination or on PATH. Updates
recognize an existing installation by its `saerskriven -> saer` link.
An older installation containing only a regular `saerskriven` executable migrates
to the new layout. To uninstall, remove both `~/.local/bin/saer` and
`~/.local/bin/saerskriven`.

SHA-256 checks detect changed bytes. They do not prove build origin when an
attacker can replace both the executable and the installer. For build origin
verification, install [the GitHub CLI](https://cli.github.com/) and use:

```sh
bash install.sh --verify-attestation
```

This also requires a valid attestation for this repository, `ci.yml`, and the
embedded release tag before installation. A missing or mismatched attestation
fails the install. This option needs GitHub access through `gh`.
The installer itself is also checksummed and attested. To verify it before
execution, download it from a specific release and set `release_tag` to that tag:

```sh
release_tag=v0.1.0  # replace with the release you downloaded
gh attestation verify install.sh --repo AlexaDeWit/Saerskriven \
  --signer-workflow AlexaDeWit/Saerskriven/.github/workflows/ci.yml \
  --source-ref "refs/tags/$release_tag"
```

Add `--source-digest` with the signed tag's commit to require that commit too.

On macOS the executable carries an ad hoc signature and is not notarised. If
Gatekeeper blocks a verified download,
`xattr -d com.apple.quarantine ~/.local/bin/saer` removes its quarantine
attribute. The installer does not change Gatekeeper settings, and on macOS it
does not execute the download.

### Other installation methods

Nix users can consume the pinned CLI through a locked flake input.
See [Nix installation and updates](docs/nix.md).

For a manual installation, download your executable and `SHA256SUMS` from the
same release. Compare `sha256sum <filename>` (Linux) or `shasum -a 256 <filename>`
(macOS) with the exact filename's entry before setting its executable bit and
moving it to your user bin directory. The attestation command above also works
with the executable's filename in place of `install.sh`.

Windows is outside the installer's scope. Download the `.exe` and `SHA256SUMS`
from the same release. In PowerShell, run `Get-FileHash .\<filename>.exe -Algorithm SHA256`
and compare the hash with that filename's entry. Rename the verified file to
`saer.exe` and put it in a user directory on PATH.

## Usage

Use `saer` for new scripts. The `saerskriven` compatibility command accepts the
same arguments and runs the same executable.

```sh
saer validate threat-model.yaml
saer render threat-model.yaml --format md --out register.md
saer render threat-model.yaml --format svg --out diagram.svg
saer render threat-model.yaml --format png --out diagram.png
saer render threat-model.yaml --format pdf --out threat-model.pdf
saer render threat-model.yaml --format svg --out -
saer convert threat-model.yaml --to saerskriven-yaml --out threat-model.yaml
saer convert threat-model.yaml --to threat-dragon --out threat-model.json
saer share threat-model.yaml
saer share threat-model.yaml --diagram payments
saer compare device.yaml service.yaml
```

`validate`, `render`, `convert` and `share` read Threat Dragon v2 JSON and
Saerskriven YAML, and the content decides which: the file name is never
consulted, so a model saved under any extension reads.

`validate` prints one line naming the format, for Saerskriven YAML the version
a save writes, and what the model holds. For a format that does not keep every
feature as designed, as Threat Dragon does not, a second line names those
features and the convert step, `saer convert --to saerskriven-yaml`. It warns
on standard error wherever the file and the model do not correspond exactly,
which is what a read dropped or held less exactly than the file stated it. A
Saerskriven YAML file from a later release is refused, naming its version and
the versions this release reads.

`render` writes a projection. `--format md` writes the whole threat
register. Add `--include-diagrams` to place Mermaid diagrams before it
([details](docs/render-themes.md#mermaid-diagrams-in-markdown)).
`--format svg` draws one diagram, which `--diagram <id or title>`
chooses where the model holds more than one, and which a model of one does
not have to name. `--format png` draws that same diagram as a picture,
1568 pixels on its longer edge, for a reader that takes an image and not an
SVG. `--format pdf` writes one document holding every diagram, one to a
landscape page, then that same register, so it takes no `--diagram` either.
`--tag <tag>` keeps the register's threats that carry the tag or are attached
to an element that carries it, matched exactly, in `--format md` and in the
PDF's register, whose diagrams stay whole; a line under the register's title
names the tag, and the assumptions on elements are kept only under an element
carrying it. `--format svg` and `png` refuse it.
`--no-threat-labels` hides threat badges in SVG, PNG and PDF diagrams.
The threat register is unchanged. Labels remain visible by default.
`--out -` writes to standard output, the PDF's and the PNG's bytes included.

`--lang <tag>` chooses the written document's language: en-CA, fr-CA or sv,
matched from the tag's language subtag (`fr`, `fr-FR` and `fr-CA` all give
fr-CA). The tag is a BCP 47 tag such as `fr-CA`, not the underscore form
`fr_CA` an environment variable like `LANG` carries. Without it the document
is en-CA, whatever `LANG`, `LC_*` or `LANGUAGE` say in the environment, since
the CLI never reads them. A tag naming no supported locale is refused rather
than rendered in en-CA. The CLI's own prose, help and errors included, stays
English.

The PDF is compiled by Typst and the PNG is rasterized by resvg, both of
which the executable carries as WebAssembly modules together with the fonts
they set text in, so both formats work with no network and on a machine that
has neither Typst nor a browser installed.

`convert` writes the model in the format `--to` names, `saerskriven-yaml` or
`threat-dragon`, to the path `--out` names or to standard output with
`--out -`. Saerskriven YAML alone keeps everything the model holds, and
standard error names each thing a conversion to or from another format loses
([what each format keeps](docs/formats.md)). It reads OTM and TM-BOM files as
well, converting them as the studio's [Open](docs/studio.md#otm-and-tm-bom)
does. A file already in the target format is merged onto the document it was
read from, so a Threat Dragon file keeps what the model does not describe,
and a Saerskriven YAML file comes out in the current writer's form, which moves
a version 1 file to version 2.
Saerskriven YAML is written as version 2 while version 2 holds the model and
as version 3 once it does not
([which version a save writes](docs/saerskriven-yaml.md#which-version-a-save-writes)),
and a version 3 write says so on standard error, since a release reading only
versions 1 and 2 refuses that file.
The command line edits no model, so it refuses no edit on a Threat Dragon
file's behalf: the studio and `saer_change` leave off or refuse what a Threat
Dragon file does not keep ([what each format keeps](docs/formats.md)), and
`saer convert model.json --to saerskriven-yaml --out model.yaml` is the same
convert step they name. A conversion to Threat Dragon still names on standard
error each thing it loses.
`--out` may name the input file itself when `--to` is the format it is already
in: the document is written to a temporary file beside it and renamed over it
once complete, following a symbolic link to the file it names, and a file the
read refuses is left as it was. A symbolic link to nothing is refused rather
than replaced. Converting a file to another format over itself, through any
link or spelling, is refused with exit code 2 before anything is written. A
document past the size Saerskriven reads is not written to a file. OTM and
TM-BOM are read only, so `--to` refuses them. Rewriting a file in place is
refused with exit code 1, and nothing written, where the file holds what this
version of saer cannot read and the write would drop: a key the format does
not declare, or an accent value the model has no key for, both of which
`validate` warns of. The error names each one and says to upgrade saer, and
`--drop-undeclared` rewrites the file without them and lists them on standard
error under a heading of their own. Otherwise, whatever the read and the write
did not carry exactly,
[a rounded coordinate and a mitigation's id aside](docs/formats.md), goes to
standard error as a warning, and the command still writes the document and
exits 0.

`share` prints one line on standard output: a link to the hosted studio at
`https://saerskriven.com/` that opens the model in a browser, as the studio's
[Share as link](docs/studio.md#files) writes one. The link carries the whole
model, so anyone who holds it can read every threat, mitigation and assumption
in it, and nothing can take it back once it is sent. The model travels after
the link's `#`, which a browser never sends to a server. What the read did not
carry exactly goes to standard error as a warning, as `validate` reports it,
and is not in the link. A link holds at most 1,048,576 characters, the most
Firefox opens, and a model whose link would be longer gets no link and exit
code 2, with a message giving both lengths: send the file itself instead. The
executable carries the brotli module the link is compressed with, so `share`
needs no network. No flag points a link at another host.

`share --diagram`, with a diagram's id or exact title, writes a link that holds
that one diagram, as the studio's Share diagram as link writes one: the
elements it places, the threats that name one of them or apply to the whole
model, and the mitigations and assumptions linked to those. A flow end drawn
away from an element on another diagram becomes a free end where it was drawn.
Standard error says which diagram the link holds and counts what it leaves out,
and a name that matches no diagram exits 2, listing the diagrams the model
holds.

`compare` reads two Saerskriven YAML models that describe one system from two
sides and share the ids of the records both hold on purpose, such as a device
and the service it reports to. For each element, threat, mitigation and
assumption both files hold under one id, it prints the fields that differ and
the value in each file, and exits 3 where any record differs. Elements are
compared on kind, name, description, note text, security facts, relationship
lists, links and tags, threats on title, description, category, severity, status,
elements, links and tags, mitigations on title, prose, status, threats and links, and
assumptions on prose, status, threats, elements and links. Lists of ids, and
tags, are compared as sets, on the ids both
files hold. Geometry, accents, threat numbers, a flow's ends and direction,
scope, whether a record applies to the model, and records only one file holds
are left out. Two unrelated models can both hold a hand-written id such as
`api`, so compare only files whose author shares ids deliberately. A file in
another format exits 1: convert it to Saerskriven YAML first. `compare` writes
nothing.

| Exit code | What it means                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0         | The command did what it was asked.                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 1         | Saerskriven read the file and refused it: no format claimed it, or one did and either the document or the model it maps to is not valid, or `convert`, rewriting a file in place without `--drop-undeclared`, would drop what this version cannot read, or `compare` was given a file in a format other than Saerskriven YAML.                                                                                                                                |
| 2         | The invocation cannot be carried out: the parser or the option schema refused it, a file cannot be read or written, a choice names no diagram, a stream refused the output, a pipe whose reader closed aside, or a projection could not be produced from a model Saerskriven accepted, which is the PDF typesetter or the PNG rasterizer refusing the document, a share link longer than a link may hold, or an install missing the files a projection reads. |
| 3         | `compare` read both files and found at least one record they both hold under one id that differs.                                                                                                                                                                                                                                                                                                                                                             |

Errors go to standard error, path-precise where a schema refused something,
and no failure prints a stack trace.

For appearance overrides, website badges, and heading controls, see
[Render themes and embedded registers](docs/render-themes.md).

`saer mcp` serves the same models to an agent host over the Model Context
Protocol, and `saer mcp install` registers it with one. A model file is
untrusted input to an agent: read [the MCP server](docs/mcp.md) before
connecting one.

## Development

Nix with flakes provides the toolchain (node, pnpm). With
[direnv](https://direnv.net/), `cd` into the checkout and it loads itself.

The flake decides the pnpm version and `packageManager` in
[`package.json`](package.json) records the version it decided. Run pnpm from
outside the shell and it stops with a mismatch rather than fetching a pnpm of
its own, so the two are bumped together
([`pnpm-workspace.yaml`](pnpm-workspace.yaml) says how that is enforced).

```sh
nix develop            # or let direnv do it
pnpm install
pnpm check             # everything the CI gate runs
pnpm fix               # write formatting and lint fixes
pnpm nx e2e @saerskriven/studio-e2e   # browser smoke, excluded from pnpm check
scripts/scan-sources.sh           # SAST scan, excluded from pnpm check
scripts/check-provenance.mjs       # dependency provenance, excluded from pnpm check
```

The live loop: `pnpm nx serve studio` hot-reloads the studio app, and
`pnpm nx test <project> --watch` reruns a project's tests on change.
[`.vscode/settings.json`](.vscode/settings.json) points VS Code at the
workspace TypeScript and wires format-on-save to the oxc extension
(`oxc.oxc-vscode`), which formats through the repository's pinned oxfmt,
so the editor and the format check inside `pnpm check` agree.

See [`CODING.md`](CODING.md) for the coding guidelines,
[`CONTRIBUTING.md`](CONTRIBUTING.md) for the contribution process,
[`SECURITY.md`](SECURITY.md) for reporting vulnerabilities, and
[`GOVERNANCE.md`](GOVERNANCE.md) for how decisions get made.

## Licence

[Apache-2.0](LICENSE). Copyright 2026 Alexandra de Wit. Includes material
derived from OWASP Threat Dragon, see [`NOTICE`](NOTICE).
