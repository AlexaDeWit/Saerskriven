import {
  elementOf,
  elementsById,
  reconnectFlow,
  renameElement,
  replaceThreat,
  reverseFlow,
  setFlowDirection,
  type Element,
  type ElementId,
  type Model,
  type Threat,
  type ThreatId,
} from '@saerskriven/model';
import { locales, type Locale } from '@saerskriven/i18n';
import {
  elementId,
  heldElement,
  redrawn,
  sharedModel,
  threatId,
} from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import {
  canvasModel,
  probeFlow,
  requestFlow,
} from '../canvas/canvas.fixtures.js';
import { Action } from '../store/actions.js';
import { initialState, type State } from '../store/state.js';
import {
  actorElement,
  mainDiagram,
  namedElements,
  namelessElements,
  newNote,
  newProcess,
  processElement,
  sampleElement,
  sampleModel,
  sampleThreat,
  storeElement,
} from '../store/store.fixtures.js';
import { headingKindMessages } from '../messages/enum-labels.js';
import { activeTranslator } from '../messages/locale.js';
import { inLocale } from '../messages/messages.fixtures.js';
import { sentences } from '../messages/said.js';
import { optionName } from '../ui/option-text.js';
import { distinctTexts } from './distinct-labels.js';
import {
  offeredThreats,
  attachedThreats,
  attachSaid,
  detachSaid,
  elementHeading,
  elementLabel,
  freshThreat,
  labelledElement,
  nextNumber,
  panelSubject,
  threatAfterDeleting,
  threatAttachments,
  threatPlaces,
  threatCommitter,
} from './threats.js';

const selecting = (selection: State['selection']): State => ({
  ...initialState(sampleModel),
  selection,
});

const mitigated: Model = Result.getOrElse(
  replaceThreat(sampleModel, { ...sampleThreat, status: 'mitigated' }),
  () => sampleModel,
);

const second: Threat = { ...sampleThreat, id: threatId('threat-second') };

const third: Threat = { ...sampleThreat, id: threatId('threat-third') };

const recorder = () => vi.fn<(action: Action) => void>();

describe('panelSubject', () => {
  it('is the element the canvas selected', () => {
    const subject = panelSubject(selecting([actorElement]));
    expect(subject?.kind === 'element' && subject.element.name).toBe('Reader');
  });

  it('is nothing while nothing is selected, which is where no panel is drawn', () => {
    expect(panelSubject(selecting([]))).toBeUndefined();
  });

  it('is nothing where the selection names no element of the model', () => {
    expect(
      panelSubject(selecting([elementId('element-gone')])),
    ).toBeUndefined();
  });

  it('is the model while the model panel shows', () => {
    expect(panelSubject({ ...selecting([]), modelPanel: true })).toEqual({
      kind: 'model',
    });
  });

  it('shows nothing for a selection of several', () => {
    expect(
      panelSubject(selecting([actorElement, processElement])),
    ).toBeUndefined();
  });
});

describe('attachedThreats', () => {
  it('lists the threats naming the selected element', () => {
    expect(attachedThreats(selecting([actorElement]))).toEqual([sampleThreat]);
  });

  it('lists none for an element no threat names', () => {
    expect(attachedThreats(selecting([processElement]))).toEqual([]);
  });

  it('lists none while nothing is selected', () => {
    expect(attachedThreats(selecting([]))).toEqual([]);
  });

  it('lists a threat whatever its status, where the badge counts the open ones', () => {
    const state = { ...initialState(mitigated), selection: [actorElement] };

    expect(attachedThreats(state)).toHaveLength(1);
  });
});

const { t } = activeTranslator();

const french = inLocale('fr-CA');

const sampleElements = elementsById(sampleModel.elements);

const unlabelled = (model: Model, ...flows: readonly ElementId[]): Model =>
  flows.reduce(
    (held, flow) => Result.getOrThrow(renameElement(held, flow, '')),
    model,
  );

const unlabelledCanvas = unlabelled(canvasModel, requestFlow, probeFlow);

const spacedCanvas: Model = redrawn(canvasModel, (element) =>
  element.id === requestFlow ? { ...element, name: ' ' } : element,
);

const fromReaderToStudio = (speak: typeof t): string =>
  speak('tools.flow-from-to', { source: 'Reader', target: 'Studio' });

const labelIn = (model: Model, id: ElementId, speak = t): string =>
  elementLabel(heldElement(model, id), elementsById(model.elements), speak);

