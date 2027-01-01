import { PlusIcon } from '@radix-ui/react-icons';
import {
  firstRefusedCharacter,
  isWebAddress,
  linkHost,
  linkLimits,
  linkRefusal,
  type Link,
  type LinkRefusal,
} from '@saerskriven/model';
import {
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { announce } from '../canvas/announcements.js';
import { NotKept } from '../files/not-kept.js';
import { useTranslator } from '../messages/locale.js';
import type { Speaker } from '../messages/said.js';
import fieldLabel from '../ui/field-label.module.css';
import { holdUnadded } from '../ui/typed-text.js';
import styles from './links-group.module.css';
import recordStyles from './threat-panel.module.css';
import { ownKeys, type Adding, type Unadded } from './adding.js';

type Editing = { readonly at: number; readonly link: Link } | 'new';

type Draft = { readonly label: string; readonly url: string };

type Focus =
  | { readonly kind: 'add' }
  | { readonly kind: 'edit'; readonly index: number }
  | { readonly kind: 'removed'; readonly index: number }
  | { readonly kind: 'field'; readonly field: 'label' | 'url' };

/**
 * The links an element or a record holds to pages outside the model, under
 * its description: each its label and the host its address goes to, opening
 * in a new tab, with Edit and Remove beside it, and Add link after them. A
 * link is edited in place, in a label field and an address field, and Save
 * commits the whole list once, so each add, edit and removal is one undo
 * step. The fields stay with that link when the list changes around it, and go
 * where it is gone. A link the model refuses stays in its fields with the reason under
 * them. A group that `adds` nothing, while the open file's format
 * keeps no links, shows the links held with Remove alone, and in place of
 * Add link the line saying why with Convert beside it, so it can clear what
 * the file does not keep and make no more; a removal hands focus to the
 * next Remove, or the one before, or Convert. Nothing here fetches a link.
 * With `adding`, Add link is elsewhere, and the group is left off while it
 * is empty and no link is being written. A link left unsaved in its fields is
 * there again when the group next mounts, with focus left where it is.
 */
export function LinksGroup({
  links,
  adds = true,
  adding,
  onCommit,
}: {
  readonly links: readonly Link[];
  readonly adds?: boolean;
  readonly adding?: Adding;
  readonly onCommit: (links: readonly Link[]) => void;
}) {
  const { t } = useTranslator();
  const group = useRef<HTMLFieldSetElement>(null);
  const focus = useRef<Focus | undefined>(undefined);
  const [editing, setEditing] = useState<Editing | undefined>(undefined);
  const edited =
    typeof editing === 'object'
      ? sameLink(links[editing.at], editing.link)
        ? editing.at
        : links.findIndex((link) => sameLink(link, editing.link))
      : -1;
  if (typeof editing === 'object' && edited < 0) {
    setEditing(undefined);
  }

  const formShown = useRef(false);
  useEffect(() => {
    const lost =
      formShown.current &&
      edited < 0 &&
      document.activeElement === document.body;
    formShown.current = edited >= 0;
    const request: Focus | undefined =
      focus.current ?? (lost ? { kind: 'add' } : undefined);
    focus.current = undefined;
    if (request === undefined) {
      return;
    }
    const control = focusIn(group.current, request);
    if (control) {
      control.focus();
    } else {
      adding?.home();
    }
  });

  const writing = adding?.open === true;
  const resumed = useRef(adding?.unadded !== undefined);
  useEffect(() => {
    if (!writing) {
      resumed.current = false;
    } else if (!resumed.current) {
      group.current
        ?.querySelector<HTMLElement>(
          '[data-link-form="new"] [data-link-field="label"]',
        )
        ?.focus();
    }
  }, [writing]);

  const close = (next: Focus): void => {
    focus.current = next;
    setEditing(undefined);
  };
  const closeNew = (): void => {
    if (adding === undefined) {
      close({ kind: 'add' });
    } else {
      adding.onClose();
      adding.home();
    }
  };
  const saveNew = (link: Link): void => {
    onCommit([...links, link]);
    closeNew();
  };
  const saveEdited = (at: number, link: Link): void => {
    if (!sameLink(links[at], link)) {
      onCommit(links.map((kept, index) => (index === at ? link : kept)));
    }
    close({ kind: 'edit', index: at });
  };
  const remove = (index: number, link: Link): void => {
    onCommit(links.filter((_, kept) => kept !== index));
    announce((speak) => speak('panel.link-removed', { label: link.label }));
    close(adds ? { kind: 'add' } : { kind: 'removed', index });
  };

  if (adding !== undefined && adds && !writing && links.length === 0) {
    return null;
  }

  return (
    <fieldset className={recordStyles.records} data-links-group="" ref={group}>
      <legend>
        {t('panel.links')}{' '}
        {links.length > 0 && (
          <span className={recordStyles.count}>{links.length}</span>
        )}
      </legend>
      {links.length > 0 && (
        <ul className={styles.list}>
          {links.map((link, index) =>
            edited === index ? (
              <li key="editing">
                <LinkForm
                  held={link}
                  onCancel={() => {
                    close({ kind: 'edit', index });
                  }}
                  onSave={(saved) => {
                    saveEdited(index, saved);
                  }}
                />
              </li>
            ) : (
              <li
                className={styles.row}
                data-link-row={index}
                key={`${String(index)}-${link.url}`}
              >
                <LinkAnchor link={link} />
                <span className={styles.actions}>
                  {adds && (
                    <button
                      aria-label={t('panel.edit-link', { label: link.label })}
                      className={recordStyles.unlink}
                      data-edit-link=""
                      onClick={() => {
                        focus.current = { kind: 'field', field: 'label' };
                        setEditing({ at: index, link });
                      }}
                      type="button"
                    >
                      {t('panel.edit')}
                    </button>
                  )}
                  <button
                    aria-label={t('panel.remove-link', { label: link.label })}
                    className={recordStyles.unlink}
                    data-remove-link=""
                    onClick={() => {
                      remove(index, link);
                    }}
                    type="button"
                  >
                    {t('panel.remove')}
                  </button>
                </span>
              </li>
            ),
          )}
        </ul>
      )}
      {!adds ? (
        <NotKept features={['links']} />
      ) : editing === 'new' || writing ? (
        <LinkForm
          held={undefined}
          onCancel={closeNew}
          onSave={saveNew}
          onUnadded={adding?.onUnadded}
          unadded={adding?.unadded}
        />
      ) : (
        adding === undefined && (
          <div className={recordStyles.addLink}>
            <button
              className={recordStyles.recordAction}
              data-add-link=""
              onClick={() => {
                focus.current = { kind: 'field', field: 'label' };
                setEditing('new');
              }}
              type="button"
            >
              <PlusIcon aria-hidden="true" />
              {t('panel.add-link')}
            </button>
          </div>
        )
      )}
    </fieldset>
  );
}

function sameLink(link: Link | undefined, other: Link): boolean {
  return link?.label === other.label && link.url === other.url;
}

function LinkAnchor({ link }: { readonly link: Link }) {
  const { t } = useTranslator();
  const host = linkHost(link.url);
  if (!isWebAddress(link.url)) {
    return <span className={styles.label}>{link.label}</span>;
  }
  return (
    <a
      aria-label={t('panel.open-link', { label: link.label, host })}
      className={styles.anchor}
      data-link-anchor=""
      href={link.url}
      rel="noopener noreferrer"
      target="_blank"
    >
      <span className={styles.label}>{link.label}</span>{' '}
      <span className={styles.host}>{host}</span>
    </a>
  );
}

function LinkForm({
  held,
  onSave,
  onCancel,
  unadded,
  onUnadded,
}: {
  readonly held: Link | undefined;
  readonly onSave: (link: Link) => void;
  readonly onCancel: () => void;
  readonly unadded?: Unadded | undefined;
  readonly onUnadded?: ((unadded: Unadded) => void) | undefined;
}) {
  const { t } = useTranslator();
  const labelId = useId();
  const urlId = useId();
  const refusalId = useId();
  const form = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<Draft>({
    label: held?.label ?? unadded?.text ?? '',
    url: held?.url ?? unadded?.address ?? '',
  });
  const [refusal, setRefusal] = useState<LinkRefusal | undefined>(undefined);
  const refusedIn = refusal === undefined ? undefined : fieldOf(refusal, draft);

  const holdsTyping = useEffectEvent(
    (): boolean =>
      draft.label !== (held?.label ?? '') || draft.url !== (held?.url ?? ''),
  );
  useEffect(() => holdUnadded(() => holdsTyping()), []);

  const write = (next: Draft): void => {
    setDraft(next);
    onUnadded?.({ text: next.label, address: next.url });
  };
  const submit = (): void => {
    const link = { label: draft.label.trim(), url: draft.url.trim() };
    const refused = linkRefusal(link);
    setRefusal(refused);
    if (refused === undefined) {
      onSave(link);
      return;
    }
    announce((speak) => refusalText(speak, refused));
    form.current
      ?.querySelector<HTMLInputElement>(
        `[data-link-field="${fieldOf(refused, link)}"]`,
      )
      ?.focus();
  };
  const keyed = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submit();
    }
  };
  const fieldProps = (field: 'label' | 'url') => ({
    'aria-describedby': refusedIn === field ? refusalId : undefined,
    'aria-invalid': refusedIn === field,
    className: styles.input,
    'data-link-field': field,
    onKeyDown: keyed,
  });

  return (
    <div
      {...ownKeys(onCancel)}
      className={styles.form}
      data-link-form={held === undefined ? 'new' : 'held'}
      ref={form}
    >
      <label className={styles.field} htmlFor={labelId}>
        <span className={fieldLabel.label}>{t('panel.link-label')}</span>
        <input
          {...fieldProps('label')}
          id={labelId}
          onChange={(event) => {
            write({ ...draft, label: event.target.value });
          }}
          type="text"
          value={draft.label}
        />
      </label>
      <label className={styles.field} htmlFor={urlId}>
        <span className={fieldLabel.label}>{t('panel.link-address')}</span>
        <input
          {...fieldProps('url')}
          autoCapitalize="off"
          autoComplete="off"
          id={urlId}
          inputMode="url"
          onChange={(event) => {
            write({ ...draft, url: event.target.value });
          }}
          spellCheck={false}
          type="text"
          value={draft.url}
        />
      </label>
      {refusal !== undefined && (
        <p className={styles.refusal} id={refusalId}>
          {refusalText(t, refusal)}
        </p>
      )}
      <div className={styles.formActions}>
        <button
          className={recordStyles.recordAction}
          data-save-link=""
          onClick={submit}
          type="button"
        >
          {t('panel.save-link')}
        </button>
        <button
          className={recordStyles.unlink}
          data-cancel-link=""
          onClick={onCancel}
          type="button"
        >
          {t('panel.cancel-link')}
        </button>
      </div>
    </div>
  );
}

