import type { Threat } from '@saerskriven/model';
import { softHyphen } from '@saerskriven/model/fixtures';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { Accordion } from 'radix-ui';
import { recordedModel, sampleThreat } from '../store/store.fixtures.js';
import { noop, textbox } from '../ui/ui.fixtures.js';
import { marked } from './marked.js';
import { ThreatEditor, type ThreatEditorProps } from './threat-editor.js';

/**
 * Panel editor timeout above the 10 s root ceiling in `vitest.shared.mts`.
 * Under host load average 37 to 55, userEvent-driven specs took up to 9.1 s.
 * The slowest test varied, so the timeout applies to each editor suite.
 */
export const editorTimeout = 30_000;

/** Chooses an exact visible label through the shared listbox control. */
export const chooseFrom = async (
  field: string,
  option: string,
): Promise<void> => {
  const user = userEvent.setup();
  await user.click(screen.getByRole('combobox', { name: field }));
  await user.click(
    within(screen.getByRole('listbox')).getByText(option, {
      selector: '[data-option-label]',
      exact: true,
    }),
  );
};

/** What the list an Existing field has open offers, in order. */
export const existingOptions = (): HTMLElement[] =>
  within(screen.getByRole('dialog')).getAllByRole('button');

/** Chooses an exact visible label from the filtered list an Existing field opens. */
export const chooseExisting = async (
  field: string,
  option: string,
): Promise<void> => {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: field }));
  await user.click(
    within(screen.getByRole('list', { name: field })).getByText(option, {
      selector: '[data-option-label]',
      exact: true,
    }),
  );
};

/** Text containing a character the model refuses. */
export const refusedProse: string = `Pasted${softHyphen}prose`;

/** Finds the field that retains the refused prose. */
export const refusedDraft = (): HTMLElement =>
  screen.getByDisplayValue(refusedProse);

/** Types refused prose into Description without committing it. */
export const typeRefusedProse = async (
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> => {
  await user.click(textbox('Description'));
  await user.keyboard(refusedProse);
};

/**
 * Lists threat ids in display order, using panel items or register rows.
 */
export const listedThreats = (
  root: HTMLElement,
  marker: 'threatItem' | 'registerRow' = 'threatItem',
): readonly (string | undefined)[] =>
  [...root.querySelectorAll<HTMLElement>(marked[marker])].map(
    (item) => item.dataset[marker],
  );

/**
 * Finds a record's unnamed group by its toggle or a new row's first field.
 */
export const recordRow = (
  named: string,
  role: 'button' | 'textbox' = 'button',
): HTMLElement => {
  const control = screen.getByRole(role, { name: named });
  return screen.getByRole('group', {
    name: (name, group) => name === '' && group.contains(control),
  });
};

/**
 * Finds a recorded threat, falling back to the first, with an optional status.
 */
export const recordedThreat = (
  id: Threat['id'],
  status?: Threat['status'],
): Threat => {
  const threat =
    recordedModel.threats.find((held) => held.id === id) ??
    recordedModel.threats[0];
  return { ...threat, status: status ?? threat.status };
};

/**
 * Renders the sample threat in its accordion, open by default, with inert handlers.
 */
export const showThreatEditor = (
  overrides: Partial<ThreatEditorProps> = {},
  expanded = true,
): void => {
  const props: ThreatEditorProps = {
    threat: sampleThreat,
    on: sampleThreat.elements[0],
    focus: undefined,
    held: undefined,
    onChange: noop,
    onCommit: noop,
    onRefusal: noop,
    onAttach: noop,
    onDetach: noop,
    onModelLink: noop,
    onDelete: noop,
    onFocused: noop,
    ...overrides,
  };
  render(
    createElement(
      Accordion.Root,
      {
        collapsible: true,
        defaultValue: expanded ? props.threat.id : '',
        type: 'single',
      },
      createElement(ThreatEditor, props),
    ),
  );
};

/** Opens the field the open threat's row of words adds a record with, and writes a new one. */
export const writeRecord = async (
  noun: 'mitigation' | 'assumption',
  text: string,
): Promise<void> => {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: `Add ${noun}` }));
  await user.keyboard(`${text}{Enter}`);
};

/** Opens the same field and picks a record the model holds by its exact visible label. */
export const linkRecord = async (
  noun: 'mitigation' | 'assumption',
  label: string,
): Promise<void> => {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: `Add ${noun}` }));
  await user.click(
    within(foundRecords()).getByText(label, {
      selector: '[data-option-label]',
      exact: true,
    }),
  );
};

/** The records the open field finds in the model. */
export const foundRecords = (): HTMLElement =>
  screen.getByRole('list', { name: 'Already in this model' });

/** Puts the open threat on something its list names, or takes it off. */
export const toggleAttachment = async (place: string): Promise<void> => {
  const user = userEvent.setup();
  if (screen.queryByRole('dialog') === null) {
    await user.click(attachments());
  }
  await user.click(
    within(screen.getByRole('list', { name: 'Attached elements' })).getByText(
      place,
      { selector: '[data-option-label]', exact: true },
    ),
  );
};

/** The line that names what the open threat is on. */
export const attachments = (): HTMLElement =>
  screen.getByRole('button', { name: /^Attached elements/u });

/** Chooses an item of the open threat's own menu. */
export const chooseThreatAction = async (name: string): Promise<void> => {
  const user = userEvent.setup();
  await user.click(
    screen.getByRole('button', { name: /^Actions for threat \d+$/u }),
  );
  await user.click(await screen.findByRole('menuitem', { name }));
};

/** Chooses an item of the menu beside the panel's heading. */
export const chooseAction = async (
  user: ReturnType<typeof userEvent.setup>,
  name: string,
): Promise<void> => {
  await user.click(
    screen.getByRole('button', { name: /^Actions for (?!threat \d)/u }),
  );
  await user.click(await screen.findByRole('menuitem', { name }));
};
