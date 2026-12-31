import { layoutDiagram, type CanvasLayout } from '@saerskriven/canvas';
import type { Model } from '@saerskriven/model';
import { diagramId, sharedModel } from '@saerskriven/model/fixtures';
import {
  canvasModel,
  flaggedCanvasModel,
  openCanvas,
  probeFlow,
  requestFlow,
} from './canvas.fixtures.js';
import { activeTranslator } from '../messages/locale.js';
import { inLocale } from '../messages/messages.fixtures.js';
import { accessibleNames, nameFieldLabel } from './names.js';
import {
  actorElement,
  namedElements,
  namelessElements,
  newNote,
  processElement,
} from '../store/store.fixtures.js';
import { modelStore } from '../store/store.js';
import { placeElement } from './edits.js';

const { t } = activeTranslator();

const layout = layoutDiagram(canvasModel.diagrams[0], canvasModel);

const names = accessibleNames(layout, canvasModel, t);

const withoutNodes = (from: CanvasLayout): CanvasLayout => ({
  ...from,
  nodes: [],
});

const namedIn = (model: Model, id: string): string | undefined =>
  accessibleNames(layoutDiagram(model.diagrams[0], model), model, t).get(id);

describe('accessibleNames', () => {
  it('says a note by its whole text, and its kind', () => {
    const text = 'Ask who keeps the tokens, and for how long they are kept.';
    openCanvas();
    placeElement(newNote('note-ask', text), 'pointer');

    expect(namedIn(modelStore.getState().present, 'note-ask')).toBe(
      `${text}, note`,
    );
  });

  it('names an element by what it is called and what kind it is', () => {
    expect(names.get(processElement)).toBe('Studio, process');
  });

  it.each([
    ['en-CA', 'Reader, actor, 1 open threat, highest severity: Medium'],
    ['fr-CA', 'Reader, acteur, 1 menace ouverte, gravité maximale : Moyenne'],
    ['sv', 'Reader, aktör, 1 öppet hot, högsta allvarlighetsgrad: Medel'],
  ] as const)(
    'says in %s what an element badge shows, which no glyph says to a reader',
    (locale, name) => {
      expect(
        accessibleNames(layout, canvasModel, inLocale(locale)).get(
          actorElement,
        ),
      ).toBe(name);
    },
  );

  it('says an undecided badge is unassessed rather than naming a severity', () => {
    expect(names.get(requestFlow)).toContain('severity not assessed');
  });

  it('counts threats in the plural, so a badge of one is not read as many', () => {
    expect(names.get(requestFlow)).toContain('2 open threats');
    expect(names.get(actorElement)).toContain('1 open threat,');
  });

  it('names the flag raised on an open threat after the count it joins', () => {
    const model = flaggedCanvasModel({
      'threat-tampering': { invalidated: true },
    });
    expect(namedIn(model, actorElement)).toBe(
      'Reader, actor, 1 open threat, highest severity: Medium, Rests on an invalidated assumption',
    );
  });

  it('names each flag once, in flag order, whichever threat raises it', () => {
    const model = flaggedCanvasModel({
      'threat-path-disclosure': { invalidated: true },
      'threat-repudiation': { status: 'mitigated' },
      'threat-tampering': { elements: [requestFlow], invalidated: true },
    });
    expect(namedIn(model, requestFlow)).toBe(
      'Opens a model, flow, from Reader to Studio, 2 open threats, highest severity: Medium, Mitigated without implemented work, Rests on an invalidated assumption',
    );
  });

  it('names the flags of a threat in no open status, with no count', () => {
    const model = flaggedCanvasModel({
      'threat-tampering': {
        status: 'mitigated',
        elements: [processElement, probeFlow],
        invalidated: true,
      },
    });
    expect([namedIn(model, processElement), namedIn(model, probeFlow)]).toEqual(
      [
        'Studio, process, Mitigated without implemented work, Rests on an invalidated assumption',
        'Reads a file, flow, from Studio to a free point, Mitigated without implemented work, Rests on an invalidated assumption',
      ],
    );
  });

  it('names a flow by the elements its ends attach to', () => {
    expect(names.get(requestFlow)).toContain(
      'Opens a model, flow, from Reader to Studio',
    );
  });

  it('says a bidirectional flow runs between its ends rather than from one to the other', () => {
    const bothWays = accessibleNames(
      {
        ...layout,
        edges: layout.edges.map((edge) =>
          edge.id === requestFlow ? { ...edge, bidirectional: true } : edge,
        ),
      },
      canvasModel,
      t,
    );
    expect(bothWays.get(requestFlow)).toContain(
      'Opens a model, flow, between Reader and Studio',
    );
  });

  it('names an end that belongs to no element as the free point it is', () => {
    expect(names.get(probeFlow)).toBe(
      'Reads a file, flow, from Studio to a free point',
    );
  });

  it('falls back to the id of an end the layout drew no node for', () => {
    expect(
      accessibleNames(withoutNodes(layout), canvasModel, t).get(requestFlow),
    ).toContain(`from ${actorElement} to ${processElement}`);
  });

  it.each([
    ['no name', ''],
    ['a name of white space alone', '   '],
  ])(
    'names an element with %s by its kind, so a flow end still reads',
    (_, name) => {
      const unnamed = {
        ...layout,
        nodes: layout.nodes.map((node) => ({ ...node, name })),
      };
      const spoken = accessibleNames(unnamed, canvasModel, t);
      expect(spoken.get(processElement)).toBe('process');
      expect(spoken.get(requestFlow)).toContain('from actor to process');
    },
  );

  it('names every element the layout draws', () => {
    expect(names.size).toBe(layout.nodes.length + layout.edges.length);
  });
});

describe('the name of an element on more than one diagram', () => {
  const overview = diagramId('overview');
  const shared = layoutDiagram(sharedModel.diagrams[0], sharedModel);
  const named = (locale: Parameters<typeof inLocale>[0], id: string) =>
    accessibleNames(shared, sharedModel, inLocale(locale), overview).get(id);

  it.each([
    ['en-CA', 'also on Payments'],
    ['fr-CA', 'aussi sur Payments'],
    ['sv', 'även i Payments'],
  ] as const)('ends by naming its other diagrams in %s', (locale, words) => {
    expect(named(locale, 'payments-api')?.endsWith(`, ${words}`)).toBe(true);
    expect(named(locale, 'charge')?.endsWith(`, ${words}`)).toBe(true);
  });

  it('says nothing of other diagrams for an element on one, or with no diagram named', () => {
    expect(named('en-CA', 'customer')).toBe('Customer, actor');
    expect(
      accessibleNames(shared, sharedModel, t).get('payments-api'),
    ).not.toContain('also on');
  });
});

const nameFields = (elements: typeof namedElements) =>
  elements.flatMap(([title, { name, kind }]) =>
    kind === 'text' ? [] : [[title, name, kind] as const],
  );

describe('nameFieldLabel', () => {
  const french = inLocale('fr-CA');

  it.each(nameFields(namelessElements))(
    'words the field of a %s in the message of its kind, which French contracts onto the article',
    (_, name, kind) => {
      expect(nameFieldLabel(name, kind)(french)).toBe(
        french(`fields.name-of-${kind}`),
      );
    },
  );

  it.each(nameFields(namedElements))(
    'words the field of a %s in the named message of its kind, so no "de" lands before the name',
    (_, name, kind) => {
      expect(nameFieldLabel(name, kind)(french)).toBe(
        french(`fields.name-of-${kind}-named`, { name }),
      );
    },
  );
});
