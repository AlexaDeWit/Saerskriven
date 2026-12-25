import {
  act,
  isInaccessible,
  render,
  screen,
  within,
} from '@testing-library/react';
import {
  announce,
  announceDrawn,
  resetAnnouncements,
} from './announcements.js';
import { CanvasAnnouncement } from './canvas-announcement.js';

const said = () => 'An edit completed.';

const region = (): HTMLElement => screen.getByRole('status');

const drawnLine = (): HTMLElement | null => screen.queryByTestId('canvas-line');

describe('CanvasAnnouncement', () => {
  beforeEach(() => {
    resetAnnouncements();
    render(<CanvasAnnouncement />);
  });

  it('announces activity without drawing a status line', () => {
    act(() => {
      announce(said);
    });

    expect(region().textContent).toBe(said());
    expect(isInaccessible(within(region()).getByText(said()))).toBe(false);
    expect(drawnLine()).toBeNull();
  });

  it('draws the line of a refusal outside the status region, so a screen reader hears it once', () => {
    act(() => {
      announceDrawn(said, () => 'Nothing happened.');
    });

    expect(region().textContent).toBe(said());
    const line = drawnLine();
    expect(line?.textContent).toBe('Nothing happened.');
    expect(line !== null && isInaccessible(line)).toBe(true);
    expect(region().contains(line)).toBe(false);
  });

  it('takes the line away at the next announcement', () => {
    act(() => {
      announceDrawn(said);
    });
    act(() => {
      announce(() => 'A later edit.');
    });

    expect(region().textContent).toBe('A later edit.');
    expect(drawnLine()).toBeNull();
  });

  it('replaces the text node of an announcement said again in the same words', () => {
    act(() => {
      announce(said);
    });
    const first = region().firstChild;
    act(() => {
      announce(said);
    });

    expect(region().firstChild).not.toBe(first);
    expect(region().textContent).toBe(said());
  });
});