describe('elementLabel', () => {
  it('is what the element is called', () => {
    expect(
      elementLabel(
        elementOf(newProcess('process-named', 'Studio')),
        sampleElements,
        t,
      ),
    ).toBe('Studio');
  });

  it('is what kind of element it is where it is called nothing', () => {
    expect(
      elementLabel(
        elementOf(newProcess('process-unnamed', '')),
        sampleElements,
        t,
      ),
    ).toBe('the process');
  });

  it('names a flow left unlabelled from its source to its target', () => {
    expect(labelIn(unlabelledCanvas, requestFlow)).toBe(
      'Flow from Reader to Studio',
    );
  });

  it('names a flow left unlabelled between its ends where it runs both ways', () => {
    const both = Result.getOrThrow(
      setFlowDirection(unlabelledCanvas, requestFlow, true),
    );
    expect(labelIn(both, requestFlow)).toBe('Flow between Reader and Studio');
  });

  it('names an end attached to nothing a free point', () => {
    expect(labelIn(unlabelledCanvas, probeFlow)).toBe(
      'Flow from Studio to a free point',
    );
  });

  it('follows an end to the element it moves to', () => {
    const moved = Result.getOrThrow(
      reconnectFlow(
        unlabelledCanvas,
        mainDiagram,
        probeFlow,
        'target',
        actorElement,
      ),
    );
    expect(labelIn(moved, probeFlow)).toBe('Flow from Studio to Reader');
  });

  it('words the ends in the language shown', () => {
    expect(labelIn(unlabelledCanvas, requestFlow, french)).toBe(
      french('panel.unlabelled-flow', { ends: fromReaderToStudio(french) }),
    );
  });

  it('names a flow a file holds under white space alone by its ends', () => {
    expect(labelIn(spacedCanvas, requestFlow)).toBe(
      'Flow from Reader to Studio',
    );
  });
});

const namelessOfEveryKind: readonly Element[] = [
  ...canvasModel.elements,
  elementOf(sampleElement(storeElement)),
]
  .filter(({ kind }) => kind !== 'flow')
  .map((element) => ({
    ...element,
    name: '',
    ...(element.kind === 'text' ? { text: '' } : {}),
  }));

const opensWithCapital = (text: string, locale: Locale): boolean =>
  text.charAt(0) !== text.charAt(0).toLocaleLowerCase(locale);

const note = (id: string, text: string): Element =>
  elementOf(newNote(id, text));

describe('what a note is called', () => {
  it('is the opening words of its text, whatever its name, and its name where it has none', () => {
    expect(
      elementLabel(note('note-n', 'Ask about the token.'), sampleElements, t),
    ).toBe('Ask about the token.');
    expect(elementLabel(note('note-n', ' '), sampleElements, t)).toBe('Note');
    const long = elementLabel(
      note(
        'note-n',
        'Every order is kept for seven years, by law, and then removed.',
      ),
      sampleElements,
      t,
    );
    expect(long).toMatch(/^Every order is kept .*…$/u);
  });

  it('tells two notes apart with no id', () => {
    const labelled = ['Ask about the token.', 'Out of date?'].map(
      (text, index) =>
        labelledElement(note(`note-${String(index)}`, text), sampleElements, t),
    );

    expect(distinctTexts(labelled).map(([, text]) => optionName(text))).toEqual(
      ['Ask about the token.', 'Out of date?'],
    );
  });

  it('is what an attach says', () => {
    expect(
      attachSaid(
        sampleThreat,
        note('note-n', 'Out of date?'),
        sampleElements,
      )(t),
    ).toContain('Out of date?');
  });
});

describe('elementHeading', () => {
  it('is what the element is called', () => {
    expect(
      elementHeading(
        elementOf(newProcess('process-named', 'Studio')),
        sampleElements,
        t,
      ),
    ).toBe('Studio');
  });

  it.each(locales)(
    'opens with a capital in %s for an element of each kind called nothing, in the words its label in a sentence has in lower case',
    (locale) => {
      const speak = inLocale(locale);
      const worded = (label: typeof elementLabel): readonly string[] =>
        namelessOfEveryKind.map((element) =>
          label(element, sampleElements, speak),
        );
      const opening = (label: typeof elementLabel): readonly boolean[] =>
        worded(label).map((text) => opensWithCapital(text, locale));
      const lowered = (label: typeof elementLabel): readonly string[] =>
        worded(label).map((text) => text.toLocaleLowerCase(locale));

      expect(new Set(namelessOfEveryKind.map(({ kind }) => kind))).toEqual(
        new Set(Object.keys(headingKindMessages)),
      );
      expect(opening(elementHeading)).not.toContain(false);
      expect(opening(elementLabel)).not.toContain(true);
      expect(lowered(elementHeading)).toEqual(lowered(elementLabel));
    },
  );

  it('heads an element a file holds under white space alone by its kind, as one called nothing', () => {
    expect(
      elementHeading(
        elementOf(newProcess('process-spaced', '   ')),
        sampleElements,
        t,
      ),
    ).toBe(t(headingKindMessages.process));
  });

  it('heads a flow left unlabelled by its ends', () => {
    expect(
      elementHeading(
        heldElement(unlabelledCanvas, requestFlow),
        elementsById(unlabelledCanvas.elements),
        t,
      ),
    ).toBe('Flow from Reader to Studio');
  });
});

