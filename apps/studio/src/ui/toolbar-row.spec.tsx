import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useToolbarRow } from './toolbar-row.js';

type Shown = {
  readonly inactive?: readonly string[];
  readonly pressed?: string;
  readonly onFocusLost?: () => void;
};

const names = ['One', 'Two', 'Three', 'Four'];

function Row({ inactive = [], pressed, onFocusLost = () => undefined }: Shown) {
  const row = useToolbarRow(onFocusLost);
  return (
    <>
      <button type="button">Before</button>
      <div aria-label="Row" ref={row} role="toolbar">
        {names.map((name) => (
          <button
            aria-pressed={pressed === undefined ? undefined : pressed === name}
            disabled={inactive.includes(name)}
            key={name}
            type="button"
          >
            {name}
          </button>
        ))}
      </div>
      <button type="button">After</button>
    </>
  );
}

const button = (name: string): HTMLElement =>
  screen.getByRole('button', { name });

describe('useToolbarRow', () => {
  it('is one Tab stop, its pressed button before any other', async () => {
    const user = userEvent.setup();
    render(<Row pressed="Three" />);
    button('Before').focus();

    await user.tab();
    expect(document.activeElement).toBe(button('Three'));
    await user.tab();
    expect(document.activeElement).toBe(button('After'));
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(button('Three'));
  });

  it('offers its first active button where none is pressed', async () => {
    const user = userEvent.setup();
    render(<Row inactive={['One']} />);
    button('Before').focus();

    await user.tab();

    expect(document.activeElement).toBe(button('Two'));
  });

  it('moves between active buttons with the arrow keys, Home and End, and stops at its ends', async () => {
    const user = userEvent.setup();
    render(<Row inactive={['Three']} />);
    button('One').focus();

    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(button('Two'));
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(button('Four'));
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(button('Four'));
    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(button('One'));
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(button('One'));
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(button('Four'));
  });

  it('keeps the button last focused as its Tab stop', async () => {
    const user = userEvent.setup();
    render(<Row pressed="One" />);
    button('One').focus();
    await user.keyboard('{ArrowRight}');
    button('After').focus();

    await user.tab({ shift: true });

    expect(document.activeElement).toBe(button('Two'));
  });

  it('keeps an arrow key it handles from the rest of the page', () => {
    const seen: boolean[] = [];
    const listener = (event: KeyboardEvent): void => {
      seen.push(event.defaultPrevented);
    };
    document.addEventListener('keydown', listener);
    render(<Row />);
    button('One').focus();

    button('One').dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        bubbles: true,
        cancelable: true,
      }),
    );
    document.removeEventListener('keydown', listener);

    expect(seen).toEqual([true]);
  });

  it('leaves an arrow key with a modifier to the rest of the page', () => {
    const seen: boolean[] = [];
    const listener = (event: KeyboardEvent): void => {
      seen.push(event.defaultPrevented);
    };
    document.addEventListener('keydown', listener);
    render(<Row />);
    button('One').focus();

    button('One').dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        shiftKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    document.removeEventListener('keydown', listener);

    expect(seen).toEqual([false]);
    expect(document.activeElement).toBe(button('One'));
  });

  it('offers no Tab stop while no button is active', async () => {
    const user = userEvent.setup();
    render(<Row inactive={names} />);
    button('Before').focus();

    await user.tab();

    expect(document.activeElement).toBe(button('After'));
  });

  it('hands focus on when the button that holds it goes inactive, and not otherwise', () => {
    const lost = vi.fn<() => void>();
    const { rerender } = render(<Row onFocusLost={lost} />);
    button('Two').focus();

    rerender(<Row inactive={['One']} onFocusLost={lost} />);
    expect(lost).not.toHaveBeenCalled();

    rerender(<Row inactive={['One', 'Two']} onFocusLost={lost} />);
    expect(lost).toHaveBeenCalledOnce();
  });
});
