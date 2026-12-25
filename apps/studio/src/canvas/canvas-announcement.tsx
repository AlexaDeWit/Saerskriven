import { LiveRegion } from '../ui/live-region.js';
import { VisuallyHidden } from '../ui/visually-hidden.js';
import { useAnnouncement } from './announcements.js';
import styles from './canvas-announcement.module.css';

/**
 * Says canvas activity to a screen reader, and draws the line of the few
 * refusals that have one. The line is hidden from a screen reader, which has
 * the words from the status region already.
 */
export function CanvasAnnouncement() {
  const { line, message, sequence } = useAnnouncement();
  return (
    <>
      <LiveRegion testId="canvas-announcement">
        {message !== '' && (
          <VisuallyHidden key={sequence}>{message}</VisuallyHidden>
        )}
      </LiveRegion>
      {line !== undefined && (
        <p
          aria-hidden="true"
          className={styles.line}
          data-refusal-line=""
          data-testid="canvas-line"
        >
          {line}
        </p>
      )}
    </>
  );
}
