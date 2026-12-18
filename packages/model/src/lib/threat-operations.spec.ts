import {
  elementId,
  emptyRegisterModel,
  drawnFixture,
  registerModel,
  threatId,
  threatIn,
} from '../fixtures.js';
import { threatRegisterFixture } from './model.fixtures.js';
import { OperationFailure } from './operation-failures.js';
import {
  errorOf,
  modelOf,
  note,
  operationContract,
  withNote,
} from './operations.fixtures.js';
import type { Model } from './parse.js';
import {
  addThreat,
  attachThreat,
  detachThreat,
  droppedThreats,
  linkThreatToModel,
  nextThreatNumber,
  removeThreat,
  replaceThreat,
  unlinkThreatFromModel,
} from './threat-operations.js';
import { threatSchema } from './threats.js';
import { unresolvedReferences } from './violations.js';

const shopper = elementId('element-shopper');
const ledger = elementId('element-ledger');
const checkout = elementId('element-checkout');
const spoofShopper = threatId('threat-spoof-shopper');
const tamperPayment = threatId('threat-tamper-payment');
const floodCheckout = threatId('threat-flood-checkout');

const threatIds = (model: Model): string[] =>
  model.threats.map((threat) => threat.id);

const threatNumbers = (model: Model): number[] =>
  model.threats.map((threat) => threat.number);

const replayInput = {
  id: 'threat-replay-payment',
  number: 13,
  title: 'Payment replay',
  category: { methodology: 'STRIDE', category: 'repudiation' },
  severity: 'medium',
  status: 'open',
  description: 'A captured payment request is submitted a second time.',
  elements: ['element-pay-flow'],
  appliesToModel: false,
};

const replay = threatSchema.parse(replayInput);

const editedFlood = threatSchema.parse({
  ...threatIn(registerModel, 'threat-flood-checkout'),
  title: 'Checkout flooding from a botnet',
  severity: 'high',
  status: 'mitigated',
  elements: ['element-checkout', 'element-ledger'],
});

const linkedToModel = modelOf(linkThreatToModel(registerModel, spoofShopper));

const linkedToModelAlone = modelOf(
  detachThreat(linkedToModel, spoofShopper, shopper),
);

const ghost = threatId('threat-ghost');

describe('addThreat', () => {
  it('appends the threat to the register', () => {
    const next = modelOf(addThreat(registerModel, replay));
    expect(threatIds(next)).toEqual([...threatIds(registerModel), replay.id]);
  });

  it('accepts a threat linked to no element', () => {
    const unlinked = threatSchema.parse({ ...replayInput, elements: [] });
    expect(
      threatIn(modelOf(addThreat(registerModel, unlinked)), replay.id).elements,
    ).toEqual([]);
  });

  it('fails on an id the register already holds', () => {
    const clash = threatSchema.parse({
      ...replayInput,
      id: 'threat-spoof-shopper',
    });
    expect(errorOf(addThreat(registerModel, clash))).toEqual(
      OperationFailure.DuplicateThreatId({ threatId: spoofShopper }),
    );
  });

  it('advances the last issued number to the added threat', () => {
    expect(
      modelOf(addThreat(registerModel, replay)).lastIssuedThreatNumber,
    ).toBe(13);
  });

  it('fails on the number last issued', () => {
    const spent = threatSchema.parse({ ...replayInput, number: 12 });
    expect(errorOf(addThreat(registerModel, spent))).toEqual(
      OperationFailure.ReusedThreatNumber({ number: 12 }),
    );
  });

  it('fails on a number below the last issued, held or not', () => {
    const held = threatSchema.parse({ ...replayInput, number: 5 });
    expect(errorOf(addThreat(registerModel, held))).toEqual(
      OperationFailure.ReusedThreatNumber({ number: 5 }),
    );
    const gap = threatSchema.parse({ ...replayInput, number: 11 });
    expect(errorOf(addThreat(registerModel, gap))).toEqual(
      OperationFailure.ReusedThreatNumber({ number: 11 }),
    );
  });

  it('fails on a link to an unknown element', () => {
    const dangling = threatSchema.parse({
      ...replayInput,
      elements: ['element-ghost'],
    });
    expect(errorOf(addThreat(registerModel, dangling))).toEqual(
      OperationFailure.UnknownElement({
        elementId: elementId('element-ghost'),
      }),
    );
  });
});

