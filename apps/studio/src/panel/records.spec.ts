import { recordsLinkedTo } from '@saerskriven/model';
import { mitigationId, threatId } from '@saerskriven/model/fixtures';
import {
  actorElement,
  firstThreat,
  processElement,
  recordedModel,
  secondThreat,
} from '../store/store.fixtures.js';
import {
  assumptionKind,
  editedRecord,
  elementTarget,
  linkableRecords,
  mitigationKind,
  recordFieldIn,
  recordFieldName,
  modelTarget,
  recordLabel,
  threatTarget,
  unconfirmedOn,
} from './records.js';
import { activeTranslator } from '../messages/locale.js';
import { optionName } from '../ui/option-text.js';
import { numbersIn } from '../ui/ui.fixtures.js';

const translator = activeTranslator();

const [mitigation] = recordedModel.mitigations;

describe('record kinds', () => {
  it('start a mitigation proposed and an assumption unconfirmed, each on the threat alone', () => {
    expect(
      threatTarget(mitigationKind, firstThreat).attach(mitigationKind.fresh()),
    ).toMatchObject({ status: 'proposed', threats: [firstThreat] });
    expect(
      threatTarget(assumptionKind, firstThreat).attach(assumptionKind.fresh()),
    ).toMatchObject({
      status: 'unconfirmed',
      threats: [firstThreat],
      appliesToModel: false,
    });
  });

  it('start an assumption on the model unconfirmed, applying to the model and linking no threat', () => {
    expect(modelTarget.attach(assumptionKind.fresh())).toMatchObject({
      status: 'unconfirmed',
      threats: [],
      appliesToModel: true,
    });
  });
});

describe('recordsLinkedTo and linkableRecords', () => {
  const shared = {
    ...mitigation,
    id: mitigationId('mitigation-shared'),
    title: 'Read-only reader access',
    threats: [firstThreat, secondThreat],
  };
  const records = [mitigation, shared];

  it('split one register into what the threat holds and what it could link', () => {
    expect(recordsLinkedTo(records, secondThreat)).toEqual([shared]);
    expect(
      linkableRecords(
        mitigationKind,
        records,
        threatTarget(mitigationKind, secondThreat),
        recordedModel.threats,
        translator,
      ).map(({ record }) => record),
    ).toEqual([mitigation]);
  });

  it('describes an offered record by its status and the numbers of the threats holding it, in number order', () => {
    const [{ text }] = linkableRecords(
      mitigationKind,
      [{ ...shared, threats: [secondThreat, firstThreat] }],
      { holds: () => false },
      recordedModel.threats,
      translator,
    );
    expect(text.detail).toContain(
      translator.t(mitigationKind.statusMessage(shared.status)),
    );
    expect(text.detail).toMatch(/1\D+2/u);
  });

  it('says where an offered assumption applies to the model, naming no threat where it holds none', () => {
    const [assumption] = recordedModel.assumptions;
    const [onModel, onNothing] = linkableRecords(
      assumptionKind,
      [
        { ...assumption, threats: [], appliesToModel: true },
        { ...assumption, threats: [], appliesToModel: false },
      ],
      { holds: () => false },
      recordedModel.threats,
      translator,
    );
    expect(onModel.text.detail).not.toBe(onNothing.text.detail);
    expect(onModel.text.detail).not.toMatch(/\d/u);
  });

  it('labels a record with no text by its id', () => {
    const blank = { ...mitigation, title: '', prose: '\n' };
    expect(
      optionName(
        linkableRecords(
          mitigationKind,
          [blank],
          threatTarget(mitigationKind, secondThreat),
          recordedModel.threats,
          translator,
        )[0].text,
      ),
    ).toContain(mitigation.id);
  });
});

describe('the model as a record target', () => {
  const [assumption] = recordedModel.assumptions;
  const applying = { ...assumption, appliesToModel: true };

  it('offers to link only the assumptions that do not apply to the model', () => {
    expect(
      linkableRecords(
        assumptionKind,
        [assumption, applying],
        modelTarget,
        recordedModel.threats,
        translator,
      ).map(({ record }) => record),
    ).toEqual([assumption]);
  });

  it('heads its group from the studio catalogue rather than the register', () => {
    expect(modelTarget.heading).toBe('terms.model-assumptions');
    expect(threatTarget(assumptionKind, firstThreat).heading).toBe(
      assumptionKind.heading,
    );
  });
});

