import { z } from 'zod';
import type { Element } from './elements.js';
import { tagRefusedDetail, tagRepeatedDetail } from './parse-issue.js';
import { acceptedTextSchema, acceptsEveryCharacter } from './text.js';
import type { Threat } from './threats.js';

/**
 * The bound a tag holds to: at most `length` characters, counted in UTF-16
 * code units as JavaScript counts a string's length.
 */
export const tagLimits = Object.freeze({ length: 64 });

/**
 * Why a tag is refused, as a closed set a reader words in its own language,
 * judged on the tag once its ends are trimmed. `empty` is a tag of spaces,
 * tabs or line breaks alone, `lines` one that runs over more than one line,
 * `long` one past {@link tagLimits}, and `character-refused` one carrying a
 * character the model's text refuses.
 */
export const tagRefusalSchema = z.enum([
  'empty',
  'lines',
  'long',
  'character-refused',
]);

/** Why a tag is refused. */
export type TagRefusal = z.infer<typeof tagRefusalSchema>;

/**
 * Whether `tag` is a tag as a record holds it: one line of at most
 * {@link tagLimits} characters holding text, with no space at either end.
 */
export function isTag(tag: string): boolean {
  return tag === tag.trim() && tagRefusal(tag) === undefined;
}

/**
 * The first reason a tag is refused once its ends are trimmed, as
 * {@link normalizedTags} trims it, or undefined for one a record can hold.
 */
export function tagRefusal(given: string): TagRefusal | undefined {
  const tag = given.trim();
  if (!acceptsEveryCharacter(tag)) {
    return 'character-refused';
  }
  if (tag === '') {
    return 'empty';
  }
  if (/[\r\n]/u.test(tag)) {
    return 'lines';
  }
  return tag.length > tagLimits.length ? 'long' : undefined;
}

/**
 * One tag an element or a threat carries, such as the release, the team or
 * the part of the system it belongs to: free text, matched exactly, case
 * included. Nothing in the model gives a tag a meaning, so a tag never
 * changes a status, a severity, a flag or coverage.
 */
export const tagSchema = acceptedTextSchema
  .max(tagLimits.length)
  .refine(isTag, { params: tagRefusedDetail });

/**
 * The tags an element or a threat carries, each once, in the order they were
 * added. Absent and empty both mean none.
 */
export const tagsSchema = z
  .array(tagSchema)
  .refine((tags) => new Set(tags).size === tags.length, {
    params: tagRepeatedDetail,
  })
  .optional();

/**
 * Tags as an edit gives them, before {@link normalizedTags} trims them and
 * keeps a tag given twice once: each refused only for what trimming does not
 * mend, the reasons {@link tagRefusal} names.
 */
export const givenTagsSchema = z.array(
  acceptedTextSchema.refine((tag) => tagRefusal(tag) === undefined, {
    params: tagRefusedDetail,
  }),
);

/** The tags `record` carries, an empty list where it carries none. */
export function tagsOf(record: {
  readonly tags?: readonly string[] | undefined;
}): readonly string[] {
  return record.tags ?? [];
}

/**
 * `record` carrying `tags` in place of the ones it carried, its `tags` left
 * undefined where the list is empty, which every reader takes as none.
 */
export function withTags<
  Held extends { readonly tags?: readonly string[] | undefined },
>(record: Held, tags: readonly string[]): Held {
  return { ...record, tags: tags.length === 0 ? undefined : [...tags] };
}

/**
 * `given` as a record holds it: each tag with its ends trimmed, and a tag
 * given twice kept once, at its first place. A tag {@link tagRefusal}
 * refuses stays, for the schema to refuse.
 */
export function normalizedTags(given: readonly string[]): string[] {
  return [...new Set(given.map((tag) => tag.trim()))];
}

/** Whether two lists hold the same tags in the same order. */
export function sameTags(
  first: readonly string[],
  second: readonly string[],
): boolean {
  return (
    first.length === second.length &&
    first.every((tag, index) => tag === second[index])
  );
}

/**
 * Every tag the model's elements and threats carry, once each, in code unit
 * order, such as a reader offers when a tag is added or a filter chosen.
 */
export function modelTags(model: {
  readonly elements: readonly Pick<Element, 'tags'>[];
  readonly threats: readonly Pick<Threat, 'tags'>[];
}): string[] {
  const held = [
    ...new Set(
      [...model.elements, ...model.threats].flatMap((record) => tagsOf(record)),
    ),
  ];
  held.sort(inCodeUnitOrder);
  return held;
}

/**
 * The threats of `threats` that carry `tag` or name an element that carries
 * it, in the order given: the threats a filter by tag keeps. `elements` is
 * the model's.
 */
export function taggedThreats<Held extends Pick<Threat, 'tags' | 'elements'>>(
  threats: readonly Held[],
  elements: readonly Pick<Element, 'id' | 'tags'>[],
  tag: string,
): Held[] {
  const tagged = new Set(
    elements
      .filter((element) => tagsOf(element).includes(tag))
      .map((element) => element.id),
  );
  return threats.filter(
    (threat) =>
      tagsOf(threat).includes(tag) ||
      threat.elements.some((id) => tagged.has(id)),
  );
}

function inCodeUnitOrder(one: string, other: string): number {
  if (one === other) {
    return 0;
  }
  return one < other ? -1 : 1;
}
