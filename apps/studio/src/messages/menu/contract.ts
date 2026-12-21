import { text } from '@saerskriven/i18n';

/** The burger menu, its submenus, and the diagram switcher. */
export const menuMessages = {
  menu: text(),
  'menu-unsaved': text(),
  'view-source': text(),
  cancel: text(),
  'discard-and-open': text(),
  'discard-and-new': text(),
  'discard-and-open-file': text({ name: 'text' }),
  'recent-files': text(),
  'clear-recent-files': text(),
  'save-as-format': text({ format: 'text' }),
  'file-state-dirty': text({ format: 'text' }),
  'file-state-clean': text({ format: 'text' }),
  export: text(),
  'selection-actions': text(),
  'markdown-register-description': text(),
  'markdown-complete-description': text(),
  appearance: text(),
  'appearance-chosen': text({ mode: 'text' }),
  'language-chosen': text({ language: 'text' }),
  'snap-on': text(),
  'snap-off': text(),
  diagram: text(),
  'no-diagram': text(),
  'diagram-named': text({ title: 'text' }),
} as const;
