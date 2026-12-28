const drafts = new Set<() => void>();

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
 * For what reads the model while a person may still be typing: a save, and
 * the tab closing.
 */
export function commitTypedText(): void {
  const held = [...drafts];
  for (const commit of held) {
    commit();
  }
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
