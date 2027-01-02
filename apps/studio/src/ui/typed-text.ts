const drafts = new Set<() => void>();

const unadded = new Set<() => boolean>();

let typed: EventTarget | undefined;

/** Lends a mounted field's commit to {@link commitTypedText}, and returns the removal. */
export function holdDraft(commit: () => void): () => void {
  drafts.add(commit);
  return () => {
    drafts.delete(commit);
  };
}

/**
 * Commits what is typed in a field that has not been left, as leaving it
 * would, with focus still there. Text the model refuses stays in its field.
 * For what reads the model while a person may still be typing: a save, the tab
 * closing, and the question Open and New model ask.
 */
export function commitTypedText(): void {
  const held = [...drafts];
  for (const commit of held) {
    commit();
  }
}

/**
 * Lends a check for text no commit puts in the model, typed to be added and not
 * added yet or refused by the model, to {@link holdsUnaddedText}, and returns the removal.
 */
export function holdUnadded(holds: () => boolean): () => void {
  unadded.add(holds);
  return () => {
    unadded.delete(holds);
  };
}

/** Whether a field holds text that was typed to be added and is not, or that the model refuses. */
export function holdsUnaddedText(): boolean {
  return [...unadded].some((holds) => holds());
}

/** Notes that `field` was typed in, until focus leaves it or {@link forgetTyping}. */
export function noteTyping(field: EventTarget | null): void {
  typed = field ?? undefined;
}

/** Forgets the typing once what was typed is in the model, or focus has left the field. */
export function forgetTyping(): void {
  typed = undefined;
}

/** Whether `field` holds typing the browser can still take back, which the model has not heard of. */
export function typedIn(field: EventTarget | null): boolean {
  return field !== null && field === typed;
}