describe('the element lists of a threat', () => {
  const [, onFlow] = unlabelledCanvas.threats;

  it('list a flow left unlabelled by its ends, with no id', () => {
    expect(threatAttachments(unlabelledCanvas, onFlow, t)).toEqual([
      {
        id: requestFlow,
        label: 'Flow from Reader to Studio',
      },
    ]);
  });

  it('number a flow left unlabelled where only normalization tells it from a name', () => {
    const lookalike = Result.getOrThrow(
      renameElement(unlabelledCanvas, probeFlow, 'Flow from Reader to Studio '),
    );
    expect(
      threatAttachments(
        lookalike,
        { ...onFlow, elements: [requestFlow, probeFlow] },
        t,
      ).map(({ label }) => label),
    ).toEqual([
      '1: Flow from Reader to Studio',
      '2: Flow from Reader to Studio ',
    ]);
  });

  it('offer a flow left unlabelled by its ends', () => {
    expect(
      threatPlaces(unlabelledCanvas, sampleThreat.elements, true, t).find(
        ({ id }) => id === probeFlow,
      )?.text,
    ).toEqual({
      label: 'Flow from Studio to a free point',
      detail: 'Main',
    });
  });

  it('tell apart two flows left unlabelled between the same ends by their ids', () => {
    const twin = Result.getOrThrow(
      Result.flatMap(
        reconnectFlow(
          unlabelledCanvas,
          mainDiagram,
          probeFlow,
          'target',
          actorElement,
        ),
        (moved) => reverseFlow(moved, probeFlow),
      ),
    );
    expect(
      threatPlaces(twin, sampleThreat.elements, true, t)
        .filter(({ id }) => id === requestFlow || id === probeFlow)
        .map(({ text }) => text.suffix),
    ).toEqual([`(${requestFlow})`, `(${probeFlow})`]);
    expect(
      threatAttachments(
        twin,
        { ...onFlow, elements: [requestFlow, probeFlow] },
        t,
      ).map(({ label }) => label),
    ).toEqual([
      `Flow from Reader to Studio (${requestFlow})`,
      `Flow from Reader to Studio (${probeFlow})`,
    ]);
  });
});

describe('the element lists of a threat in a model sharing elements', () => {
  const onApi = sharedModel.threats[0];

  it('lists an element on several diagrams once, under the first diagram drawing it', () => {
    const offered = threatPlaces(sharedModel, onApi.elements, true, t);
    const ids = offered.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(offered.find(({ id }) => id === 'payments-api')?.text).toMatchObject(
      { label: 'Payments API', detail: 'High level' },
    );
    expect(
      threatAttachments(sharedModel, onApi, t).map(({ id }) => id),
    ).toEqual(['payments-api']);
  });
});

describe('attachSaid', () => {
  const { number } = sampleThreat;

  it.each(namelessElements)(
    'words a %s in the message of its kind, which French contracts onto the article',
    (_, on) => {
      expect(attachSaid(sampleThreat, on, sampleElements)(french)).toBe(
        french(`canvas.threat-attached-to-${on.kind}`, { number }),
      );
    },
  );

  it('words a flow left unlabelled in the message of its kind, with its ends', () => {
    const flow = heldElement(unlabelledCanvas, requestFlow);
    const elements = elementsById(unlabelledCanvas.elements);
    expect(attachSaid(sampleThreat, flow, elements)(french)).toBe(
      french('canvas.threat-attached-to-flow', {
        number,
        ends: fromReaderToStudio(french),
      }),
    );
  });

  it('words a flow a file holds under white space alone with its ends', () => {
    const elements = elementsById(spacedCanvas.elements);
    expect(
      attachSaid(
        sampleThreat,
        heldElement(spacedCanvas, requestFlow),
        elements,
      )(t),
    ).toBe(
      t('canvas.threat-attached-to-flow', {
        number,
        ends: fromReaderToStudio(t),
      }),
    );
  });

  it.each(namedElements)(
    'words a %s in the named message of its kind, so no "à" lands before the name',
    (_, on) => {
      expect(attachSaid(sampleThreat, on, sampleElements)(french)).toBe(
        french(`canvas.threat-attached-to-${on.kind}-named`, {
          number,
          name: on.name,
        }),
      );
    },
  );
});