describe('a threat operation with references checked later', () => {
  const dangling = threatSchema.parse({
    ...replayInput,
    elements: ['element-ghost'],
  });

  it('adds, replaces and attaches a threat naming an element the model does not hold yet, and leaves it unresolved', () => {
    const added = modelOf(addThreat(registerModel, dangling, 'later'));
    const replaced = modelOf(
      replaceThreat(
        registerModel,
        threatSchema.parse({
          ...threatIn(registerModel, 'threat-flood-checkout'),
          elements: ['element-ghost'],
        }),
        'later',
      ),
    );
    const attached = modelOf(
      attachThreat(
        registerModel,
        floodCheckout,
        elementId('element-ghost'),
        'later',
      ),
    );
    for (const model of [added, replaced, attached]) {
      expect(unresolvedReferences(model)).toEqual([
        expect.objectContaining({
          detail: {
            code: 'unknown-element-reference',
            parameters: { id: 'element-ghost' },
          },
        }),
      ]);
    }
  });

  it('still refuses a threat the register does not hold', () => {
    expect(
      errorOf(attachThreat(registerModel, ghost, shopper, 'later')),
    ).toEqual(OperationFailure.UnknownThreat({ threatId: ghost }));
  });
});

describe('removeThreat', () => {
  it('removes the threat from the register', () => {
    const next = modelOf(removeThreat(registerModel, spoofShopper));
    expect(threatIds(next)).not.toContain('threat-spoof-shopper');
  });

  it('unlinks the removed threat from a record that still links another', () => {
    const next = modelOf(removeThreat(registerModel, spoofShopper));
    expect(next.mitigations).toEqual([
      {
        ...registerModel.mitigations[0],
        threats: [threatId('threat-tamper-payment')],
      },
    ]);
  });

  it('culls every record whose only reference it was', () => {
    const next = modelOf(removeThreat(registerModel, spoofShopper));
    expect(next.assumptions).toEqual([]);
    const again = modelOf(
      removeThreat(next, threatId('threat-tamper-payment')),
    );
    expect(again.mitigations).toEqual([]);
  });

  it('keeps an assumption that applies to the model when its only threat goes', () => {
    const modelWide = drawnFixture({
      ...threatRegisterFixture,
      assumptions: [
        { ...threatRegisterFixture.assumptions[0], appliesToModel: true },
      ],
    });
    expect(modelOf(removeThreat(modelWide, spoofShopper)).assumptions).toEqual([
      { ...modelWide.assumptions[0], threats: [] },
    ]);
  });

  it('keeps a record that had no threat link before the removal', () => {
    const unlinked = drawnFixture({
      ...threatRegisterFixture,
      assumptions: [{ ...threatRegisterFixture.assumptions[0], threats: [] }],
    });
    expect(modelOf(removeThreat(unlinked, spoofShopper)).assumptions).toEqual(
      unlinked.assumptions,
    );
  });

  it('leaves the surviving numbers and the last issued number alone', () => {
    const next = modelOf(removeThreat(registerModel, spoofShopper));
    expect(threatNumbers(next)).toEqual([5, 9, 4, 7]);
    expect(next.lastIssuedThreatNumber).toBe(
      registerModel.lastIssuedThreatNumber,
    );
  });

  it('never lets the removed number be issued again', () => {
    const issued = modelOf(addThreat(registerModel, replay));
    const removed = modelOf(removeThreat(issued, replay.id));
    expect(threatIds(removed)).toEqual(threatIds(registerModel));
    expect(nextThreatNumber(issued)).toBe(14);
    expect(nextThreatNumber(removed)).toBe(14);
  });

  it('fails on a threat the register does not hold', () => {
    expect(errorOf(removeThreat(registerModel, ghost))).toEqual(
      OperationFailure.UnknownThreat({ threatId: ghost }),
    );
  });
});

