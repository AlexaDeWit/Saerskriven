import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { ChoicesField, type Choice } from './choice-field.js';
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

const toggled = vi.fn<(id: Id) => void>();

function Field({ offers = choices }: { readonly offers?: typeof choices }) {
  const [chosen, setChosen] = useState<ReadonlySet<Id>>(() => new Set());
  return (
    <ChoicesField
      choices={offers}
      chosen={chosen}
      label="Existing mitigation"
      none="Nothing to choose."
      onToggle={(id) => {
        toggled(id);
        setChosen(
          chosen.has(id)
            ? new Set([...chosen].filter((held) => held !== id))
            : new Set([...chosen, id]),
        );
      }}
      shown={`${String(chosen.size)} chosen`}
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
  'ChoicesField',
  () => {
    beforeEach(() => {
      toggled.mockClear();
    });

    it('names what it chooses before what it shows, and opens on the first option rather than on the filter', async () => {
      const user = userEvent.setup();
      render(<Field />);
      expect(trigger().textContent).toContain('0 chosen');

      await user.tab();
      await user.keyboard('{Enter}');

      const first = screen.getByRole('button', {
        name: 'Bounded reads Verified, threat 1',
      });
      expect(document.activeElement).toBe(first);
      expect(first.dataset['highlighted']).toBe('');
      expect(screen.queryByRole('button', { pressed: true })).toBeNull();
    });

    it('takes text typed on an option into the filter, puts in the option Enter is pressed on, and hands focus back on Escape', async () => {
      const user = userEvent.setup();
      render(<Field />);
      await user.tab();
      await user.keyboard('{ArrowDown}definiton');

      expect(filter().value).toBe('definiton');
      expect(offered()).toEqual(['One definition of an open threat']);
      await user.keyboard('{ArrowDown}{Enter}');

      expect(toggled).toHaveBeenCalledExactlyOnceWith('definition');
      expect(document.activeElement).toBe(
        screen.getByRole('button', { pressed: true }),
      );
      await user.keyboard('{Enter}');
      expect(toggled).toHaveBeenCalledTimes(2);
      expect(screen.queryByRole('button', { pressed: true })).toBeNull();
      await user.keyboard('{Escape}');

      expect(screen.queryByRole('list')).toBeNull();
      expect(document.activeElement).toBe(trigger());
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
      expect(toggled).not.toHaveBeenCalled();
    });

    it('opens again with the whole list, on the option chosen', async () => {
      const user = userEvent.setup();
      render(<Field />);
      await user.tab();
      await user.keyboard('{Enter}copy{ArrowDown}{Enter}{Escape}{Enter}');

      expect(document.activeElement).toBe(
        screen.getByRole('button', { pressed: true }),
      );
      expect(filter().value).toBe('');
      expect(offered()).toHaveLength(choices.length);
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
      expect(toggled).not.toHaveBeenCalled();
    });

    it('says so where there is nothing to choose, and closes on Escape', async () => {
      const user = userEvent.setup();
      render(<Field offers={[]} />);
      await user.tab();
      await user.keyboard('{Enter}');

      const list = screen.getByRole('dialog');
      expect(list.textContent).toBe('Nothing to choose.');
      expect(document.activeElement).toBe(list);
      await user.keyboard('{Escape}');

      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.activeElement).toBe(trigger());
    });
  },
  listboxTimeout,
);
