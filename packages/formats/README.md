# @saerskriven/formats

Reads and writes Saerskriven's file formats, and imports OTM and TM-BOM. It is
the only package that maps between the model and the wire packages: it imports
`@saerskriven/model` and the wire packages, and no other internal package.
Behavioural detail lives in the TSDoc of the module named beside each part
below.

## Codecs

A `Codec` ([`codec.ts`](src/lib/codec.ts)) is one interface over two paths.
`read` returns the model together with the wire document it was mapped from.
`write` merges the model onto that document when given it, so what the model
does not describe stays as the file had it, and projects the model into the
format's canonical form when given none. A read that fails returns a
`ReadFailure` in an Effect `Result`, and `renderReadFailure`
([`read-failure.ts`](src/lib/read-failure.ts)) words it for a person.

Two codecs are registered:

- `threatDragonCodec`, Threat Dragon v2, declared by
  [`@saerskriven/wire-threat-dragon`](../wire-threat-dragon/README.md). The read
  is [`threat-dragon-read.ts`](src/lib/threat-dragon-read.ts) and the merge and
  its numbering rules are
  [`threat-dragon-write.ts`](src/lib/threat-dragon-write.ts). Threat Dragon
  draws an element on one diagram, so an element on several is written as a
  cell on each, under the ids `cellIdsOf`
  ([`threat-dragon-placements.ts`](src/lib/threat-dragon-placements.ts))
  gives, and reads back as one element per cell.
- `saerskrivenYamlCodec`, the native format, declared by
  [`@saerskriven/wire-saerskriven-yaml-v3`](../wire-saerskriven-yaml-v3/README.md)
  for version 3,
  [`@saerskriven/wire-saerskriven-yaml-v2`](../wire-saerskriven-yaml-v2/README.md)
  for version 2 and
  [`@saerskriven/wire-saerskriven-yaml`](../wire-saerskriven-yaml/README.md) for
  version 1. A read takes all three, migrating each to the next in
  [`saerskriven-yaml-migration.ts`](src/lib/saerskriven-yaml-migration.ts) up to
  version 3, and names the version the file stated (`statedVersion`). A file
  stating a later version is refused as `LaterFormatVersion`, naming it and the
  versions this release reads. A write emits version 2 while version 2 holds the model and
  version 3 once it does not, the rule `writtenSaerskrivenYamlVersion`
  ([`saerskriven-yaml-version.ts`](src/lib/saerskriven-yaml-version.ts)) states,
  and `movesToSaerskrivenYamlVersion3` says whether an edit moves a file from
  version 2 to version 3.
  [`docs/saerskriven-yaml.md`](../../docs/saerskriven-yaml.md) describes the
  file.

`readAnyFormat` ([`detect.ts`](src/lib/detect.ts)) opens a text without being
told its format and answers with the codec that claimed it, so a later write
goes back through the same one. `keptByWriteBack` says whether that write
keeps a divergence the read reported, from the codec's `keepsNarrowed`: the
Threat Dragon merge keeps a value the read narrowed, the native codec
projects and keeps none, and no codec keeps an `undeclared` key.
`unreadByThisVersion` says whether a divergence names what this version cannot
read, which a later release may have written: an `undeclared` key, or an
accent value the model has no key for. That write keeps neither, and
`saer_change`, and `saer convert` rewriting a file in place, refuse to drop them
unless the call says to.

## Capabilities

Each codec carries `capabilities`
([`capabilities.ts`](src/lib/capabilities.ts)), its declaration of what a
write keeps of each feature of the model, one feature for each row of
[what each format keeps](../../docs/formats.md): `kept`, `approximate`,
`dropped` or `absent`, and the divergence codes the write reports for a
feature it does not keep as designed. `Codec` requires it, so a format is not
written before it declares what it keeps. `capabilitiesOf` gives a written
format's declaration and `importCapabilities` those of OTM and TM-BOM, which
report nothing since no codec writes them.