describe('replaceThreat', () => {
  it('swaps the whole record in, keeping its place in the register', () => {
    const next = modelOf(replaceThreat(registerModel, editedFlood));
    expect(next.threats[3]).toEqual(editedFlood);
    expect(threatIds(next)).toEqual(threatIds(registerModel));
  });

  it('leaves the last issued number where it was', () => {
    expect(
      modelOf(replaceThreat(registerModel, editedFlood)).lastIssuedThreatNumber,
    ).toBe(registerModel.lastIssuedThreatNumber);
  });

  it('removes a threat whose replacement takes its last element', () => {
    const detached = threatSchema.parse({ ...editedFlood, elements: [] });
    expect(
      threatIds(modelOf(replaceThreat(registerModel, detached))),
    ).not.toContain('threat-flood-checkout');
  });

  it('carries the cascade of a removal when the replacement takes the last element', () => {
    const detachedSpoof = threatSchema.parse({
      ...threatIn(registerModel, spoofShopper),
      elements: [],
    });
    const next = modelOf(replaceThreat(registerModel, detachedSpoof));
    expect(next.mitigations).toEqual([
      { ...registerModel.mitigations[0], threats: [tamperPayment] },
    ]);
    expect(next.assumptions).toEqual([]);
  });

  it('keeps a threat whose replacement takes its last element and applies it to the model', () => {
    const scoped = threatSchema.parse({
      ...editedFlood,
      elements: [],
      appliesToModel: true,
    });
    expect(
      threatIn(modelOf(replaceThreat(registerModel, scoped)), floodCheckout),
    ).toEqual(scoped);
  });

  it('removes a threat on no element whose replacement takes its model link', () => {
    const unreferenced = threatSchema.parse({
      ...threatIn(linkedToModelAlone, spoofShopper),
      appliesToModel: false,
    });
    expect(
      threatIds(modelOf(replaceThreat(linkedToModelAlone, unreferenced))),
    ).not.toContain('threat-spoof-shopper');
  });

  it('keeps a threat already attached to nothing, whatever else the replacement changes', () => {
    const redescribed = threatSchema.parse({
      ...threatIn(registerModel, 'threat-model-drift'),
      title: 'Model drift, revisited',
      status: 'mitigated',
    });
    const next = modelOf(replaceThreat(registerModel, redescribed));
    expect(threatIn(next, 'threat-model-drift')).toEqual(redescribed);
  });

  it('fails on an id the register does not hold', () => {
    expect(errorOf(replaceThreat(registerModel, replay))).toEqual(
      OperationFailure.UnknownThreat({ threatId: replay.id }),
    );
  });

  it('fails on a changed number', () => {
    const renumbered = threatSchema.parse({ ...editedFlood, number: 13 });
    expect(errorOf(replaceThreat(registerModel, renumbered))).toEqual(
      OperationFailure.ChangedThreatNumber({
        threatId: floodCheckout,
        number: 13,
      }),
    );
  });

  it('fails on a link to an unknown element', () => {
    const dangling = threatSchema.parse({
      ...editedFlood,
      elements: ['element-ghost'],
    });
    expect(errorOf(replaceThreat(registerModel, dangling))).toEqual(
      OperationFailure.UnknownElement({
        elementId: elementId('element-ghost'),
      }),
    );
  });
});