describe('detachSaid', () => {
  const reader = elementOf(sampleElement(actorElement));
  const onTwo: Threat = {
    ...sampleThreat,
    elements: [actorElement, processElement],
  };
  const { number } = onTwo;

  it('reports the removal where the threat went with its last element', () => {
    expect(
      detachSaid(sampleThreat, reader, undefined, sampleElements)?.(t),
    ).toContain(String(sampleThreat.number));
  });

  it.each(namelessElements)(
    'words a %s in the message of its kind where the threat stays on its others, which French contracts onto the article',
    (_, detached) => {
      const kept: Threat = { ...onTwo, elements: [actorElement] };

      expect(detachSaid(onTwo, detached, kept, sampleElements)?.(french)).toBe(
        sentences(
          french(`canvas.threat-detached-from-${detached.kind}`, { number }),
          french('canvas.threat-stays-on-elements'),
        ),
      );
    },
  );

  it('words a flow left unlabelled in the message of its kind, with its ends, where the threat stays on its others', () => {
    const [, onFlow] = unlabelledCanvas.threats;
    const onFlowAndReader = {
      ...onFlow,
      elements: [requestFlow, actorElement],
    };
    const kept = { ...onFlow, elements: [actorElement] };
    const elements = elementsById(unlabelledCanvas.elements);
    expect(
      detachSaid(
        onFlowAndReader,
        heldElement(unlabelledCanvas, requestFlow),
        kept,
        elements,
      )?.(french),
    ).toBe(
      sentences(
        french('canvas.threat-detached-from-flow', {
          number: onFlow.number,
          ends: fromReaderToStudio(french),
        }),
        french('canvas.threat-stays-on-elements'),
      ),
    );
  });

  it.each(namedElements)(
    'words a %s in the named message of its kind where the threat stays on its others, so no "de" lands before the name',
    (_, detached) => {
      const kept: Threat = { ...onTwo, elements: [actorElement] };

      expect(detachSaid(onTwo, detached, kept, sampleElements)?.(french)).toBe(
        sentences(
          french(`canvas.threat-detached-from-${detached.kind}-named`, {
            number,
            name: detached.name,
          }),
          french('canvas.threat-stays-on-elements'),
        ),
      );
    },
  );

  it('says the threat still applies to the whole model where the detach leaves it on no element, and that it stays on its others where it leaves it on one', () => {
    const modelWide: Threat = { ...sampleThreat, appliesToModel: true };
    const detached = t('canvas.threat-detached-from-actor-named', {
      number: sampleThreat.number,
      name: reader.name,
    });

    expect(
      detachSaid(
        modelWide,
        reader,
        { ...modelWide, elements: [] },
        sampleElements,
      )?.(t),
    ).toBe(sentences(detached, t('canvas.threat-stays-on-model')));
    expect(
      detachSaid(
        { ...modelWide, elements: [actorElement, processElement] },
        reader,
        { ...modelWide, elements: [processElement] },
        sampleElements,
      )?.(t),
    ).toBe(sentences(detached, t('canvas.threat-stays-on-elements')));
  });

  it('says nothing where the detach was refused and the threat still names the element', () => {
    expect(detachSaid(onTwo, reader, onTwo, sampleElements)).toBeUndefined();
  });

  it('says nothing where the model no longer holds the element the row named', () => {
    expect(detachSaid(onTwo, undefined, onTwo, sampleElements)).toBeUndefined();
  });
});

describe('nextNumber', () => {
  it('is the number the model issues next', () => {
    expect(nextNumber(initialState(sampleModel))).toBe(2);
  });
});

describe('freshThreat', () => {
  it('opens attached to the element, unassessed and undispositioned', () => {
    const threat = freshThreat(7, actorElement, t);

    expect(threat.number).toBe(7);
    expect(threat.elements).toEqual([actorElement]);
    expect(threat.severity).toBe('undecided');
    expect(threat.status).toBe('open');
  });

  it('opens applying to the model, on no element, where the add names none', () => {
    expect(freshThreat(7, undefined, t)).toMatchObject({
      elements: [],
      appliesToModel: true,
    });
    expect(freshThreat(7, actorElement, t).appliesToModel).toBe(false);
  });

  it('takes an id of its own on every add', () => {
    expect(freshThreat(7, actorElement, t).id).not.toBe(
      freshThreat(8, actorElement, t).id,
    );
  });
});

