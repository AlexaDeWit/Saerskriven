import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { ChoiceField, type Choice } from './choice-field.js';
import { listboxTimeout } from './ui.fixtures.js';

type Id = 'reads' | 'detection' | 'definition' | 'copy';

const choices: readonly Choice<Id>[] = [
  {
    id: 'reads',
    text: { label: 'Bounded reads', detail: 'Verified, threat 1' },
  },
  { id: 'detection', text: { label: 'Detection is the reads themselves' } },
  {
    id: 'definition',
    text: { label: 'One definition of an open threat', detail: 'Proposed' },
  },
  {
    id: 'copy',
    text: { label: 'Bounded reads', suffix: '(copy)', detail: 'Verified' },
  },
];

const committed = vi.fn<(id: Id) => void>();

function Field() {
  const [value, setValue] = useState<Id | undefined>(undefined);
  return (
    <ChoiceField
      choices={choices}
      label="Existing mitigation"
      onCommit={(id) => {
        committed(id);
        setValue(id);
      }}
      value={value}
    />
  );
}

const trigger = (): HTMLElement =>
  screen.getByRole('button', { name: /^Existing mitigation/u });

const filter = (): HTMLInputElement =>
  screen.getByRole<HTMLInputElement>('textbox', { name: 'Filter' });

const offered = (): (string | null)[] =>
  screen
    .getAllByRole('listitem')
    .map(
      (option) =>
        option.querySelector('[data-option-label]')?.textContent ?? null,
    );

describe(
  'ChoiceField',
  () => {
    beforeEach(() => {
      committed.mockClear();
    });

    it('shows its label until something is chosen, and opens on the first option rather than on the filter', async () => {
      const user = userEvent.setup();
      render(<Field />);
      expect(trigger().textContent).toContain('Existing mitigation');

      await user.tab();
      await user.keyboard('{Enter}');

      const first = screen.getByRole('button', {
        name: 'Bounded reads Verified, threat 1',
      });
      expect(document.activeElement).toBe(first);
      expect(first.dataset['highlighted']).toBe('');
      expect(screen.queryByRole('button', { current: true })).toBeNull();
    });

    it('takes text typed on an option into the filter, commits the option Enter is pressed on, and hands focus back', async () => {
      const user = userEvent.setup();
      render(<Field />);
      await user.tab();
      await user.keyboard('{ArrowDown}definiton');

      expect(filter().value).toBe('definiton');
      expect(offered()).toEqual(['One definition of an open threat']);
      await user.keyboard('{ArrowDown}{Enter}');

      expect(committed).toHaveBeenCalledExactlyOnceWith('definition');
      expect(screen.queryByRole('list')).toBeNull();
      expect(document.activeElement).toBe(trigger());
      expect(trigger().textContent).toContain('One definition');
      expect(trigger().textContent).not.toContain('Proposed');
    });

    it('opens on what is typed on it closed, in the filter', async () => {
      const user = userEvent.setup();
      render(<Field />);
      await user.tab();
      await user.keyboard('defin');

      expect(document.activeElement).toBe(filter());
      expect(filter().value).toBe('defin');
      expect(offered()).toEqual(['One definition of an open threat']);
    });

    it('leaves focus in the filter while the pointer crosses the list, and marks the option under it', async () => {
      const user = userEvent.setup();
      render(<Field />);
      await user.tab();
      await user.keyboard('bounded');
      const [first, second] = screen
        .getAllByRole('listitem')
        .map((item) => within(item).getByRole('button'));

      await user.hover(second);
      expect(document.activeElement).toBe(filter());
      expect(second.dataset['highlighted']).toBe('');
      await user.hover(first);
      expect(second.dataset['highlighted']).toBeUndefined();
      await user.keyboard(' reads');

      expect(filter().value).toBe('bounded reads');
      expect(committed).not.toHaveBeenCalled();
    });

    it('opens again with the whole list, on the option chosen', async () => {
      const user = userEvent.setup();
      render(<Field />);
      await user.tab();
      await user.keyboard('{Enter}copy{ArrowDown}{Enter}{Enter}');

      const chosen = screen.getByRole('button', { current: true });
      expect(document.activeElement).toBe(chosen);
      expect(filter().value).toBe('');
      expect(offered()).toHaveLength(choices.length);
      expect(trigger().querySelector('[data-option-suffix]')?.textContent).toBe(
        '(copy)',
      );
    });

    it('says so where nothing matches, and Escape closes it with nothing chosen', async () => {
      const user = userEvent.setup();
      render(<Field />);
      await user.click(trigger());
      await user.keyboard('zzz');

      expect(screen.queryByRole('list')).toBeNull();
      expect(screen.getByTestId('filter-matches').textContent).not.toBe('');
      await user.keyboard('{Escape}');

      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.activeElement).toBe(trigger());
      expect(committed).not.toHaveBeenCalled();
    });
  },
  listboxTimeout,
);