describe('where else a shared row says its record is referenced', () => {
  const [assumption] = recordedModel.assumptions;
  const numbered = [25, 9, 4, 7, 31, 12].map((number) => ({
    id: threatId(`threat-${String(number)}`),
    number,
  }));
  const on = (...numbers: readonly number[]) => ({
    ...assumption,
    threats: numbered
      .filter(({ number }) => numbers.includes(number))
      .map(({ id }) => id),
  });
  const onThreat = (number: number) =>
    threatTarget(
      assumptionKind,
      numbered.find((threat) => threat.number === number)?.id ?? firstThreat,
    );

  it('names the other threats by number, in number order, alike in both panels and on a folded model record', () => {
    expect(
      numbersIn(onThreat(9).elsewhere(on(9, 25, 4), numbered, translator)),
    ).toEqual([4, 25]);
    expect(
      numbersIn(modelTarget.elsewhere(on(25, 4), numbered, translator)),
    ).toEqual([4, 25]);
    expect(
      numbersIn(modelTarget.elsewhereCounted(on(25, 4), numbered, translator)),
    ).toEqual([4, 25]);
    expect(onThreat(9).elsewhere(on(9, 25, 4), numbered, translator)).toBe(
      modelTarget.elsewhere(on(25, 4), numbered, translator),
    );
  });

  it('names up to four threats, and past four names three and counts the rest', () => {
    expect(
      numbersIn(modelTarget.elsewhere(on(4, 7, 9, 25), numbered, translator)),
    ).toEqual([4, 7, 9, 25]);
    expect(
      numbersIn(
        modelTarget.elsewhere(on(4, 7, 9, 12, 25), numbered, translator),
      ),
    ).toEqual([4, 7, 9, 2]);
    expect(
      numbersIn(
        modelTarget.elsewhere(on(4, 7, 9, 12, 25, 31), numbered, translator),
      ),
    ).toEqual([4, 7, 9, 3]);
  });

  it('says an assumption on a threat also applies to the model, and says nothing of a record on this target alone', () => {
    const applying = { ...on(9), appliesToModel: true };
    expect(onThreat(9).elsewhere(applying, numbered, translator)).toBeDefined();
    expect(
      numbersIn(onThreat(9).elsewhere(applying, numbered, translator)),
    ).toEqual([]);
    expect(onThreat(9).elsewhere(on(9), numbered, translator)).toBeUndefined();
    expect(modelTarget.elsewhere(on(), numbered, translator)).toBeUndefined();
  });
});

describe('editedRecord', () => {
  it('is nothing for text the record already holds', () => {
    expect(
      editedRecord(mitigationKind, mitigation, 'title', mitigation.title),
    ).toBeUndefined();
  });

  it('replaces only the part edited', () => {
    expect(
      editedRecord(mitigationKind, mitigation, 'prose', 'Links carry a scope.'),
    ).toEqual({ ...mitigation, prose: 'Links carry a scope.' });
  });
});

describe('record field names', () => {
  it('give back the record and the part of their own kind', () => {
    const name = recordFieldName({
      noun: 'mitigation',
      part: 'title',
      recordId: 'mitigation/odd id',
    });
    expect(recordFieldIn(name, 'mitigation')).toEqual({
      noun: 'mitigation',
      part: 'title',
      recordId: 'mitigation/odd id',
    });
    expect(recordFieldIn(name, 'assumption')).toBeUndefined();
    expect(recordFieldIn('Description', 'mitigation')).toBeUndefined();
  });
});

describe('recordLabel', () => {
  it('is the title, else the first line of text that is not blank, else its kind', () => {
    expect(recordLabel(mitigationKind, mitigation, translator.t)).toBe(
      mitigation.title,
    );
    expect(
      recordLabel(
        mitigationKind,
        { ...mitigation, title: '', prose: 'One\nTwo' },
        translator.t,
      ),
    ).toBe('One');
    expect(
      recordLabel(
        mitigationKind,
        { ...mitigation, title: '   ', prose: 'One\nTwo' },
        translator.t,
      ),
    ).toBe('One');
    expect(
      recordLabel(
        mitigationKind,
        { ...mitigation, title: '', prose: '\n \nTwo\nThree' },
        translator.t,
      ),
    ).toBe('Two');
    expect(
      recordLabel(
        mitigationKind,
        { ...mitigation, title: '', prose: '' },
        translator.t,
      ),
    ).toBe('Mitigation');
  });
});

describe('the assumptions on an element', () => {
  const [assumption] = recordedModel.assumptions;
  const onBoth = {
    ...assumption,
    status: 'unconfirmed' as const,
    elements: [processElement, actorElement],
  };

  it('start on the element alone, unconfirmed, applying to no model', () => {
    expect(
      elementTarget(processElement).attach(assumptionKind.fresh()),
    ).toMatchObject({
      status: 'unconfirmed',
      threats: [],
      elements: [processElement],
      appliesToModel: false,
    });
  });

  it('say on an open row the threats and the other elements that hold the assumption', () => {
    const line = elementTarget(processElement).elsewhere(
      onBoth,
      recordedModel.threats,
      translator,
    );
    expect(line).toContain(
      translator.t('panel.also-on-other-elements', { count: 1 }),
    );
    expect(numbersIn(line)).toEqual([1, 1]);
  });

  it('are counted on the Details tab while unconfirmed', () => {
    const model = { ...recordedModel, assumptions: [onBoth] };
    expect(unconfirmedOn(model, processElement)).toBe(1);
    expect(
      unconfirmedOn(
        { ...model, assumptions: [{ ...onBoth, status: 'valid' }] },
        processElement,
      ),
    ).toBe(0);
  });
});