function fieldOf(refusal: LinkRefusal, link: Draft): 'label' | 'url' {
  if (refusal === 'character-refused') {
    return firstRefusedCharacter(link.label) === undefined ? 'url' : 'label';
  }
  return refusal.startsWith('label') ? 'label' : 'url';
}

function refusalText(t: Speaker, refusal: LinkRefusal): string {
  switch (refusal) {
    case 'label-empty':
      return t('panel.link-label-empty');
    case 'label-lines':
      return t('panel.link-label-lines');
    case 'label-long':
      return t('panel.link-label-long', { count: linkLimits.labelLength });
    case 'url-not-web':
      return t('panel.link-url-not-web');
    case 'url-credentials':
      return t('panel.link-url-credentials');
    case 'url-long':
      return t('panel.link-url-long', { count: linkLimits.urlLength });
    case 'character-refused':
      return t('panel.link-character-refused');
    default:
      return unworded(refusal);
  }
}

function unworded(_refusal: never): string {
  return '';
}

function focusIn(
  group: HTMLElement | null,
  request: Focus,
): HTMLElement | null | undefined {
  if (request.kind === 'add') {
    return group?.querySelector<HTMLElement>('[data-add-link]');
  }
  if (request.kind === 'field') {
    return group?.querySelector<HTMLElement>(
      `[data-link-field="${request.field}"]`,
    );
  }
  if (request.kind === 'removed') {
    return nextRemove(group, '[data-remove-link]', request.index);
  }
  return (
    group?.querySelector<HTMLElement>(
      `[data-link-row="${String(request.index)}"] [data-edit-link]`,
    ) ?? group?.querySelector<HTMLElement>('[data-add-link]')
  );
}

/**
 * Where focus goes once the entry at `index` is removed from a group that
 * adds nothing: the Remove that took its place, else the one before it, else
 * Convert.
 */
export function nextRemove(
  group: HTMLElement | null,
  removeSelector: string,
  index: number,
): HTMLElement | null | undefined {
  const removes = [
    ...(group?.querySelectorAll<HTMLElement>(removeSelector) ?? []),
  ];
  return (
    removes.at(index) ??
    (index > 0 ? removes.at(index - 1) : undefined) ??
    group?.querySelector<HTMLElement>('[data-convert]')
  );
}
