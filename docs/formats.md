# What each format keeps

Saerskriven YAML is Saerskriven's own format and the only complete one:
everything the model holds has a place in it, so a model saved in it opens
again as it was ([the format](saerskriven-yaml.md)). Every other format is
best effort. Threat Dragon v2 JSON is read and written, and a save to it
reports what it does not keep, but for a rounded coordinate and a
mitigation's id (notes 6 and 20). OTM and TM-BOM are read only: reading one
converts it into a new Saerskriven model and names what the conversion did
not carry ([OTM and TM-BOM](studio.md#otm-and-tm-bom)).
Keep a model you edit in Saerskriven YAML, and treat the other formats as a
way in or a way out.

The table says what a file of each format holds of each part of the model. A
Threat Dragon cell is what a save to Threat Dragon writes and reading that
file back gives the model. OTM and TM-BOM are read only, so their cells are
what reading a file of that format gives the model.

- **Kept**: as the model holds it.
- **Approx.**: kept in another form, which the note says.
- **Dropped**: not kept.
- **n/a**: the format has nothing of the kind.

Whatever is approximate or dropped is reported, as it happens, by the studio's
Save and Open, by `saer convert` and `saer validate`, and by the MCP tools,
except where a note says otherwise. The studio, `saer convert`, `saer validate`,
`saer_new` and `saer_change` group what they report by kind, each
kind with its count. The studio opens a kind to its records, `--report full`
on `saer convert` and `saer validate` and `saer_change` with `report` `full`
name every one, and the `divergences` report of `saer_report` lists them for a
file `saer_new` imports.

Each codec declares the same table in code, and a test checks this one
against those declarations cell by cell, and Threat Dragon's against what its
write reports ([capabilities](../packages/formats/README.md#capabilities)).
The studio and the tools act on those declarations. While a Threat Dragon
file is open, the studio leaves off the controls that would make what the
file does not keep as designed, and offers to convert it
([Files](studio.md#files)). `saer_change` refuses a batch that makes a Threat
Dragon file hold one of them, naming `saer_new` `import`, which converts the
file beside itself ([Writing](mcp.md#writing)).

| Part of the model                         | Saerskriven YAML | Threat Dragon | OTM          | TM-BOM       |
| ----------------------------------------- | ---------------- | ------------- | ------------ | ------------ |
| Elements and flows                        | Kept             | Kept          | Approx. (1)  | Kept         |
| Security facts                            | Kept             | Kept          | Dropped (2)  | Approx. (3)  |
| Note names, scope of notes and boundaries | Kept             | Dropped       | n/a          | n/a          |
| Diagrams                                  | Kept             | Approx. (4)   | Kept         | Approx. (5)  |
| Positions                                 | Kept             | Approx. (6)   | Kept (7)     | n/a (5)      |
| Waypoints                                 | Kept             | Kept          | n/a (7)      | n/a (5)      |
| Sizes under 10                            | Kept             | Approx. (8)   | Kept         | n/a          |
| Pinned sides of flow ends                 | Kept             | Kept          | n/a          | n/a          |
| Elements on several diagrams              | Kept             | Approx. (9)   | Kept         | n/a          |
| Flow ends drawn away                      | Kept             | Approx. (10)  | Kept (11)    | n/a          |
| Relationships to other diagrams' elements | Kept             | Dropped       | n/a          | n/a          |
| Accents                                   | Kept             | Dropped (12)  | n/a          | n/a          |
| Threats                                   | Kept             | Approx. (13)  | Approx. (14) | Approx. (15) |
| Threats on trust boundaries or notes      | Kept             | Dropped (16)  | n/a          | n/a          |
| Threats on the whole model or on nothing  | Kept             | Dropped (17)  | Kept (18)    | Kept (19)    |
| Mitigation records                        | Kept             | Approx. (20)  | Approx. (21) | Approx. (22) |
| Assumptions                               | Kept             | Dropped       | n/a          | Kept (23)    |
| Links                                     | Kept             | Dropped (24)  | n/a          | n/a          |
| Tags                                      | Kept             | Dropped       | Kept (25)    | n/a          |
| Model metadata                            | Kept             | Kept          | Kept         | Kept         |
| Keys this release does not declare        | Dropped (26)     | Dropped (26)  | Dropped      | Dropped      |
| The format's fields the model lacks       | n/a              | Kept (27)     | Approx. (28) | Approx. (28) |

1. Components become processes, with their OTM type in the description.
2. A component's or a trust zone's `parent`, which says what holds it, is not
   kept. OTM has no other security facts.
3. A flow's encryption and sensitivity become text in its description, and
   trust zone membership is drawn rather than listed in `containedElements`.
4. Threat Dragon numbers its diagrams, so a diagram whose id is not a whole
   number is written under the next free number. Its title is kept.
5. TM-BOM holds no layout. Saerskriven draws one diagram, grouped by trust
   zone, and the diagram sources a file embeds are not kept.
6. A free flow end and the two ends of a boundary curve are written at the
   nearest whole number, the only kind Threat Dragon takes there. No report
   names this, nor a mitigation's new id (20).
7. Where the file holds no position or size, Saerskriven lays the element out.
   OTM holds no waypoints, so a flow reads with none.
8. Raised to 10 where the element stands, even on a save back to the file it
   was read from.
9. Written as a copy on each diagram, each with the element's name, facts and
   threats, and read back as one element for each copy.
10. Written as a free end where it is drawn, no longer attached to its element.
11. A dataflow end whose component a diagram does not place is drawn away
    beside the end the diagram does place.
12. Named once for the model, with the count of placements holding one: an
    element counts once for each diagram that draws it with an accent.
13. A threat on several elements is written under each and read back as one
    threat. A PLOT4ai category, which Threat Dragon has no label for, reads
    back as a custom category.
14. Severity is undecided and the category unspecified. Each occurrence of a
    threat becomes a threat of its own, and a status the model has no value
    for reads as open, with the OTM status kept in the description.
15. Read as open, with undecided severity and an unspecified category. Risk
    records and threat personas are not kept.
16. The threat is written under its other elements, and a threat on no actor,
    process, store or flow is not written.
17. A threat on the whole model is written under the elements it names, without
    its link to the model, and a threat on no element is not written.
18. OTM has no threat on the whole model. A threat definition no occurrence
    names becomes a threat on no element.
19. A threat naming no component applies to the whole model.
20. Threat Dragon holds one mitigation text for each threat. The records
    linked to a threat are joined into it, and read back as one record with no
    title, implemented on a mitigated threat and proposed on any other. A
    title, a status other than that one, a second record, an empty record, a
    record linked to several threats and a record linked to none are each
    named. A record read back takes the id `<threat id>-mitigation`, a change
    no report names, even for one untitled record whose status matches.
21. Each mitigation a threat occurrence names becomes a record of its own,
    titled with its name. Implemented and verified keep their status, and any
    other reads as proposed, with the OTM status in its text. A mitigation no
    occurrence names becomes a line of the model description.
22. A control becomes a record linked to the threats it names, titled with its
    title. Active reads as implemented and any other status as proposed, with
    the TM-BOM status in its text. A control naming no threat becomes a line
    of the model description, and retired and declined controls are not kept.
23. Each applies to the whole model, since a TM-BOM assumption names no
    threat. Its topics are not kept.
24. Named once for each element, threat and mitigation holding any. An
    assumption's links go with the assumption.
25. On components, dataflows and threats. The project's tags are not kept.
26. A file a later release wrote can hold a key this release does not
    declare. `saer_change`, and `saer convert` rewriting the file in place,
    refuse to drop it unless told to ([Reading](saerskriven-yaml.md#reading)).
27. Kept on a save in the format the model was read from, such as styling,
    ports and an Elevation of Privilege card, since the save merges onto the
    document it read. Only a model opened from another format, or a new one,
    has none to keep.
28. An asset an OTM component or dataflow references becomes text in that
    element's description, and a TM-BOM data set becomes text in the
    description of each store it is placed in, or is dropped where it is
    placed in none. Every other field the model lacks is dropped and named,
    TM-BOM's `trust_boundaries` among them.