`featuresNotKept` lists the features a format drops or approximates and names
in its report: a feature it only rounds, such as a position, is kept as
designed. `featuresLostBy` says which of them a write's divergences name, and
`featuresLostByEdit` which of them an edit adds to a write through a retained
source, leaving out what the model held already, a mitigation status the
edit left as it was, and what an edit loses only by taking from a record
whose write already loses something, such as a threat held on a trust
boundary and a process left on the boundary alone, and its mitigation with
it: a loss is left out only where a write of the model before the edit with
just those records taken from reports it too, so a loss that needs any other
part of the edit, such as that record placed on a second diagram, still
counts. The studio leaves off the controls that would make what
the open file's format does not keep, and `saer_change` refuses a batch that
would, naming `saer_new` `import` as the convert step. A spec checks each
declaration against the table in `docs/formats.md`, cell by cell, and checks
Threat Dragon's against what its write reports: a model using each feature
reports each code declared for it and no other feature's, and a model that
uses none reports none.

## Divergences

A divergence is a place a file and the model do not correspond exactly, or a
written file and the source it was merged onto. Coordinates are compared at
the precision the format holds, so a coordinate a write rounds to fit the
format is not a divergence. A size a write raises is one, since the element
reads back larger than the model holds it: Threat Dragon takes no width or
height under 10, so its write raises a smaller one to 10 and reports the
element once. An [accent](../../docs/saerskriven-yaml.md#accents) is one too
wherever it is lost: a Threat Dragon write holds none and reports them once
for the model, with the count of placements holding one, and a native read
reports an element whose `accent` is none of the model's keys. A record's
links are lost on a Threat Dragon write too, which reports each element, threat
and mitigation holding any once with their count; an assumption's go with the
assumption, which the format holds none of. An element's or a threat's tags
are lost the same way and reported the same way. Reads and
writes return one list of them, and an empty list is the aligned case.
subjects, the reasons and the terminal escaping of `renderDivergences` are in
[`divergence.ts`](src/lib/divergence.ts).

An entry names its subject, its reason and a `detail`: a code from a closed
set with the data that code needs, in
[`divergence-detail.ts`](src/lib/divergence-detail.ts), whose schema says what
a parameter may hold. A reader phrases the entry in its own language, and this
package imports no translation code. `divergenceDetailText` words each code in
English, and `renderDivergences` builds the report the CLI and the MCP server
print from it, so that English is an interface.

## Read limits

`readLimits` ([`read-limits.ts`](src/lib/read-limits.ts)) is what a read may
spend on a text before refusing it, exported so a caller checking a file first
enforces the same numbers. There are four parsing bounds: 8 MiB of UTF-8, 64
levels of nesting, 50 YAML aliases, and 100,000 nodes reached through them.
`maxImportTextUnits` is an import budget beside them. YAML alias accounting is
in [`yaml-alias-cost.ts`](src/lib/yaml-alias-cost.ts).

## Import

`importModel` ([`import.ts`](src/lib/import.ts)) converts an OTM or TM-BOM
text into a native model
([what each becomes](../../docs/studio.md#otm-and-tm-bom)), returning
`ReadFailure` on refusal. No codec writes those formats.
`readOrImport` reads a text as `readAnyFormat` does, and converts it where no
codec claims it and its root names OTM or TM-BOM, which is how the studio's
Open and `saer convert` read a file. The text a conversion joins, the
identifiers it generates, and the escaped paths its report names for
undeclared fields share one budget, `readLimits.maxImportTextUnits`, charged
before each string is built, and a conversion over it returns
`ExceededReadLimit`. The mapping validates the references it uses and then
parses the result: an OTM conversion, which can place one element on several
diagrams, through `parseModel` at the `model` scope, and a TM-BOM conversion
through `parseDrawnModel` at the `diagram` scope.

`importedId` is the id an import gives each record it makes, from the source
parts it was made of, and `importedFrom` finds the records made from the
source record a divergence names by its id.

An `InvalidWireDocument` issue carries a parse issue code of
`@saerskriven/model` or an import code of
[`import-issue-detail.ts`](src/lib/import-issue-detail.ts).
`renderReadFailure` words both in English, and the CLI and the MCP server
print that text, so it is an interface.

## Brotli

`compressBrotli(bytes, wasm)` and `decompressBrotli(bytes, wasm, maximum)`, on
the `@saerskriven/formats/brotli` subpath ([`brotli.ts`](src/brotli.ts)), run
the module the `brotli-wasm` project builds, which the caller passes as bytes,
through the driver [`@saerskriven/wasm`](../wasm/README.md) holds for every
flake-built module. They sit on a subpath so the main entry carries no
WebAssembly. A refusal is a `BrotliFailure`, and `maximum` is the guard against
a stream that inflates without bound: decoding stops at the first byte past it.
[Building the executables](../../docs/build.md#the-brotli-module) describes the
module and the variable `@saerskriven/formats/build-assets` locates it through.
The `@saerskriven/formats/fixtures` subpath ([`fixtures.ts`](src/fixtures.ts))
gives a suite in any package the built module, `brotliWasm`, and whether to
skip without it, `brotliUnbuilt`.

## Share links

`writeShareLink(model, base, wasm)` and `readShareLink(fragment, wasm)`, on the
`@saerskriven/formats/share-link` subpath ([`share-link.ts`](src/share-link.ts)),
write a model as a share link and read one back through `saerskrivenYamlCodec`.
`isShareLinkFragment` tells a share link's fragment from any other, and
`shareLinkLimit` is the most characters a link holds. A refusal is a
`ShareLinkFailure`, of which a write ends in the three `ShareLinkWriteFailure`
names, or on a read the codec's own `ReadFailure`.
`renderShareLinkWriteFailure` words a refused write in English,
and the CLI and the MCP server print that text, so it is an interface.
subpath keeps the brotli module out of the main entry.
[The Saerskriven YAML format](../../docs/saerskriven-yaml.md#share-links) sets
out the link format and its compatibility contract.

`hostedStudioUrl`, on the `@saerskriven/formats/hosted-studio` subpath
([`hosted-studio.ts`](src/hosted-studio.ts)), is the hosted studio's address,
always `https`. The CLI and the MCP server write their links on it, and a
studio build takes it as its site URL when `PAGES_SITE_URL` is unset.
module imports nothing, so the studio's Vite configuration can load it in plain
Node.

## Fixtures

Each format this package reads keeps one feature-complete fixture, hand
written to use every field, enum value and union variant its wire schema
declares, with the model or register the read makes of it written out by hand
beside it:

- Threat Dragon:
  [`test-data/threat-dragon/feature-complete.json`](../../test-data/threat-dragon/feature-complete.json),
  with `featureCompleteModel` in
  [`threat-dragon.fixtures.ts`](src/lib/threat-dragon.fixtures.ts).
- Saerskriven YAML version 2:
  [`test-data/saerskriven/feature-complete.yaml`](../../test-data/saerskriven/feature-complete.yaml),
  which states its own model.
- Saerskriven YAML version 3:
  [`test-data/saerskriven/feature-complete-v3.yaml`](../../test-data/saerskriven/feature-complete-v3.yaml),
  the same model in version 3. It is frozen: a later change to the writer
  never rewrites it.
  [`test-data/saerskriven/shared-elements-v3.yaml`](../../test-data/saerskriven/shared-elements-v3.yaml)
  holds what only version 3 can, an element on two diagrams and a flow end
  drawn away from its element, and is frozen too.
- OTM and TM-BOM: `otmFeatureComplete`, `tmbomFeatureComplete` and
  `tmbomScopeVariants` in [`import.fixtures.ts`](src/lib/import.fixtures.ts).
  A TM-BOM scope holds one value of each of its enums, so the variants carry
  the others and the 1.0.1 release.

`unusedConstructs` in
[`wire-coverage.fixtures.ts`](src/lib/wire-coverage.fixtures.ts) walks a wire
schema and names what no fixture uses, so a construct added to a wire package
fails a test until a fixture carries it. It tells constructs apart by schema
instance: a field schema counts once wherever it is used, whether shared through
`.extend()` or a constant, so a new field built from a shared schema already
used under the same name is not flagged. A schema type the walk does not know
fails the test. Version 1 of Saerskriven YAML is held by the frozen files a
release wrote, `test-data/saerskriven/v0.2.1.yaml` and
`saerskriven-v0.3.0.yaml`, which are never extended.

`nativeFixtures` in
[`saerskriven-yaml.fixtures.ts`](src/lib/saerskriven-yaml.fixtures.ts) lists
the native files committed in the writer's canonical form, the feature-complete
file, `test-data/saerskriven/two-diagrams.yaml` and
[`threat-modelling/saerskriven.yaml`](../../threat-modelling/README.md), and
each is compared byte for byte with a write of its read.

Unit tests: `pnpm nx test @saerskriven/formats`.
