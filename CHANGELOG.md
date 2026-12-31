## 1.2.0 (2026-12-31)

### 🚀 Features

- connecting flows, boundaries filled by name, and more than one --root ([#1028](https://github.com/AlexaDeWit/Saerskriven/pull/1028))
- route flows without small steps aside, and treat a note behind others as a backdrop ([#1101](https://github.com/AlexaDeWit/Saerskriven/pull/1101))
- **mcp:** cost an agent less to read, and tell it more after a change ([#1016](https://github.com/AlexaDeWit/Saerskriven/pull/1016))
- **mcp:** add to a drawing without coordinates, and say more per row ([#1057](https://github.com/AlexaDeWit/Saerskriven/pull/1057), [#1046](https://github.com/AlexaDeWit/Saerskriven/issues/1046), [#1047](https://github.com/AlexaDeWit/Saerskriven/issues/1047), [#1048](https://github.com/AlexaDeWit/Saerskriven/issues/1048), [#1049](https://github.com/AlexaDeWit/Saerskriven/issues/1049), [#1050](https://github.com/AlexaDeWit/Saerskriven/issues/1050), [#1051](https://github.com/AlexaDeWit/Saerskriven/issues/1051), [#1052](https://github.com/AlexaDeWit/Saerskriven/issues/1052), [#1054](https://github.com/AlexaDeWit/Saerskriven/issues/1054), [#1056](https://github.com/AlexaDeWit/Saerskriven/issues/1056))
- ⚠️ **mcp:** stop reporting elements with no threat ([#1061](https://github.com/AlexaDeWit/Saerskriven/pull/1061))
- **render:** show drawn trust boundaries in Mermaid exports ([#1045](https://github.com/AlexaDeWit/Saerskriven/pull/1045))
- **studio:** show why a copy, cut or paste was refused ([#1027](https://github.com/AlexaDeWit/Saerskriven/pull/1027))
- **studio:** let the register's Find read mitigations and assumptions ([#1035](https://github.com/AlexaDeWit/Saerskriven/pull/1035))
- **studio:** offer Paste in the menu and Duplicate on one element ([#1076](https://github.com/AlexaDeWit/Saerskriven/pull/1076))
- **studio:** list the flows a diagram leaves out in Add existing element ([#1088](https://github.com/AlexaDeWit/Saerskriven/pull/1088))
- **studio,cli:** delete and move diagrams, and say plainly what to do next ([#1026](https://github.com/AlexaDeWit/Saerskriven/pull/1026))
- **studio,cli:** keep text being typed, and shorten validate ([#1074](https://github.com/AlexaDeWit/Saerskriven/pull/1074))

### 🩹 Fixes

- readable badges, one name for the unnamed, and a boundary-aware layout ([#1044](https://github.com/AlexaDeWit/Saerskriven/pull/1044))
- patch pnpm, keep Threat Dragon's new keys, and take the aged updates ([#1085](https://github.com/AlexaDeWit/Saerskriven/pull/1085))
- keep flags off arrows, refuse edits past the limits, and line the panel up ([#1100](https://github.com/AlexaDeWit/Saerskriven/pull/1100))
- **cli:** write the MCP files VS Code and Claude Desktop read, and take the aged updates ([#1032](https://github.com/AlexaDeWit/Saerskriven/pull/1032))

### ⚠️ Breaking Changes

- **mcp:** stop reporting elements with no threat ([#1061](https://github.com/AlexaDeWit/Saerskriven/pull/1061))

### ❤️ Thank You

- Alexandra de Wit @AlexaDeWit

## 1.1.0 (2026-12-23)

### 🚀 Features

- group a conversion's loss report by kind, with every line on request ([#1003](https://github.com/AlexaDeWit/Saerskriven/pull/1003))
  `saer convert`, `saer_new`, `saer_change` and the studio give one line for each
  kind of loss, with its count. A script that reads the standard error of
  `saer convert` one record at a time needs `--report full`. In the results of
  `saer_new` and `saer_change`, an entry of `divergences` now holds `code`,
  `count` and `text`, in place of `subject`, `detail` and `reason`. With
  `report: full`, `saer_change` gives one entry per record in that same new form.
  The `divergences` report of `saer_report` keeps the earlier form, and also reads
  the OTM and TM-BOM files that `saer_new` imports.
- write a shared record once in the register ([#1004](https://github.com/AlexaDeWit/Saerskriven/pull/1004))
  A mitigation or assumption listed in several places is written in full in the
  first, and the others link to it. Flags and assumptions that a threat does not
  have are left out.
- **render:** keep the PDF register together and themed, and say which characters an export loses ([#1002](https://github.com/AlexaDeWit/Saerskriven/pull/1002))
  `saer render`, the studio and `saer_draw` say how many different characters the
  bundled fonts cannot draw in a PDF or PNG, and name the first few. PNG and PDF
  drawings letter themed badges as the SVG does. SVG and PDF exports of an
  unchanged model have different bytes than in 1.0.0.

### Security and dependencies

- Move the canvas to React Flow 13 and PNG drawing to resvg 0.51. In the studio, a drag that pans the canvas starts once the pointer has moved more than a pixel, and the box selection takes a pale colour in the dark theme. ([#993](https://github.com/AlexaDeWit/Saerskriven/pull/993))

### ❤️ Thank You

- Alexandra de Wit @AlexaDeWit

# 1.0.0 (2026-12-22)

### 🚀 Features

- spread flow ends that share a side of an element along that side ([#945](https://github.com/AlexaDeWit/Saerskriven/pull/945), [#925](https://github.com/AlexaDeWit/Saerskriven/issues/925))
- ⚠️ retire share links ([#979](https://github.com/AlexaDeWit/Saerskriven/pull/979), [#976](https://github.com/AlexaDeWit/Saerskriven/issues/976))
- **canvas,mcp:** route a diagram's flows at right angles ([#954](https://github.com/AlexaDeWit/Saerskriven/pull/954))
- **canvas,mcp:** lay out a diagram's elements in layers inside its boundaries ([#955](https://github.com/AlexaDeWit/Saerskriven/pull/955), [#935](https://github.com/AlexaDeWit/Saerskriven/issues/935))
- ⚠️ **formats,studio,mcp,cli:** capabilities follow the open file format, with a convert step ([#962](https://github.com/AlexaDeWit/Saerskriven/pull/962), [#959](https://github.com/AlexaDeWit/Saerskriven/issues/959))
- **cli,mcp:** batch forward references, relationship edits, compare and drawing checks ([#934](https://github.com/AlexaDeWit/Saerskriven/pull/934), [#924](https://github.com/AlexaDeWit/Saerskriven/issues/924), [#926](https://github.com/AlexaDeWit/Saerskriven/issues/926), [#923](https://github.com/AlexaDeWit/Saerskriven/issues/923), [#927](https://github.com/AlexaDeWit/Saerskriven/issues/927))
  `saer compare` reports the records that two Saerskriven YAML models hold under
  one id and that differ. It exits 3 where any does.
- ⚠️ **mcp:** bound every read result to 16 KB, with a coverage summary and a paged register ([#947](https://github.com/AlexaDeWit/Saerskriven/pull/947), [#940](https://github.com/AlexaDeWit/Saerskriven/issues/940), [#938](https://github.com/AlexaDeWit/Saerskriven/issues/938), [#939](https://github.com/AlexaDeWit/Saerskriven/issues/939), [#937](https://github.com/AlexaDeWit/Saerskriven/issues/937))
- **mcp:** navigate a large model by its structure ([#948](https://github.com/AlexaDeWit/Saerskriven/pull/948), [#941](https://github.com/AlexaDeWit/Saerskriven/issues/941), [#943](https://github.com/AlexaDeWit/Saerskriven/issues/943), [#942](https://github.com/AlexaDeWit/Saerskriven/issues/942), [#944](https://github.com/AlexaDeWit/Saerskriven/issues/944))
- **mcp:** cut what the tool catalogue costs an agent ([#968](https://github.com/AlexaDeWit/Saerskriven/pull/968), [#965](https://github.com/AlexaDeWit/Saerskriven/issues/965))
- ⚠️ **mcp:** group the tool catalogue by what an agent is doing ([#978](https://github.com/AlexaDeWit/Saerskriven/pull/978), [#975](https://github.com/AlexaDeWit/Saerskriven/issues/975))
- **model,formats,studio,mcp,cli,render:** assumptions on elements, links, and tags ([#956](https://github.com/AlexaDeWit/Saerskriven/pull/956), [#922](https://github.com/AlexaDeWit/Saerskriven/issues/922), [#928](https://github.com/AlexaDeWit/Saerskriven/issues/928), [#929](https://github.com/AlexaDeWit/Saerskriven/issues/929))
  `saer render --tag` keeps the threats that carry a tag, or are on an element
  that carries it, in a Markdown or PDF register. Saerskriven 0.11.0 and earlier
  do not read links, tags or the elements of an assumption, and their studio
  saves the file without them, so open such a file with 1.0.0 or later.
- **studio:** make each row of the top card one Tab stop ([#932](https://github.com/AlexaDeWit/Saerskriven/pull/932), [#834](https://github.com/AlexaDeWit/Saerskriven/issues/834))
- **studio:** find an item in the pickers and the register by typing ([#983](https://github.com/AlexaDeWit/Saerskriven/pull/983), [#980](https://github.com/AlexaDeWit/Saerskriven/issues/980), [#981](https://github.com/AlexaDeWit/Saerskriven/issues/981), [#982](https://github.com/AlexaDeWit/Saerskriven/issues/982))
- **studio:** put each command on the thing it acts on ([#988](https://github.com/AlexaDeWit/Saerskriven/pull/988), [#984](https://github.com/AlexaDeWit/Saerskriven/issues/984))
- **studio:** read an open threat in one view ([#989](https://github.com/AlexaDeWit/Saerskriven/pull/989))
- **studio:** show recorded facts, the model and the register as pages of text ([#990](https://github.com/AlexaDeWit/Saerskriven/pull/990))
- **studio:** open cards and the actions menu beside their element ([#991](https://github.com/AlexaDeWit/Saerskriven/pull/991), [#987](https://github.com/AlexaDeWit/Saerskriven/issues/987))
- **studio,canvas:** move the resize controls onto a frame outside the selected element ([#958](https://github.com/AlexaDeWit/Saerskriven/pull/958), [#829](https://github.com/AlexaDeWit/Saerskriven/issues/829), [#957](https://github.com/AlexaDeWit/Saerskriven/issues/957))

### 🩹 Fixes

- **studio:** keep a capped list where a swipe or a wheel scrolls it ([#964](https://github.com/AlexaDeWit/Saerskriven/pull/964), [#963](https://github.com/AlexaDeWit/Saerskriven/issues/963))

### 🔥 Performance

- cut the CPU a diagram render costs through MCP ([#951](https://github.com/AlexaDeWit/Saerskriven/pull/951), [#950](https://github.com/AlexaDeWit/Saerskriven/issues/950))

### Security and dependencies

- Use Node 26.15.1 for development, tests and all four CLI executables. This update includes the November and December 2026 Node security fixes. ([#933](https://github.com/AlexaDeWit/Saerskriven/pull/933), [#953](https://github.com/AlexaDeWit/Saerskriven/pull/953))

### ⚠️ Breaking Changes

- retire share links ([#979](https://github.com/AlexaDeWit/Saerskriven/pull/979), [#976](https://github.com/AlexaDeWit/Saerskriven/issues/976))
  `saer share`, the studio's Share as link and the MCP tool `saer_share_link`
  are removed. A share link already sent no longer opens a model in the hosted
  studio.
- **mcp:** group the tool catalogue by what an agent is doing ([#978](https://github.com/AlexaDeWit/Saerskriven/pull/978), [#975](https://github.com/AlexaDeWit/Saerskriven/issues/975))
  Eight tools replace the thirteen of 0.11.0, and every name changes. A host
  approval rule on an old name matches nothing, so update it. `saer_change`,
  which replaces `saer_edit`, takes `changes` in place of `edits`, and creates,
  patches and deletes records with `put` and `remove`.
  [The MCP documentation](https://github.com/AlexaDeWit/Saerskriven/blob/v1.0.0/docs/mcp.md#tools) gives the new
  name of each old tool.
- **formats,studio,mcp,cli:** capabilities follow the open file format, with a convert step ([#962](https://github.com/AlexaDeWit/Saerskriven/pull/962), [#959](https://github.com/AlexaDeWit/Saerskriven/issues/959))
  While a Threat Dragon file is open, the studio leaves off what that format
  does not keep, such as links, tags, accents and new assumptions. Convert to a
  Saerskriven model, in the menu, turns everything on again.
  [The studio documentation](https://github.com/AlexaDeWit/Saerskriven/blob/v1.0.0/docs/studio.md)
  lists what is left off.
  `saer_change` refuses a batch that adds what the format does not keep to a
  Threat Dragon file, where `saer_edit` wrote the file and reported the loss.
  Convert the file with `saer_new` and `action: import`, then change the
  converted file.
  `saer validate` on a Threat Dragon file prints a second line on standard
  output, which names what the format does not keep. Its exit code is unchanged.
- **mcp:** bound every read result to 16 KB, with a coverage summary and a paged register ([#947](https://github.com/AlexaDeWit/Saerskriven/pull/947), [#940](https://github.com/AlexaDeWit/Saerskriven/issues/940), [#938](https://github.com/AlexaDeWit/Saerskriven/issues/938), [#939](https://github.com/AlexaDeWit/Saerskriven/issues/939), [#937](https://github.com/AlexaDeWit/Saerskriven/issues/937))
  The `coverage` report of `saer_report` answers with counts. Its `unanalyzed`,
  `perElement` and `drawing` lists come back, paged, only for the `section` that
  names them. To list the open threats, use `saer_find` with `type: threats` and
  `status: open`. When the register passes 16 KB, the `register` report gives
  its overview table, paged, and `saer://register` gives the first page alone.
  The `review_model` prompt gives the overview table when the register does not
  fit beside its coverage summary.

### ❤️ Thank You

- Alexandra de Wit @AlexaDeWit

## 0.11.0 (2026-10-24)

### Features

- Hide threat labels in exported diagrams with the CLI's `--no-threat-labels` or MCP's `showThreatLabels: false`. Labels stay enabled by default. The threat register stays complete. ([#896](https://github.com/AlexaDeWit/Saerskriven/pull/896))

### Fixes

- Paste copied graphs at the visible canvas centre, including after panning or zooming. ([#894](https://github.com/AlexaDeWit/Saerskriven/pull/894))
- Shorten MCP tool descriptions and pagination guidance while keeping complete results, revision checks and write guards. ([#898](https://github.com/AlexaDeWit/Saerskriven/pull/898))

### Security and dependencies

- Use Node 26.12.1 for development, tests and all four CLI executables. This update includes the [October 2026 Node security fixes](https://nodejs.org/en/blog/vulnerability/october-2026-security-releases). They address Brotli decoder memory corruption, DNS and TLS validation, and entropy caching across startup snapshots. They also block keys for compromised eMudhra intermediate certificates. Refresh compatible npm and Rust dependencies. ([#895](https://github.com/AlexaDeWit/Saerskriven/pull/895))
- Update the test-only Mermaid parser to 12.2.0 and its KaTeX dependency to patched 0.18.10. Refresh the Nix and Rust dependency pins. ([#900](https://github.com/AlexaDeWit/Saerskriven/pull/900))

## 0.10.0 (2026-10-17)

### 🚀 Features

- ⚠️ refuse writes that would drop what this version cannot read ([#860](https://github.com/AlexaDeWit/Saerskriven/pull/860))
- merge two elements that stand for the same thing ([#874](https://github.com/AlexaDeWit/Saerskriven/pull/874))
- **canvas:** draw a note's text from its top left ([#859](https://github.com/AlexaDeWit/Saerskriven/pull/859))
- **canvas:** accent a note with a bar down its left edge ([#864](https://github.com/AlexaDeWit/Saerskriven/pull/864))
- **formats:** read and write Saerskriven YAML version 3 ([#868](https://github.com/AlexaDeWit/Saerskriven/pull/868))
  A model with an element on more than one diagram saves as version 3.
  Saerskriven 0.9.0 and earlier refuse a version 3 file with
  `No format claimed the file`, so open it with 0.10.0 or later.
- **formats:** keep every diagram an OTM file describes ([#871](https://github.com/AlexaDeWit/Saerskriven/pull/871))
- **model:** share an element across diagrams ([#870](https://github.com/AlexaDeWit/Saerskriven/pull/870))
- **studio:** reopen a recent file from the menu ([#861](https://github.com/AlexaDeWit/Saerskriven/pull/861))
- **studio:** act on user testing of shared elements ([#878](https://github.com/AlexaDeWit/Saerskriven/pull/878))

### 🩹 Fixes

- name the format version and fix the shared-element messages ([#879](https://github.com/AlexaDeWit/Saerskriven/pull/879), [#877](https://github.com/AlexaDeWit/Saerskriven/issues/877))

### ⚠️ Breaking Changes

- refuse writes that would drop what this version cannot read ([#860](https://github.com/AlexaDeWit/Saerskriven/pull/860))
  saer_edit, and saer convert rewriting a file in place,
  refuse a write that would drop a key or an accent value this version of saer
  cannot read. Pass dropUndeclared: true or --drop-undeclared to write the file
  without them.

### ❤️ Thank You

- Alexandra de Wit @AlexaDeWit

## 0.9.0 (2026-10-10)

### 🚀 Features

- ⚠️ **cli:** remove the Streamable HTTP transport from saer mcp ([#836](https://github.com/AlexaDeWit/Saerskriven/pull/836))
- ⚠️ **cli:** ship saer as a Node 26 single executable ([#837](https://github.com/AlexaDeWit/Saerskriven/pull/837))
- **mcp:** follow the host's directory list ([#822](https://github.com/AlexaDeWit/Saerskriven/pull/822))
- **model:** mint 8-character ids ([#821](https://github.com/AlexaDeWit/Saerskriven/pull/821), [#816](https://github.com/AlexaDeWit/Saerskriven/issues/816))
- **studio:** raise the resize floor from 10 to 40 ([#830](https://github.com/AlexaDeWit/Saerskriven/pull/830), [#839](https://github.com/AlexaDeWit/Saerskriven/pull/839))
- **studio:** accent an element or a flow from a keyed palette ([#832](https://github.com/AlexaDeWit/Saerskriven/pull/832))

### 🩹 Fixes

- **formats:** write Threat Dragon flow and boundary ends as integers ([#823](https://github.com/AlexaDeWit/Saerskriven/pull/823))
- **formats:** raise a Threat Dragon size under 10 and report it ([#826](https://github.com/AlexaDeWit/Saerskriven/pull/826))
- **studio:** restore detached flows and forced-colour paint ([#806](https://github.com/AlexaDeWit/Saerskriven/pull/806), [#739](https://github.com/AlexaDeWit/Saerskriven/issues/739))

### ⚠️ Breaking Changes

- **cli:** ship saer as a Node 26 single executable ([#837](https://github.com/AlexaDeWit/Saerskriven/pull/837))
  the executables are built on Node 26 in place of Deno.
  No executable is built for an Intel Mac (x86_64-apple-darwin): v0.8.3
  is the last release with one, and the install.sh on its release page
  installs it. The downloads grow: Linux from 127 MB (x64) and 121 MB
  (arm64) to 189 MB, macOS on Apple silicon from 111 MB to 185 MB, and
  Windows from 123 MB to 143 MB. A Linux executable now needs libstdc++
  and libatomic besides glibc 2.28 or newer. A slim container image may
  lack libatomic, whose package is libatomic1 or libatomic, and the Nix
  package brings its own libraries.
- **cli:** remove the Streamable HTTP transport from saer mcp ([#836](https://github.com/AlexaDeWit/Saerskriven/pull/836))
  `saer mcp` no longer serves Streamable HTTP. The
  `--http`, `--port` and `--token-file` options are removed, and passing
  one exits 2 with `error: unknown option`. Stdio is the only way to
  connect: have the host launch `saer mcp`, which is the entry
  `saer mcp install` writes. A host still configured with the server's
  URL finds nothing listening there until its entry launches the command
  instead.

### ❤️ Thank You

- Alexandra de Wit @AlexaDeWit

## 0.8.3 (2026-10-06)

### 🚀 Features

- **render:** include optional Mermaid diagrams in Markdown ([#788](https://github.com/AlexaDeWit/Saerskriven/pull/788))
- **studio:** show local canvas actions as icons ([#803](https://github.com/AlexaDeWit/Saerskriven/pull/803))
- **studio:** consolidate threat access and add a CSP ([#785](https://github.com/AlexaDeWit/Saerskriven/pull/785))

### 🩹 Fixes

- **canvas:** preserve extents below the resize floor ([#789](https://github.com/AlexaDeWit/Saerskriven/pull/789))
- **canvas:** cancel held gestures on blur and clarify selectors ([#781](https://github.com/AlexaDeWit/Saerskriven/pull/781))
- **formats:** name whitespace-only mitigation titles as untitled ([#778](https://github.com/AlexaDeWit/Saerskriven/pull/778))
- **studio:** lowercase note editor shortcut condition ([#777](https://github.com/AlexaDeWit/Saerskriven/pull/777))
- **studio:** display untitled diagram fallbacks ([#786](https://github.com/AlexaDeWit/Saerskriven/pull/786))
- **studio:** name unlabelled flows as phrases in threat summaries ([#784](https://github.com/AlexaDeWit/Saerskriven/pull/784))
- **studio:** align with canvas items focused ([#790](https://github.com/AlexaDeWit/Saerskriven/pull/790))
- **studio:** clarify Markdown exports and patch Mermaid ([#794](https://github.com/AlexaDeWit/Saerskriven/pull/794))
- **studio:** expose touch deletion beside drawing tools ([#797](https://github.com/AlexaDeWit/Saerskriven/pull/797))
- **studio:** focus overflowing panel headings for keyboard scrolling ([#795](https://github.com/AlexaDeWit/Saerskriven/pull/795))
- **studio:** draw flow names above elements ([#796](https://github.com/AlexaDeWit/Saerskriven/pull/796))
- **studio:** paint keyboard focus on flows in Safari ([#804](https://github.com/AlexaDeWit/Saerskriven/pull/804))
- **studio:** follow system contrast colours on the canvas ([#805](https://github.com/AlexaDeWit/Saerskriven/pull/805))

### ❤️ Thank You

- Alexandra de Wit @AlexaDeWit

## 0.8.2 (2026-10-04)

### 🚀 Features

- **model:** bound coordinates and sizes so a file that cannot be drawn fails to read ([#770](https://github.com/AlexaDeWit/Saerskriven/pull/770))

### 🩹 Fixes

- print an element named with only spaces by its id in the exports ([#753](https://github.com/AlexaDeWit/Saerskriven/pull/753))
- **canvas:** change nothing on an arrow key a resize control cannot use ([#749](https://github.com/AlexaDeWit/Saerskriven/pull/749))
- **studio:** word the English Detach name for an unnamed flow as a phrase ([#747](https://github.com/AlexaDeWit/Saerskriven/pull/747))
- **studio:** word the four English stepper names as phrases ([#740](https://github.com/AlexaDeWit/Saerskriven/pull/740))
- **studio:** open a flow handle's actions on Enter or Space after a dropped drag ([#750](https://github.com/AlexaDeWit/Saerskriven/pull/750))
- **studio:** let go of a press on an element when the window loses focus before a drag starts ([#751](https://github.com/AlexaDeWit/Saerskriven/pull/751))
- **studio:** treat a title of only spaces as an empty title ([#757](https://github.com/AlexaDeWit/Saerskriven/pull/757))
- **studio:** follow a bend being placed by arrow key, and never a pointer resize ([#752](https://github.com/AlexaDeWit/Saerskriven/pull/752))
- **studio:** keep mobile drawing controls compact and usable ([#775](https://github.com/AlexaDeWit/Saerskriven/pull/775))
- **studio:** select a flow a selection box contains in Firefox ([#771](https://github.com/AlexaDeWit/Saerskriven/pull/771))
- **studio:** refuse Add a threat while another threat holds refused text ([#766](https://github.com/AlexaDeWit/Saerskriven/pull/766))
- **studio,formats:** write the canonical address in a studio build outside the Pages job ([#748](https://github.com/AlexaDeWit/Saerskriven/pull/748))

### ❤️ Thank You

- Alexandra de Wit @AlexaDeWit

## 0.8.1 (2026-10-04)

### 🚀 Features

- **studio,mcp:** apply a threat to the whole model from the studio and saer_edit ([#736](https://github.com/AlexaDeWit/Saerskriven/pull/736))

### 🩹 Fixes

- **canvas:** ignore still resize presses and finish touch resizes ([#698](https://github.com/AlexaDeWit/Saerskriven/pull/698))
- **formats:** report OTM assets as converted only where one became a description ([#723](https://github.com/AlexaDeWit/Saerskriven/pull/723))
- **studio:** name a relationship row and its removal in the singular ([#720](https://github.com/AlexaDeWit/Saerskriven/pull/720))
- **studio:** say a record row's name once, on its toggle ([#719](https://github.com/AlexaDeWit/Saerskriven/pull/719))
- **studio:** pan a canvas item into view when Tab or an arrow-key move leaves it outside the viewport ([#727](https://github.com/AlexaDeWit/Saerskriven/pull/727))
- **studio:** announce a report's headings for every file opened in a row ([#724](https://github.com/AlexaDeWit/Saerskriven/pull/724))
- **studio:** drop the group name from a new record row ([#732](https://github.com/AlexaDeWit/Saerskriven/pull/732))
- **studio:** say a setting and its value with a colon in the appearance, severity and language names ([#735](https://github.com/AlexaDeWit/Saerskriven/pull/735))
- **studio:** call an element named with only spaces by its kind ([#737](https://github.com/AlexaDeWit/Saerskriven/pull/737))
- **studio:** store one decimal from a keyboard move and three from a pointer gesture ([#734](https://github.com/AlexaDeWit/Saerskriven/pull/734))

### ❤️ Thank You

- Alexandra de Wit @AlexaDeWit

## 0.8.0 (2026-10-03)

### 🚀 Features

- let a flow be left unlabelled, named from its ends ([#638](https://github.com/AlexaDeWit/Saerskriven/pull/638), [#629](https://github.com/AlexaDeWit/Saerskriven/issues/629))
- **canvas:** draw a process as the ellipse filling its box ([#634](https://github.com/AlexaDeWit/Saerskriven/pull/634))
- **canvas:** draw a flow's badge and name as one block on its line ([#652](https://github.com/AlexaDeWit/Saerskriven/pull/652))
- **cli,mcp:** generate a share link to the hosted studio ([#672](https://github.com/AlexaDeWit/Saerskriven/pull/672))
- **formats:** encode a model as a share link and read one back ([#657](https://github.com/AlexaDeWit/Saerskriven/pull/657))
- **formats,render:** carry a threat that applies to the whole model through the other formats and the outputs ([#710](https://github.com/AlexaDeWit/Saerskriven/pull/710))
- **model,formats:** a threat can apply to the whole model ([#704](https://github.com/AlexaDeWit/Saerskriven/pull/704))
- **studio:** reverse a flow, reshape a boundary, and free one end of a flow ([#600](https://github.com/AlexaDeWit/Saerskriven/pull/600))
- **studio:** a drawn flow keeps the sides it was drawn between ([#621](https://github.com/AlexaDeWit/Saerskriven/pull/621))
- **studio:** drag a selection from anywhere inside its bounds ([#628](https://github.com/AlexaDeWit/Saerskriven/pull/628))
- **studio:** scale a trust boundary curve with the resize controls ([#641](https://github.com/AlexaDeWit/Saerskriven/pull/641))
- **studio:** add a point to a trust boundary curve ([#649](https://github.com/AlexaDeWit/Saerskriven/pull/649))
- **studio:** draw the flow card's commands as icons named in a tooltip ([#658](https://github.com/AlexaDeWit/Saerskriven/pull/658))
- **studio:** lean open and save reports that name threats as the studio shows them ([#655](https://github.com/AlexaDeWit/Saerskriven/pull/655), [#645](https://github.com/AlexaDeWit/Saerskriven/issues/645), [#591](https://github.com/AlexaDeWit/Saerskriven/issues/591))
- **studio:** one Open for every format, and Import leaves the menu ([#664](https://github.com/AlexaDeWit/Saerskriven/pull/664), [#645](https://github.com/AlexaDeWit/Saerskriven/issues/645), [#591](https://github.com/AlexaDeWit/Saerskriven/issues/591))
- **studio:** rework the threat panel so a threat review reads quickly ([#665](https://github.com/AlexaDeWit/Saerskriven/pull/665), [#639](https://github.com/AlexaDeWit/Saerskriven/issues/639))
- **studio:** step a selected element's badge out past its corner ([#668](https://github.com/AlexaDeWit/Saerskriven/pull/668), [#648](https://github.com/AlexaDeWit/Saerskriven/issues/648))
- **studio:** share a model as a link, and open a shared link ([#669](https://github.com/AlexaDeWit/Saerskriven/pull/669))
- **studio:** list every threat on a Threats tab of the model panel ([#670](https://github.com/AlexaDeWit/Saerskriven/pull/670), [#639](https://github.com/AlexaDeWit/Saerskriven/issues/639))
- **studio:** a register of every threat in the model, as a table over the canvas ([#671](https://github.com/AlexaDeWit/Saerskriven/pull/671), [#639](https://github.com/AlexaDeWit/Saerskriven/issues/639))

### 🩹 Fixes

- **canvas:** keep an out-of-scope element's name readable ([#667](https://github.com/AlexaDeWit/Saerskriven/pull/667))
- **canvas:** mark out of scope with a dotted outline, and frame an out-of-scope note ([#689](https://github.com/AlexaDeWit/Saerskriven/pull/689))
- **formats:** word element kinds as English nouns in the divergence text ([#659](https://github.com/AlexaDeWit/Saerskriven/pull/659))
- **studio:** keep the rename field inside the chrome card ([#607](https://github.com/AlexaDeWit/Saerskriven/pull/607))
- **studio:** ask through the save picker when Save holds no file ([#608](https://github.com/AlexaDeWit/Saerskriven/pull/608))
- **studio:** zoom on scroll while Control is held on macOS ([#620](https://github.com/AlexaDeWit/Saerskriven/pull/620))
- **studio:** name SVG and PNG exports after the open diagram ([#630](https://github.com/AlexaDeWit/Saerskriven/pull/630))
- **studio:** leave out the Showing line after a switch from the diagram switcher ([#656](https://github.com/AlexaDeWit/Saerskriven/pull/656))
- **studio:** show where a list field scrolls and draw its cursor row as a tint with a ring ([#653](https://github.com/AlexaDeWit/Saerskriven/pull/653), [#617](https://github.com/AlexaDeWit/Saerskriven/issues/617), [#647](https://github.com/AlexaDeWit/Saerskriven/issues/647))
- **studio:** give French field messages the article each label needs ([#661](https://github.com/AlexaDeWit/Saerskriven/pull/661))
- **studio:** show the focus ring on every canvas item and resize control ([#662](https://github.com/AlexaDeWit/Saerskriven/pull/662), [#614](https://github.com/AlexaDeWit/Saerskriven/issues/614))
- **studio:** keep every chord off the keys the system and browsers reserve ([#663](https://github.com/AlexaDeWit/Saerskriven/pull/663), [#597](https://github.com/AlexaDeWit/Saerskriven/issues/597))
- **studio:** Escape cancels a drag and keeps focus on the canvas item ([#654](https://github.com/AlexaDeWit/Saerskriven/pull/654))
- **studio:** announce where a keyboard move put the element ([#666](https://github.com/AlexaDeWit/Saerskriven/pull/666))
- **studio:** move Fit selection to Shift+F, off a chord Windows keeps ([#676](https://github.com/AlexaDeWit/Saerskriven/pull/676))
- **studio:** choosing a threat register row closes the register where it hides the panel ([#695](https://github.com/AlexaDeWit/Saerskriven/pull/695))
- **studio:** list what an opened file converted under its own heading ([#694](https://github.com/AlexaDeWit/Saerskriven/pull/694))
- **studio:** correct enum case, a record toggle's name and an unnamed element's heading ([#701](https://github.com/AlexaDeWit/Saerskriven/pull/701))
- **studio:** show the refused text when a narrow threat register refuses a choice ([#702](https://github.com/AlexaDeWit/Saerskriven/pull/702))
- **studio:** cap the Start a flow chooser to the window and show its scroll cues ([#703](https://github.com/AlexaDeWit/Saerskriven/pull/703))
- **studio:** word the French and Swedish names composed from a verb and a label as phrases ([#706](https://github.com/AlexaDeWit/Saerskriven/pull/706))
- **studio:** post no status line that repeats the title the diagram switcher shows ([#709](https://github.com/AlexaDeWit/Saerskriven/pull/709))
- **studio,canvas:** recover from a stored session the studio cannot draw ([#707](https://github.com/AlexaDeWit/Saerskriven/pull/707))

### ❤️ Thank You

- Alexandra de Wit @AlexaDeWit

## 0.7.0 (2026-09-27)

### 🚀 Features

- **mcp:** set an element's description and scope in place ([#568](https://github.com/AlexaDeWit/Saerskriven/pull/568))
- **mcp:** page the searches and carry every read field in text ([#569](https://github.com/AlexaDeWit/Saerskriven/pull/569))
- **mcp:** patch a record's text in place and fill metadata on create ([#575](https://github.com/AlexaDeWit/Saerskriven/pull/575))
- **mcp:** find mitigations and assumptions with saer_search_records ([#576](https://github.com/AlexaDeWit/Saerskriven/pull/576))
- **model:** parse issues carry a code and typed parameters ([#549](https://github.com/AlexaDeWit/Saerskriven/pull/549))
- **model,mcp:** reverse a flow, reshape a boundary, and set one end of a flow ([#584](https://github.com/AlexaDeWit/Saerskriven/pull/584))
- **model,studio:** keep a pasted threat's free number, and count what a cut removes ([#578](https://github.com/AlexaDeWit/Saerskriven/pull/578), [#555](https://github.com/AlexaDeWit/Saerskriven/issues/555))
- **studio:** attach and detach a threat's elements from the panel ([#560](https://github.com/AlexaDeWit/Saerskriven/pull/560))
- **studio:** show and edit an element's description and scope ([#581](https://github.com/AlexaDeWit/Saerskriven/pull/581))

### 🩹 Fixes

- **canvas:** move a selected flow's label and badge once in a group drag ([#586](https://github.com/AlexaDeWit/Saerskriven/pull/586))
- **formats,studio:** claim a parse that threw, answer a flood by its envelope ([#574](https://github.com/AlexaDeWit/Saerskriven/pull/574))
- **model,mcp:** add_element refuses the names and flow ends rename and reconnect refuse ([#579](https://github.com/AlexaDeWit/Saerskriven/pull/579))
- **studio:** name a French element's kind before any "de" or "à", and word record fields per kind ([#587](https://github.com/AlexaDeWit/Saerskriven/pull/587))
- **studio,formats:** word the element kind in two divergence messages ([#589](https://github.com/AlexaDeWit/Saerskriven/pull/589))

### ❤️ Thank You

- Alexandra de Wit @AlexaDeWit

## 0.6.0 (2026-09-20)

### 🚀 Features

- **cli:** add --lang to render, default en-CA ([#511](https://github.com/AlexaDeWit/Saerskriven/pull/511))
- **cli:** convert a threat model between wire formats ([#531](https://github.com/AlexaDeWit/Saerskriven/pull/531))
- **formats:** record divergences as codes with parameters ([#492](https://github.com/AlexaDeWit/Saerskriven/pull/492))
- **i18n:** typed message system and locale negotiation ([#490](https://github.com/AlexaDeWit/Saerskriven/pull/490))
- **model:** remove a threat when an edit detaches its last element ([#548](https://github.com/AlexaDeWit/Saerskriven/pull/548))
- **render:** export catalogues and a locale for every rendered document ([#505](https://github.com/AlexaDeWit/Saerskriven/pull/505))
- **studio:** language selection with a persisted locale ([#491](https://github.com/AlexaDeWit/Saerskriven/pull/491))
- **studio:** move the shell, menus and editor controls into the catalogues ([#493](https://github.com/AlexaDeWit/Saerskriven/pull/493))
- **studio:** treat the browser language as a prefill, not a mode ([#495](https://github.com/AlexaDeWit/Saerskriven/pull/495))
- **studio:** localize canvas accessibility and application diagnostics ([#496](https://github.com/AlexaDeWit/Saerskriven/pull/496))
- **studio:** word the untitled save stem in the active language ([#504](https://github.com/AlexaDeWit/Saerskriven/pull/504))
- **studio:** export in the active language and letter badges to match ([#509](https://github.com/AlexaDeWit/Saerskriven/pull/509))
- **studio:** spell shortcut key names in the reader's language ([#520](https://github.com/AlexaDeWit/Saerskriven/pull/520))
- **studio:** localize the canvas role descriptions ([#519](https://github.com/AlexaDeWit/Saerskriven/pull/519))

### 🩹 Fixes

- **canvas:** widen a threat badge's count-to-mark gap so an accent clears ([#515](https://github.com/AlexaDeWit/Saerskriven/pull/515))
- **canvas:** settle flow label ties by the documented order, not by rounding ([#535](https://github.com/AlexaDeWit/Saerskriven/pull/535), [#485](https://github.com/AlexaDeWit/Saerskriven/issues/485))
- **formats:** leave null source fields out of the import report ([#527](https://github.com/AlexaDeWit/Saerskriven/pull/527), [#483](https://github.com/AlexaDeWit/Saerskriven/issues/483))
- **formats:** drop the trailing separator on an unlinked TM-BOM control with no description ([#525](https://github.com/AlexaDeWit/Saerskriven/pull/525))
- **formats:** TM-BOM and OTM import lines keep a separator beside an empty wire string ([#538](https://github.com/AlexaDeWit/Saerskriven/pull/538))
- **formats:** refuse a wire document whose issues overflow zod ([#529](https://github.com/AlexaDeWit/Saerskriven/pull/529))
- **i18n:** use the security terms French and Swedish practitioners use ([#510](https://github.com/AlexaDeWit/Saerskriven/pull/510))
- **mcp:** quote the model ids read tools write into text results ([#526](https://github.com/AlexaDeWit/Saerskriven/pull/526))
- **mcp:** escape the paths and titles read tools still wrote raw ([#536](https://github.com/AlexaDeWit/Saerskriven/pull/536), [#471](https://github.com/AlexaDeWit/Saerskriven/issues/471))
- **mcp:** escape the revision a stale write refusal quotes back ([#541](https://github.com/AlexaDeWit/Saerskriven/pull/541), [#539](https://github.com/AlexaDeWit/Saerskriven/issues/539))
- **model:** cull a threat a replace takes its last element from ([#559](https://github.com/AlexaDeWit/Saerskriven/pull/559))
- **studio:** keep Title focused when M lands before the closed menu returns focus ([#469](https://github.com/AlexaDeWit/Saerskriven/pull/469))
- **studio:** name the https site in the canonical URL and sitemap ([#484](https://github.com/AlexaDeWit/Saerskriven/pull/484))
- **studio:** keep a threat's header in view when expanding it collapses one above ([#532](https://github.com/AlexaDeWit/Saerskriven/pull/532))
- **studio:** keep the menu panels off the screen edges ([#530](https://github.com/AlexaDeWit/Saerskriven/pull/530))
- **studio-e2e:** wait for menu focus before counting arrowTo's steps ([#521](https://github.com/AlexaDeWit/Saerskriven/pull/521))

### ❤️ Thank You

- Alexandra de Wit @AlexaDeWit

## 0.5.0 (2026-09-15)

### 🚀 Features

- **canvas:** mark flagged threats on the threat badge ([#429](https://github.com/AlexaDeWit/Saerskriven/pull/429))
- **formats:** read Threat Dragon mitigation text as a record and write records back ([#422](https://github.com/AlexaDeWit/Saerskriven/pull/422))
- ⚠️ **formats:** write Saerskriven YAML version 2, and read version 1 through the migration ([#431](https://github.com/AlexaDeWit/Saerskriven/pull/431))
- **formats:** import TM-BOM assumptions as assumptions that apply to the model ([#433](https://github.com/AlexaDeWit/Saerskriven/pull/433), [#407](https://github.com/AlexaDeWit/Saerskriven/issues/407))
- ⚠️ **mcp:** link, unlink and set status on records, and read records and flags ([#435](https://github.com/AlexaDeWit/Saerskriven/pull/435), [#408](https://github.com/AlexaDeWit/Saerskriven/issues/408))
- **model:** link, unlink and cull records, and derive threat flags ([#413](https://github.com/AlexaDeWit/Saerskriven/pull/413))
- **model:** add the unconfirmed assumption status ([#416](https://github.com/AlexaDeWit/Saerskriven/pull/416))
- ⚠️ **model:** link assumptions to threats only ([#417](https://github.com/AlexaDeWit/Saerskriven/pull/417))
- **model:** let an assumption apply to the model ([#426](https://github.com/AlexaDeWit/Saerskriven/pull/426))
- ⚠️ **model:** hold every mitigation as a record, and drop the threat's prose ([#428](https://github.com/AlexaDeWit/Saerskriven/pull/428))
- **model:** link a pasted threat to an identical record ([#434](https://github.com/AlexaDeWit/Saerskriven/pull/434))
- **render:** list each threat's records and flags in the register ([#418](https://github.com/AlexaDeWit/Saerskriven/pull/418), [#402](https://github.com/AlexaDeWit/Saerskriven/issues/402))
- **render:** list the assumptions that apply to the model in the register ([#427](https://github.com/AlexaDeWit/Saerskriven/pull/427))
- **studio:** edit a threat's mitigations and assumptions in the threat editor ([#421](https://github.com/AlexaDeWit/Saerskriven/pull/421))
- **studio:** show record counts and flags on the collapsed threat summary ([#430](https://github.com/AlexaDeWit/Saerskriven/pull/430), [#410](https://github.com/AlexaDeWit/Saerskriven/issues/410))
- **studio:** edit model-scoped assumptions in the model properties panel ([#438](https://github.com/AlexaDeWit/Saerskriven/pull/438))
- **studio:** open and close Model properties with the M shortcut ([#457](https://github.com/AlexaDeWit/Saerskriven/pull/457))
- **studio:** keep record rows in place when a record is added or linked ([#455](https://github.com/AlexaDeWit/Saerskriven/pull/455))
- **studio:** name each raised flag in a canvas node's accessible name ([#454](https://github.com/AlexaDeWit/Saerskriven/pull/454))
- **studio:** name the threats a shared record is on, and head the model's assumptions as the register does ([#453](https://github.com/AlexaDeWit/Saerskriven/pull/453))

### 🩹 Fixes

- **canvas:** keep a selected element's threat badge clear of its resize handle ([#458](https://github.com/AlexaDeWit/Saerskriven/pull/458))
- **studio:** keep the root menu inside a short viewport ([#420](https://github.com/AlexaDeWit/Saerskriven/pull/420))
- **studio:** keep the Link existing picker usable with long record text ([#436](https://github.com/AlexaDeWit/Saerskriven/pull/436))
- **studio:** lay out records as cards and start the link existing picker empty ([#460](https://github.com/AlexaDeWit/Saerskriven/pull/460), [#445](https://github.com/AlexaDeWit/Saerskriven/issues/445), [#439](https://github.com/AlexaDeWit/Saerskriven/issues/439))
- **studio:** bound the record announcement and keep it off the panel header ([#459](https://github.com/AlexaDeWit/Saerskriven/pull/459))
- **studio:** keep keyboard focus in the panel when undo removes a just-added threat ([#456](https://github.com/AlexaDeWit/Saerskriven/pull/456))
- **studio:** keep the threat pane's scroll position after an unlink at phone width ([#466](https://github.com/AlexaDeWit/Saerskriven/pull/466))

### ⚠️ Breaking Changes

- **mcp:** link, unlink and set status on records, and read records and flags ([#435](https://github.com/AlexaDeWit/Saerskriven/pull/435), [#408](https://github.com/AlexaDeWit/Saerskriven/issues/408))
- **formats:** write Saerskriven YAML version 2, and read version 1 through the migration ([#431](https://github.com/AlexaDeWit/Saerskriven/pull/431))
- **model:** hold every mitigation as a record, and drop the threat's prose ([#428](https://github.com/AlexaDeWit/Saerskriven/pull/428))
- **model:** link assumptions to threats only ([#417](https://github.com/AlexaDeWit/Saerskriven/pull/417))

### ❤️ Thank You

- Alexandra de Wit @AlexaDeWit

## 0.4.0 (2026-09-13)

### 🚀 Features

- **cli:** saer mcp install writes a host's registration ([#372](https://github.com/AlexaDeWit/Saerskriven/pull/372))
- **formats:** raise the readable size to 8 MiB and refuse larger writes ([#388](https://github.com/AlexaDeWit/Saerskriven/pull/388), [#374](https://github.com/AlexaDeWit/Saerskriven/issues/374))
- **mcp:** serve the model context protocol from saer mcp ([#338](https://github.com/AlexaDeWit/Saerskriven/pull/338))
- **mcp:** write models through the codec merge path ([#361](https://github.com/AlexaDeWit/Saerskriven/pull/361))
- **mcp:** read and query tools over a threat model ([#373](https://github.com/AlexaDeWit/Saerskriven/pull/373))
- **mcp:** serve Streamable HTTP on 127.0.0.1 with a bearer token ([#389](https://github.com/AlexaDeWit/Saerskriven/pull/389))
- **mcp:** add set_flow_direction and set_model_metadata edit ops ([#391](https://github.com/AlexaDeWit/Saerskriven/pull/391), [#362](https://github.com/AlexaDeWit/Saerskriven/issues/362))
- **mcp:** expose element security properties ([#393](https://github.com/AlexaDeWit/Saerskriven/pull/393), [#390](https://github.com/AlexaDeWit/Saerskriven/issues/390))
- **mcp:** serve the register and diagrams as resources, add STRIDE and review prompts ([#394](https://github.com/AlexaDeWit/Saerskriven/pull/394))
- **model:** add mitigation, assumption and diagram operations ([#332](https://github.com/AlexaDeWit/Saerskriven/pull/332))
- **render:** draw a diagram as a PNG, and render --format png ([#333](https://github.com/AlexaDeWit/Saerskriven/pull/333))
- **render:** add stable threat number anchors ([#385](https://github.com/AlexaDeWit/Saerskriven/pull/385))
- **render:** add shared themes and embeddable registers ([#387](https://github.com/AlexaDeWit/Saerskriven/pull/387))
- **studio:** join the menu, the switcher and the toolbox in one card ([#360](https://github.com/AlexaDeWit/Saerskriven/pull/360))
- **studio:** export the current diagram as a PNG ([#375](https://github.com/AlexaDeWit/Saerskriven/pull/375))
- **studio:** edit and preserve element security properties ([#386](https://github.com/AlexaDeWit/Saerskriven/pull/386))
- **wire:** declare Saerskriven YAML version 2 ([#412](https://github.com/AlexaDeWit/Saerskriven/pull/412))

### 🩹 Fixes

- **cli:** refuse an asset directory with no font face ([#346](https://github.com/AlexaDeWit/Saerskriven/pull/346))
- **cli:** hand mcp install its --file, and gate a scripted MCP session ([#392](https://github.com/AlexaDeWit/Saerskriven/pull/392))
- **mcp:** hash the target again immediately before the rename ([#370](https://github.com/AlexaDeWit/Saerskriven/pull/370))
- **studio:** keep a recovered session across an upgrade ([#350](https://github.com/AlexaDeWit/Saerskriven/pull/350))
- **studio:** let a failure notice be dismissed and fold its details ([#357](https://github.com/AlexaDeWit/Saerskriven/pull/357), [#352](https://github.com/AlexaDeWit/Saerskriven/issues/352))
- **studio:** settle two intermittent browser smoke failures ([#397](https://github.com/AlexaDeWit/Saerskriven/pull/397))
- ⚠️ **studio:** open submenus against the card so they stay on screen ([#396](https://github.com/AlexaDeWit/Saerskriven/pull/396))

### ⚠️ Breaking Changes

- **studio:** open submenus against the card so they stay on screen ([#396](https://github.com/AlexaDeWit/Saerskriven/pull/396))

### ❤️ Thank You

- Alexandra de Wit @AlexaDeWit

## 0.3.0 (2026-09-12)

### 🚀 Features

- **formats:** import an OTM bidirectional dataflow as one flow ([#324](https://github.com/AlexaDeWit/Saerskriven/pull/324))
- **model:** pin flow ends to a side and mark flows bidirectional ([#321](https://github.com/AlexaDeWit/Saerskriven/pull/321))
- **studio:** import OTM and TM-BOM as native models ([#306](https://github.com/AlexaDeWit/Saerskriven/pull/306))
- **studio:** switch between the diagrams in a model ([#322](https://github.com/AlexaDeWit/Saerskriven/pull/322))
- **studio:** follow the edits another tab makes ([#320](https://github.com/AlexaDeWit/Saerskriven/pull/320))

### 🩹 Fixes

- **studio:** trim the menu and compact shortcut alternatives ([#308](https://github.com/AlexaDeWit/Saerskriven/pull/308), [#307](https://github.com/AlexaDeWit/Saerskriven/issues/307))
- **studio:** let the inline text field stand in for the drawn text ([#326](https://github.com/AlexaDeWit/Saerskriven/pull/326))
- **studio:** keep shortcut help in one column ([#328](https://github.com/AlexaDeWit/Saerskriven/pull/328))
- **studio:** stop selection viewport snapping ([#327](https://github.com/AlexaDeWit/Saerskriven/pull/327))

### ❤️ Thank You

- Alexandra de Wit @AlexaDeWit

## 0.2.1

### Studio

- Simplify the burger menu. Duplicate, Position and size, Change flow source, Change flow target, Focus threats, and Delete selection remain available through shortcuts.
- Add right-pointing arrows to Export, Appearance, and Arrange submenu entries.
- Organize the keyboard shortcut reference into expandable categories, with two columns on wide screens and one column on narrow screens.
- Replace the threat pane's width labels with an icon button on the left. Widening or restoring the pane leaves the diagram stationary.
- Keep fitted content clear of the threat pane with both Fit to view and Fit selection.
- Enable middle-button dragging to pan in Select mode. Preserve trackpad panning and touch placement.

These changes are in [#302](https://github.com/AlexaDeWit/Saerskriven/pull/302).

### Keyboard shortcuts

- Use Command on macOS and Ctrl on Linux and Windows. macOS Redo uses Shift+Command+Z. Linux and Windows retain Ctrl+Shift+Z and Ctrl+Y.
- Keep shortcut labels, tooltips, and accessibility attributes consistent with the active platform.
- Accept the produced plus character for zoom, including Shift+Command+plus on macOS.
- Recognize shifted number-row shortcuts when the keyboard reports punctuation, including the shortcuts for changing flow endpoints.

These changes are also in [#302](https://github.com/AlexaDeWit/Saerskriven/pull/302).

### Maintenance

- Prevent missing Codecov statuses or failed uploads from blocking releases after the required repository checks pass. Pull requests retain their coverage requirements. ([#299](https://github.com/AlexaDeWit/Saerskriven/pull/299))
- Update the Nix package to the verified v0.2.0 CLI assets and retain the `saerskriven` compatibility command. ([#300](https://github.com/AlexaDeWit/Saerskriven/pull/300))
- Remove stale documentation and review artifacts. ([#298](https://github.com/AlexaDeWit/Saerskriven/pull/298))

### Upgrading

CLI arguments and model file formats are unchanged.
The Nix package keeps a separate release pin. Its update to v0.2.1 follows publication and verification of the new assets.

[Full changelog](https://github.com/AlexaDeWit/Saerskriven/compare/v0.2.0...v0.2.1)

## 0.2.0 (2026-09-08)

### Features

- **CLI:** Use `saer` as the command. The macOS and Linux installer embeds the release tag and binary SHA-256 hashes, then verifies the download before installation. Optional GitHub attestation verification checks build origin. ([#295](https://github.com/AlexaDeWit/Saerskriven/pull/295))
- **Nix:** Add the pinned CLI to downstream development shells without a separate Node, Deno, browser, or Typst installation. ([#291](https://github.com/AlexaDeWit/Saerskriven/pull/291))
- **Studio:** Copy, cut, paste, and duplicate selections. Reconnect flows, edit geometry, arrange elements, and enable snapping. Zoom controls follow the selection, and background clicks consistently clear it. ([#293](https://github.com/AlexaDeWit/Saerskriven/pull/293))
- **Threat pane:** See severity and status in collapsed summaries. Choose a wider pane for writing, keep its heading visible, and see which elements share a threat. ([#294](https://github.com/AlexaDeWit/Saerskriven/pull/294))

### Fixes

- **Studio:** Simplify menu labels and move the version badge onto the canvas. ([#292](https://github.com/AlexaDeWit/Saerskriven/pull/292))
- **Studio:** Stop delayed focus retries from closing the next element's name editor during keyboard placement. ([#296](https://github.com/AlexaDeWit/Saerskriven/pull/296))

### Release verification

- Rehearse release builds and artifact attestations on pull requests. Native Linux and macOS checks exercise installation, upgrades, compatibility links, and rejection of corrupted downloads. ([#289](https://github.com/AlexaDeWit/Saerskriven/pull/289), [#295](https://github.com/AlexaDeWit/Saerskriven/pull/295))

### Upgrading

The executable is now `saer`. The installer defaults to `~/.local/bin/saer`
and adds `saerskriven -> saer` for compatibility. It can migrate an older
`saerskriven` installation and refuses to overwrite an unrelated `saer` command.

Release downloads now use `saer-<version>-<target>` filenames, with `.exe` on
Windows. Update scripts that construct download URLs from the old filenames.
The CLI arguments remain compatible.

The Nix package keeps a separate release pin. Its update to `0.2.0` follows
publication, once the new assets and their attestations exist.

### Contributors

- Alexandra de Wit (@AlexaDeWit)

## 0.1.0 (2026-09-08)

### 🚀 Features

- project structure, shared config layer, CI, and licence ([#4](https://github.com/AlexaDeWit/Saerskriven/pull/4))
- oxlint with type-aware tsgolint as the root lint target ([#63](https://github.com/AlexaDeWit/Saerskriven/pull/63))
- oxfmt --check as the root format gate, replacing Prettier ([#65](https://github.com/AlexaDeWit/Saerskriven/pull/65))
- enforce module boundaries over the layer tags ([#66](https://github.com/AlexaDeWit/Saerskriven/pull/66))
- playwright smoke harness with nixpkgs browsers ([#69](https://github.com/AlexaDeWit/Saerskriven/pull/69))
- element and diagram schema for the model core ([#74](https://github.com/AlexaDeWit/Saerskriven/pull/74))
- threat, mitigation, and assumption schema ([#76](https://github.com/AlexaDeWit/Saerskriven/pull/76))
- parseModel boundary with cross-entity refinements ([#78](https://github.com/AlexaDeWit/Saerskriven/pull/78))
- graph edit operations for the model core ([#80](https://github.com/AlexaDeWit/Saerskriven/pull/80))
- threat operations and coverage queries for the model core ([#81](https://github.com/AlexaDeWit/Saerskriven/pull/81))
- Threat Dragon v2 read codec and the model extensions it needs ([#85](https://github.com/AlexaDeWit/Saerskriven/pull/85))
- the Panoptes YAML format and the wire package that declares it ([#90](https://github.com/AlexaDeWit/Saerskriven/pull/90))
- Threat Dragon v2 write codec and its round-trip gate ([#92](https://github.com/AlexaDeWit/Saerskriven/pull/92))
- the Threat Dragon wire schema as its own package, with its id bound ([#95](https://github.com/AlexaDeWit/Saerskriven/pull/95), [#91](https://github.com/AlexaDeWit/Saerskriven/issues/91))
- Panoptes' own threat model as the second fixture ([#108](https://github.com/AlexaDeWit/Saerskriven/pull/108), [#52](https://github.com/AlexaDeWit/Saerskriven/issues/52))
- ⚠️ rename project to Saerskriven ([#227](https://github.com/AlexaDeWit/Saerskriven/pull/227))
- **canvas:** shared SVG primitives and React Flow wrappers ([#100](https://github.com/AlexaDeWit/Saerskriven/pull/100))
- **canvas:** place flow labels where nothing else is drawn ([#115](https://github.com/AlexaDeWit/Saerskriven/pull/115))
- **canvas:** one token module, and a stylesheet generated from it ([#188](https://github.com/AlexaDeWit/Saerskriven/pull/188))
- **canvas:** a drafting-table widget language and a graph-paper ground ([#197](https://github.com/AlexaDeWit/Saerskriven/pull/197))
- **cli:** ship the CLI as a release executable, versioned by nx release ([#102](https://github.com/AlexaDeWit/Saerskriven/pull/102))
- **cli:** validate and render commands, tested against the packaged build ([#118](https://github.com/AlexaDeWit/Saerskriven/pull/118))
- **cli:** PDF of diagram plus register, compiled by Typst's WebAssembly build ([#138](https://github.com/AlexaDeWit/Saerskriven/pull/138))
- **formats:** codec contract and divergence reporting ([#83](https://github.com/AlexaDeWit/Saerskriven/pull/83))
- **formats:** detect a file's format and open it by content ([#97](https://github.com/AlexaDeWit/Saerskriven/pull/97), [#84](https://github.com/AlexaDeWit/Saerskriven/issues/84))
- **formats:** read limits and the adversarial fixtures that pin them ([#98](https://github.com/AlexaDeWit/Saerskriven/pull/98))
- **formats:** own the alias accounting the YAML read is bounded by ([#105](https://github.com/AlexaDeWit/Saerskriven/pull/105))
- **model:** ids are at least two characters, except a diagram's ([#94](https://github.com/AlexaDeWit/Saerskriven/pull/94))
- **model:** every string is text of a defined character set ([#111](https://github.com/AlexaDeWit/Saerskriven/pull/111))
- **release:** publish CLI and Pages in one workflow ([#275](https://github.com/AlexaDeWit/Saerskriven/pull/275))
- **render:** the threat register as markdown, built as mdast ([#99](https://github.com/AlexaDeWit/Saerskriven/pull/99), [#32](https://github.com/AlexaDeWit/Saerskriven/issues/32))
- **render:** a diagram as a standalone SVG document ([#104](https://github.com/AlexaDeWit/Saerskriven/pull/104))
- **studio:** model store with the undo spine ([#122](https://github.com/AlexaDeWit/Saerskriven/pull/122))
- **studio:** adopt Radix primitives and gate the studio's accessibility ([#123](https://github.com/AlexaDeWit/Saerskriven/pull/123))
- **studio:** open and save through the codecs ([#135](https://github.com/AlexaDeWit/Saerskriven/pull/135))
- **studio:** the interactive canvas, drawn from the store ([#139](https://github.com/AlexaDeWit/Saerskriven/pull/139))
- **studio:** add, connect, delete and resize on the canvas ([#153](https://github.com/AlexaDeWit/Saerskriven/pull/153))
- **studio:** edit every threat field in a panel bound to the selection ([#152](https://github.com/AlexaDeWit/Saerskriven/pull/152))
- **studio:** one command registry with a shortcut shown beside every command ([#189](https://github.com/AlexaDeWit/Saerskriven/pull/189))
- **studio:** zoom and fit in a floating cluster, and a fit on every open ([#202](https://github.com/AlexaDeWit/Saerskriven/pull/202))
- **studio:** follow the system colour scheme from the dark palette ([#205](https://github.com/AlexaDeWit/Saerskriven/pull/205))
- **studio:** a burger menu holds the file and edit commands ([#208](https://github.com/AlexaDeWit/Saerskriven/pull/208))
- **studio:** one Save as, placing the file in the format it is named in ([#221](https://github.com/AlexaDeWit/Saerskriven/pull/221))
- **studio:** overlay the threat panel on the canvas, on selection alone ([#220](https://github.com/AlexaDeWit/Saerskriven/pull/220))
- **studio:** draw connector handles from tokens and start a flow by chord ([#211](https://github.com/AlexaDeWit/Saerskriven/pull/211))
- **studio:** draw selection and hover without colour, and say what a click will do ([#218](https://github.com/AlexaDeWit/Saerskriven/pull/218))
- **studio:** open on an actor-to-store diagram sized to its words ([#214](https://github.com/AlexaDeWit/Saerskriven/pull/214))
- **studio:** rename an element or a flow in place on the canvas ([#219](https://github.com/AlexaDeWit/Saerskriven/pull/219))
- **studio:** prepare Pages for search indexing ([#231](https://github.com/AlexaDeWit/Saerskriven/pull/231))
- **studio:** link the source from the file menu ([#232](https://github.com/AlexaDeWit/Saerskriven/pull/232))
- **studio:** replace the palette with tool modes ([#229](https://github.com/AlexaDeWit/Saerskriven/pull/229))
- **studio:** export every render projection ([#234](https://github.com/AlexaDeWit/Saerskriven/pull/234))
- **studio:** preview box tool drag geometry ([#242](https://github.com/AlexaDeWit/Saerskriven/pull/242))
- **studio:** add multi-selection and group movement ([#243](https://github.com/AlexaDeWit/Saerskriven/pull/243))
- **studio:** make edit status contextual ([#240](https://github.com/AlexaDeWit/Saerskriven/pull/240))
- **studio:** add persistent colour modes ([#241](https://github.com/AlexaDeWit/Saerskriven/pull/241))
- **studio:** recover the current working session ([#260](https://github.com/AlexaDeWit/Saerskriven/pull/260))
- **studio:** publish generated social card ([#259](https://github.com/AlexaDeWit/Saerskriven/pull/259))
- **studio:** make canvas editing keys direct ([#266](https://github.com/AlexaDeWit/Saerskriven/pull/266))
- **studio:** add shortcut reference panel ([#269](https://github.com/AlexaDeWit/Saerskriven/pull/269))
- **studio:** edit flow bends on the canvas ([#277](https://github.com/AlexaDeWit/Saerskriven/pull/277), [#273](https://github.com/AlexaDeWit/Saerskriven/issues/273))
- **wire-threat-dragon:** bound summary.id as Threat Dragon's schema does ([#101](https://github.com/AlexaDeWit/Saerskriven/pull/101))

### 🩹 Fixes

- **canvas:** wrap text by grapheme cluster, not by code point ([#120](https://github.com/AlexaDeWit/Saerskriven/pull/120))
- **canvas:** place a curve boundary's name beside the curve, not on it ([#121](https://github.com/AlexaDeWit/Saerskriven/pull/121))
- **canvas:** hold a flow badge a clearance off an element badge ([#131](https://github.com/AlexaDeWit/Saerskriven/pull/131))
- **canvas:** charge a process as its circle, not its bounding square ([#144](https://github.com/AlexaDeWit/Saerskriven/pull/144))
- **canvas:** hold a curve's name clear of the curve it names ([#149](https://github.com/AlexaDeWit/Saerskriven/pull/149))
- **canvas:** draw a flow to where its element is, on every drag frame ([#187](https://github.com/AlexaDeWit/Saerskriven/pull/187))
- **canvas:** align widget geometry and labels ([#249](https://github.com/AlexaDeWit/Saerskriven/pull/249))
- **cli:** compile from a bundle stamped with a fixed modification time ([#130](https://github.com/AlexaDeWit/Saerskriven/pull/130))
- **nix:** drop inherited no-color setting ([#230](https://github.com/AlexaDeWit/Saerskriven/pull/230))
- **studio:** preserve refused drafts when closing the panel ([#224](https://github.com/AlexaDeWit/Saerskriven/pull/224))
- **studio:** keep trust boundaries behind flows ([#248](https://github.com/AlexaDeWit/Saerskriven/pull/248))
- **studio:** stabilize the initial loading state ([#252](https://github.com/AlexaDeWit/Saerskriven/pull/252))
- **studio:** keep file ownership consistent across operations ([#250](https://github.com/AlexaDeWit/Saerskriven/pull/250))
- **studio:** replace the Nx favicon ([#255](https://github.com/AlexaDeWit/Saerskriven/pull/255))
- **studio:** improve canvas interactions ([#262](https://github.com/AlexaDeWit/Saerskriven/pull/262))
- **studio:** resize elements from every side ([#261](https://github.com/AlexaDeWit/Saerskriven/pull/261))
- **studio:** ask before opening over changes ([#265](https://github.com/AlexaDeWit/Saerskriven/pull/265))
- **test:** constrain Vitest project discovery ([#235](https://github.com/AlexaDeWit/Saerskriven/pull/235))

### ⚠️ Breaking Changes

- rename project to Saerskriven ([#227](https://github.com/AlexaDeWit/Saerskriven/pull/227))
  The CLI, package scope, format name, environment variables, release files, and owned paths now use Saerskriven.

### ❤️ Thank You

- Alexandra de Wit @AlexaDeWit
