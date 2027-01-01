import {
  boxOfPoints,
  boxesOverlap,
  layoutDiagram,
  nodeTextPlacement,
  textPlacementCorners,
  wrapText,
  wrappedTextStyles,
  type Box,
  type CanvasNode,
  type TextPlacement,
} from '@saerskriven/canvas';
import { locales, type Locale } from '@saerskriven/i18n';
import {
  FileLifecycle,
  initialState,
  isPlaceholder,
  nameOf,
  placeholderIn,
  untitledModel,
} from './state.js';
import { foreignSource, placeholderModel } from './store.fixtures.js';

const layoutIn = (locale: Locale) => {
  const model = placeholderIn(locale);
  return layoutDiagram(model.diagrams[0], model);
};

const layout = layoutIn('en-CA');

const linesOf = (placement: TextPlacement): string[] => {
  const rule = wrappedTextStyles[placement.textStyle];
  return wrapText(placement.text, rule.fontSize, placement.width);
};

const nodeBox = (node: CanvasNode): Box => ({
  minX: node.position.x,
  minY: node.position.y,
  maxX: node.position.x + node.size.width,
  maxY: node.position.y + node.size.height,
});

describe('initialState', () => {
  it('starts clean, with the model as its own saved copy', () => {
    const state = initialState(placeholderModel);
    expect(state.present).toBe(placeholderModel);
    expect(state.saved).toBe(placeholderModel);
    expect(state.past).toEqual([]);
    expect(state.future).toEqual([]);
    expect(state.selection).toEqual([]);
    expect(state.lastFailure).toBeUndefined();
    expect(state.file).toEqual(FileLifecycle.NoFile());
  });
});

describe('nameOf', () => {
  it('reads the name of the file the model lives in', () => {
    expect(nameOf(FileLifecycle.NoFile())).toBe(untitledModel);
    expect(
      nameOf(
        FileLifecycle.Opened({ name: 'model.json', source: foreignSource }),
      ),
    ).toBe('model.json');
  });
});

describe('placeholderModel', () => {
  it('is untitled, so nothing shows a made-up name for a model with no file', () => {
    expect(placeholderModel.metadata.title).toBe(untitledModel);
  });

  it('is written in the language asked for, one model for each', () => {
    const french = placeholderIn('fr-CA');

    expect(french.metadata.title).toBe('Sans titre');
    expect(french.elements.map(({ name }) => name)).toEqual([
      'Acteur',
      'Magasin',
      'Enregistrements',
    ]);
    expect(placeholderIn('fr-CA')).toBe(french);
    expect(isPlaceholder(french)).toBe(true);
    expect(isPlaceholder({ ...french })).toBe(false);
  });

  it('draws an actor, a store, and the records that run between them', () => {
    expect(layout.nodes.map((node) => [node.kind, node.name])).toEqual([
      ['actor', 'Actor'],
      ['store', 'Store'],
    ]);
    expect(layout.edges.map((edge) => edge.name)).toEqual(['Records']);
  });

  it.each(locales)(
    'draws every name on one line, the flow name clear of both boxes, in %s',
    (locale) => {
      const { nodes, edges } = layoutIn(locale);
      const placements = [
        ...nodes.map((node) => nodeTextPlacement(node)),
        ...edges.map((edge) => edge.label.name),
      ];
      const name = boxOfPoints(textPlacementCorners(edges[0].label.name));

      expect(
        placements
          .filter((placement) => linesOf(placement).length !== 1)
          .map(({ text }) => text),
      ).toEqual([]);
      assert(name !== undefined);
      expect(
        nodes
          .filter((node) => boxesOverlap(name, nodeBox(node)))
          .map((node) => node.name),
      ).toEqual([]);
    },
  );
});