const detailOf = (threat: Threat): string | undefined =>
  offeredThreats([threat], processElement, activeTranslator())[0]?.text.detail;

const offeredTo = (
  registered: readonly Threat[],
  on: ElementId | undefined,
): readonly ThreatId[] =>
  offeredThreats(registered, on, activeTranslator()).map(({ id }) => id);

describe('offeredThreats', () => {
  const loose: Threat = { ...second, elements: [] };
  const onModel: Threat = { ...third, elements: [], appliesToModel: true };

  it('leaves out what the element holds, and puts the threats attached to no element first', () => {
    const registered = [sampleThreat, loose, onModel];

    expect(offeredTo(registered, processElement)).toEqual([
      loose.id,
      onModel.id,
      sampleThreat.id,
    ]);
    expect(offeredTo(registered, actorElement)).toEqual([loose.id, onModel.id]);
  });

  it('offers the model, which no element names, every threat that does not apply to it', () => {
    expect(offeredTo([sampleThreat, loose, onModel], undefined)).toEqual([
      loose.id,
      sampleThreat.id,
    ]);
  });

  it('says that an offered threat applies to the model, and that one with no reference hangs off nothing', () => {
    const modelWide = detailOf({
      ...sampleThreat,
      elements: [],
      appliesToModel: true,
    });

    expect(modelWide).toContain(t('panel.detail-applies-to-model'));
    expect(modelWide).not.toContain(t('panel.detail-no-elements'));
    expect(detailOf({ ...sampleThreat, elements: [] })).toContain(
      t('panel.detail-no-elements'),
    );
    expect(detailOf(sampleThreat)).not.toContain(
      t('panel.detail-applies-to-model'),
    );
  });

  it.each([
    ['no title', ''],
    ['a title of only spaces', '   '],
  ])('offers a threat with %s under its number', (_, title) => {
    const [{ text }] = offeredThreats(
      [{ ...sampleThreat, title }],
      processElement,
      activeTranslator(),
    );

    expect(optionName(text)).toBe(
      t('panel.untitled-threat', { number: sampleThreat.number }),
    );
  });
});

describe('threatAfterDeleting', () => {
  it('is the threat that takes the deleted one place in the list', () => {
    expect(threatAfterDeleting([sampleThreat, second, third], second.id)).toBe(
      third.id,
    );
  });

  it('is the threat before it where the deleted one was last', () => {
    expect(threatAfterDeleting([sampleThreat, second], second.id)).toBe(
      sampleThreat.id,
    );
  });

  it('is nothing where the deleted threat was the only one', () => {
    expect(
      threatAfterDeleting([sampleThreat], sampleThreat.id),
    ).toBeUndefined();
  });

  it('is nothing for a threat the list never held', () => {
    expect(threatAfterDeleting([sampleThreat], second.id)).toBeUndefined();
  });
});

describe('threatCommitter', () => {
  it('dispatches nothing while the panel is on no threat', () => {
    const send = recorder();

    threatCommitter(send, undefined)({ severity: 'high' });

    expect(send).toHaveBeenCalledTimes(0);
  });

  it('dispatches nothing for a patch that leaves every field as it was', () => {
    const send = recorder();

    threatCommitter(send, sampleThreat)({ severity: sampleThreat.severity });

    expect(send).toHaveBeenCalledTimes(0);
  });

  it('dispatches one replacement carrying the patch and nothing else', () => {
    const send = recorder();

    threatCommitter(send, sampleThreat)({ severity: 'critical' });

    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      Action.ReplaceThreat({
        threat: { ...sampleThreat, severity: 'critical' },
      }),
    );
  });
});

describe.each(locales)(
  'diagram details of offered elements in %s',
  (locale) => {
    it.each(['', '   '])('shows the fallback for title %j', (title) => {
      const diagrams = sampleModel.diagrams.map((diagram) => ({
        ...diagram,
        title,
      }));
      const choices = threatPlaces(
        { ...sampleModel, diagrams },
        sampleThreat.elements,
        true,
        inLocale(locale),
      );

      expect(choices.length).toBeGreaterThan(0);
      expect(choices.map(({ text }) => text.detail)).toEqual(
        choices.map(() => inLocale(locale)('defaults.untitled-diagram')),
      );
      expect(diagrams.map((diagram) => diagram.title)).toEqual(
        diagrams.map(() => title),
      );
    });
  },
);
