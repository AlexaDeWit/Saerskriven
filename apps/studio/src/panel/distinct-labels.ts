import { openingWords } from '@saerskriven/model';
import { nameQuoteLength } from '../canvas/names.js';
import { optionName, type OptionText } from '../ui/option-text.js';

type LabelledChoice = {
  readonly id: string;
  readonly label: string;
  readonly unnamed: boolean;
  readonly whole?: string;
};

const wordReach = 20;

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/**
 * Option labels a person can tell apart, each beside the choice it labels
 * and in the order given. A stand-in name or a repeated name carries its id
 * as a suffix, or where the label is the opening of a `whole` text, the words
 * from where that text parts from each one it shares the label with. Where the
 * whole labels still collide after normalization every one takes a numbered
 * prefix.
 */
export function distinctTexts<Choice extends LabelledChoice>(
  choices: readonly Choice[],
): readonly (readonly [Choice, OptionText])[] {
  const partings = choices.map((choice) => partingWords(choice, choices));
  const texts = choices.map(({ id, label, unnamed }, index): OptionText => {
    const alike = choices.filter((other) => other.label === label).length > 1;
    if (!unnamed && !alike) {
      return { label };
    }
    const parting = partings[index];
    const shared = partings.some(
      (other, at) =>
        at !== index && other === parting && choices[at]?.label === label,
    );
    return {
      label,
      suffix: parting === undefined || shared ? `(${id})` : parting,
    };
  });
  const distinct =
    new Set(
      texts.map((text) =>
        optionName(text).normalize('NFC').replace(/\s+/gu, ' ').trim(),
      ),
    ).size === choices.length;
  return choices.map((choice, index) => [
    choice,
    distinct
      ? texts[index]
      : {
          ...texts[index],
          label: `${String(index + 1)}: ${texts[index].label}`,
        },
  ]);
}

/** {@link distinctTexts} by the id of the choice each labels. */
export function distinctLabels(
  choices: readonly LabelledChoice[],
): ReadonlyMap<string, OptionText> {
  return new Map(distinctTexts(choices).map(([{ id }, text]) => [id, text]));
}

function partingWords(
  choice: LabelledChoice,
  choices: readonly LabelledChoice[],
): string | undefined {
  if (choice.whole === undefined) {
    return undefined;
  }
  const others = choices.filter(
    (other) => other !== choice && other.label === choice.label,
  );
  if (others.length === 0) {
    return undefined;
  }
  const own = onOneLine(choice.whole);
  const at = Math.max(
    ...others.map((other) =>
      sharedLength(own, onOneLine(other.whole ?? other.label)),
    ),
  );
  return at === own.length
    ? undefined
    : `…${openingWords(own.slice(partStart(own, at)), nameQuoteLength)}`;
}

function onOneLine(text: string): string {
  return text.replace(/\s+/gu, ' ').trim();
}

function sharedLength(own: string, other: string): number {
  let at = 0;
  while (at < own.length && own[at] === other[at]) {
    at += 1;
  }
  return at;
}

function partStart(text: string, at: number): number {
  const word = text.lastIndexOf(' ', at) + 1;
  if (at - word <= wordReach) {
    return word;
  }
  const near = at - wordReach;
  const cluster = graphemes.segment(text.slice(near)).containing(wordReach);
  return near + (cluster?.index ?? wordReach);
}
