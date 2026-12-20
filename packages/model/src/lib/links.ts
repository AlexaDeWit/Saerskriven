import { Result } from 'effect';
import { z } from 'zod';
import { linkLabelRefusedDetail, linkUrlRefusedDetail } from './parse-issue.js';
import { acceptedTextSchema, acceptsEveryCharacter } from './text.js';

/**
 * The bounds a link holds to: a label of at most `labelLength` characters
 * and an address of at most `urlLength`, counted in UTF-16 code units as
 * JavaScript counts a string's length.
 */
export const linkLimits = Object.freeze({ labelLength: 200, urlLength: 2048 });

const authority = /^https?:\/\/([^/?#]*)/iu;

const whiteSpace = /\s/u;

/**
 * Why a link is refused, as a closed set a reader words in its own language.
 * `label-empty` is a label of spaces, tabs or line breaks alone,
 * `label-lines` one that runs over more than one line, `url-not-web` an
 * address that is not an absolute `http` or `https` address, and
 * `url-credentials` one carrying a user name or a password. The `-long`
 * codes pass {@link linkLimits}, and `character-refused` is a character the
 * model's text refuses, in either.
 */
export const linkRefusalSchema = z.enum([
  'label-empty',
  'label-lines',
  'label-long',
  'url-not-web',
  'url-credentials',
  'url-long',
  'character-refused',
]);

/** Why a link is refused. */
export type LinkRefusal = z.infer<typeof linkRefusalSchema>;

/**
 * Whether `label` is one line holding more than white space, the label a
 * link carries.
 */
export function isLinkLabel(label: string): boolean {
  return label.trim() !== '' && !/[\r\n]/u.test(label);
}

/**
 * Whether `url` is an absolute `http` or `https` address, with no white
 * space and no user name or password, which a link carries. Nothing fetches
 * it.
 */
export function isWebAddress(url: string): boolean {
  return webAddressRefusal(url) === undefined;
}

function webAddressRefusal(
  url: string,
): 'url-not-web' | 'url-credentials' | undefined {
  const scheme = authority.exec(url);
  const address = parsed(url);
  if (
    scheme === null ||
    scheme[1] === '' ||
    whiteSpace.test(url) ||
    address === undefined ||
    !['http:', 'https:'].includes(address.protocol)
  ) {
    return 'url-not-web';
  }
  return scheme[1].includes('@') ||
    address.username !== '' ||
    address.password !== ''
    ? 'url-credentials'
    : undefined;
}

/** The first reason {@link linkSchema} refuses `link` for, or undefined for a link it accepts. */
export function linkRefusal(link: {
  readonly label: string;
  readonly url: string;
}): LinkRefusal | undefined {
  if (!acceptsEveryCharacter(link.label) || !acceptsEveryCharacter(link.url)) {
    return 'character-refused';
  }
  if (link.label.trim() === '') {
    return 'label-empty';
  }
  if (!isLinkLabel(link.label)) {
    return 'label-lines';
  }
  if (link.label.length > linkLimits.labelLength) {
    return 'label-long';
  }
  if (link.url.length > linkLimits.urlLength) {
    return 'url-long';
  }
  return webAddressRefusal(link.url);
}

/**
 * One link a record holds to something outside the model, such as a source
 * file, a ticket or a design page: a one-line label and an absolute `http`
 * or `https` address with no user name or password. Nothing in Saerskriven
 * fetches it.
 */
export const linkSchema = z.object({
  label: acceptedTextSchema
    .max(linkLimits.labelLength)
    .refine(isLinkLabel, { params: linkLabelRefusedDetail }),
  url: acceptedTextSchema
    .max(linkLimits.urlLength)
    .refine(isWebAddress, { params: linkUrlRefusedDetail }),
});

/** One link. */
export type Link = z.infer<typeof linkSchema>;

/**
 * The links an element, a threat, a mitigation or an assumption holds, in
 * the order they were added. Absent and empty both mean none.
 */
export const linksSchema = z.array(linkSchema).optional();

/** The links `record` holds, an empty list where it holds none. */
export function linksOf(record: {
  readonly links?: readonly Link[] | undefined;
}): readonly Link[] {
  return record.links ?? [];
}

/**
 * `record` holding `links` in place of the ones it held, its `links` left
 * undefined where the list is empty, which every reader takes as none.
 */
export function withLinks<
  Held extends { readonly links?: readonly Link[] | undefined },
>(record: Held, links: readonly Link[]): Held {
  return { ...record, links: links.length === 0 ? undefined : [...links] };
}

/** Whether two lists hold the same links in the same order. */
export function sameLinks(
  first: readonly Link[],
  second: readonly Link[],
): boolean {
  return (
    first.length === second.length &&
    first.every(
      (link, index) =>
        link.label === second[index]?.label && link.url === second[index].url,
    )
  );
}

/**
 * The host a link's address names, such as `example.com:8080`, which a
 * reader shows beside the label so the label cannot hide where the link
 * goes. An address {@link isWebAddress} refuses has none.
 */
export function linkHost(url: string): string {
  return isWebAddress(url) ? (parsed(url)?.host ?? '') : '';
}

function parsed(url: string): URL | undefined {
  return Result.getOrUndefined(Result.try(() => new URL(url)));
}
