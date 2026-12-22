import type { ReactNode } from 'react';
import styles from './stroke-glyph.module.css';

/**
 * An icon drawn in strokes of the text colour on a 16-unit grid, and hidden
 * from assistive technology because the control around it carries the name.
 * A shape given `fill="currentColor"` is drawn solid.
 */
export const strokeGlyph = (drawn: ReactNode): ReactNode => (
  <svg aria-hidden="true" className={styles.glyph} viewBox="0 0 16 16">
    {drawn}
  </svg>
);

/** The icon of each kind of element a flow can run between, as the toolbox draws its tool. */
export const elementGlyphs = {
  actor: strokeGlyph(<rect x="2.5" y="4" width="11" height="8" />),
  process: strokeGlyph(<circle cx="8" cy="8" r="5.5" />),
  store: strokeGlyph(<path d="M2.5 4h11M2.5 12h11" />),
} as const;