describe('attachThreat', () => {
  it('links an element of any diagram to the threat', () => {
    const next = modelOf(attachThreat(registerModel, floodCheckout, ledger));
    expect(threatIn(next, 'threat-flood-checkout').elements).toEqual([
      'element-checkout',
      'element-ledger',
    ]);
  });

  it('links a canvas note, as it does any other kind', () => {
    const [threat] = withNote.threats;
    const next = modelOf(attachThreat(withNote, threat.id, note.id));
    expect(threatIn(next, threat.id).elements).toContain(note.id);
  });

  it('changes nothing when the element is already linked', () => {
    expect(modelOf(attachThreat(registerModel, spoofShopper, shopper))).toEqual(
      registerModel,
    );
  });

  it('fails on an unknown threat', () => {
    expect(errorOf(attachThreat(registerModel, ghost, shopper))).toEqual(
      OperationFailure.UnknownThreat({ threatId: ghost }),
    );
  });

  it('fails on an unknown element', () => {
    expect(
      errorOf(
        attachThreat(registerModel, spoofShopper, elementId('element-ghost')),
      ),
    ).toEqual(
      OperationFailure.UnknownElement({
        elementId: elementId('element-ghost'),
      }),
    );
  });
});

describe('detachThreat', () => {
  it('unlinks the element from a threat that keeps another', () => {
    const next = modelOf(detachThreat(registerModel, tamperPayment, checkout));
    expect(threatIn(next, 'threat-tamper-payment').elements).toEqual([
      'element-pay-flow',
    ]);
  });

  it('removes the threat when the detached element was its last', () => {
    const next = modelOf(detachThreat(registerModel, spoofShopper, shopper));
    expect(threatIds(next)).not.toContain('threat-spoof-shopper');
  });

  it('carries the cascade of a removal when it takes the last element', () => {
    const next = modelOf(detachThreat(registerModel, spoofShopper, shopper));
    expect(next.mitigations).toEqual([
      {
        ...registerModel.mitigations[0],
        threats: [tamperPayment],
      },
    ]);
    expect(next.assumptions).toEqual([]);
  });

  it('keeps an assumption that applies to the model when its only threat goes', () => {
    const modelWide = drawnFixture({
      ...threatRegisterFixture,
      assumptions: [
        { ...threatRegisterFixture.assumptions[0], appliesToModel: true },
      ],
    });
    expect(
      modelOf(detachThreat(modelWide, spoofShopper, shopper)).assumptions,
    ).toEqual([{ ...modelWide.assumptions[0], threats: [] }]);
  });

  it('keeps a threat that applies to the model when its last element goes, with its records', () => {
    expect(threatIn(linkedToModelAlone, spoofShopper)).toEqual({
      ...threatIn(linkedToModel, spoofShopper),
      elements: [],
    });
    expect(linkedToModelAlone.mitigations).toEqual(registerModel.mitigations);
    expect(linkedToModelAlone.assumptions).toEqual(registerModel.assumptions);
  });

  it('leaves the number of the threat it removed spent', () => {
    const next = modelOf(detachThreat(registerModel, spoofShopper, shopper));
    expect(next.lastIssuedThreatNumber).toBe(
      registerModel.lastIssuedThreatNumber,
    );
    expect(nextThreatNumber(next)).toBe(13);
  });

  it('keeps a threat that was attached to no element', () => {
    const next = modelOf(detachThreat(registerModel, spoofShopper, shopper));
    expect(threatIds(next)).toContain('threat-model-drift');
  });

  it('changes nothing when the element is not linked', () => {
    expect(modelOf(detachThreat(registerModel, spoofShopper, ledger))).toEqual(
      registerModel,
    );
  });

  it('fails on an unknown threat', () => {
    expect(errorOf(detachThreat(registerModel, ghost, shopper))).toEqual(
      OperationFailure.UnknownThreat({ threatId: ghost }),
    );
  });

  it('fails on an unknown element', () => {
    expect(
      errorOf(
        detachThreat(registerModel, spoofShopper, elementId('element-ghost')),
      ),
    ).toEqual(
      OperationFailure.UnknownElement({
        elementId: elementId('element-ghost'),
      }),
    );
  });
});

