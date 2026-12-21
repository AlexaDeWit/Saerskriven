import { Result } from 'effect';
import { recordingClipboard } from './canvas/canvas.fixtures.js';
import { writeClipboard } from './system-clipboard.js';

describe('the system clipboard', () => {
  it('writes the text it is given', async () => {
    const clipboard = recordingClipboard();

    expect(await writeClipboard('https://example.com/model.yaml')).toEqual(
      Result.succeed(undefined),
    );
    expect(clipboard.text()).toBe('https://example.com/model.yaml');
  });

  it('answers the text the browser refused the write with', async () => {
    const clipboard = recordingClipboard();
    clipboard.writeText.mockRejectedValueOnce(
      new Error('Clipboard write was blocked due to lack of user activation.'),
    );

    expect(await writeClipboard('model')).toEqual(
      Result.fail(
        'Clipboard write was blocked due to lack of user activation.',
      ),
    );
  });
});
