export {
  diagramOptionsSchema,
  type DiagramOptions,
} from './lib/diagram-options.js';
export { undrawnCharacters } from './lib/font-coverage.js';
export {
  renderRegister,
  renderRegisterOverview,
} from './lib/markdown-register.js';
export {
  registerOptionsSchema,
  markdownOptionsSchema,
  type MarkdownOptions,
} from './lib/register-options.js';
export { registerStylesheet } from './lib/register-stylesheet.js';
export { deepestProse } from './lib/register-tree.js';
export { renderSvg, type SvgDocument } from './lib/svg-document.js';
export {
  renderTerms,
  type EnumeratedCategory,
  type RenderTerms,
} from './lib/terms.js';
export {
  readThemeOverrides,
  withBundledFonts,
  type ThemeRead,
} from './lib/theme.js';
export { renderTypst, type TypstDocument } from './lib/typst-document.js';
export {
  listedCharacters,
  renderUndrawnWarning,
} from './lib/undrawn-warning.js';
export { renderUnplacedWarning } from './lib/unplaced-warning.js';
export { termCatalogues } from './messages/catalogues.js';
export { termMessages } from './messages/terms/contract.js';