describe('linkThreatToModel', () => {
  it('applies the threat to the model and keeps its elements', () => {
    expect(linkedToModel.threats).toEqual(
      registerModel.threats.map((threat) =>
        threat.id === spoofShopper
          ? { ...threat, appliesToModel: true }
          : threat,
      ),
    );
  });

  it('returns the model it was given for a threat that already applies', () => {
    expect(modelOf(linkThreatToModel(linkedToModel, spoofShopper))).toBe(
      linkedToModel,
    );
  });

  it('refuses an unknown threat', () => {
    expect(errorOf(linkThreatToModel(registerModel, ghost))).toEqual(
      OperationFailure.UnknownThreat({ threatId: ghost }),
    );
  });
});

describe('unlinkThreatFromModel', () => {
  it('keeps a threat that still names an element, with that element', () => {
    expect(
      modelOf(unlinkThreatFromModel(linkedToModel, spoofShopper)).threats,
    ).toEqual(registerModel.threats);
  });

  it('removes a threat that names no element with the cascade of a removal, and droppedThreats names it', () => {
    const next = modelOf(
      unlinkThreatFromModel(linkedToModelAlone, spoofShopper),
    );
    expect(
      droppedThreats(linkedToModelAlone, next).map((threat) => threat.id),
    ).toEqual([spoofShopper]);
    expect(next.mitigations).toEqual([
      { ...registerModel.mitigations[0], threats: [tamperPayment] },
    ]);
    expect(next.assumptions).toEqual([]);
  });

  it('returns the model it was given for a threat that does not apply', () => {
    expect(modelOf(unlinkThreatFromModel(registerModel, spoofShopper))).toBe(
      registerModel,
    );
  });

  it('refuses an unknown threat', () => {
    expect(errorOf(unlinkThreatFromModel(registerModel, ghost))).toEqual(
      OperationFailure.UnknownThreat({ threatId: ghost }),
    );
  });
});

describe('droppedThreats', () => {
  it('names the threat a detach culled, and nothing else', () => {
    const next = modelOf(detachThreat(registerModel, spoofShopper, shopper));
    expect(
      droppedThreats(registerModel, next).map((threat) => threat.id),
    ).toEqual([spoofShopper]);
  });

  it('names nothing where the detached threat kept an element', () => {
    const next = modelOf(detachThreat(registerModel, tamperPayment, checkout));
    expect(droppedThreats(registerModel, next)).toEqual([]);
  });
});

describe('nextThreatNumber', () => {
  it('is one above the number last issued, not one above the highest held', () => {
    expect(threatNumbers(registerModel)).toEqual([2, 5, 9, 4, 7]);
    expect(nextThreatNumber(registerModel)).toBe(13);
  });

  it('is 1 for a register that has issued nothing', () => {
    expect(nextThreatNumber(emptyRegisterModel)).toBe(1);
  });
});

describe('threat operations', () => {
  operationContract({
    addThreat: {
      input: registerModel,
      run: (model) => addThreat(model, replay),
    },
    removeThreat: {
      input: registerModel,
      run: (model) => removeThreat(model, spoofShopper),
    },
    replaceThreat: {
      input: registerModel,
      run: (model) => replaceThreat(model, editedFlood),
    },
    attachThreat: {
      input: registerModel,
      run: (model) => attachThreat(model, floodCheckout, ledger),
    },
    nextThreatNumber: {
      input: registerModel,
      run: nextThreatNumber,
    },
    detachThreat: {
      input: registerModel,
      run: (model) => detachThreat(model, spoofShopper, shopper),
    },
    linkThreatToModel: {
      input: registerModel,
      run: (model) => linkThreatToModel(model, spoofShopper),
    },
    unlinkThreatFromModel: {
      input: linkedToModelAlone,
      run: (model) => unlinkThreatFromModel(model, spoofShopper),
    },
  });
});
