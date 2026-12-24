import {
  OperationFailure,
  linkAssumptionToModel,
  linkThreatToModel,
} from '@saerskriven/model';
import {
  assumptionId,
  drawnFixture,
  registerModel,
  threatId,
  validModelFixture,
} from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import { applyBatch, type BatchInput } from './batch.fixtures.js';
import { modelEditSchema } from './edits.js';

const applying = (model: typeof registerModel, edit: BatchInput) =>
  Result.getOrThrow(applyBatch(model, [edit]));

describe('a threat edit and the model link', () => {
  const spoofShopper = threatId('threat-spoof-shopper');
  const modelWide = Result.getOrThrow(
    linkThreatToModel(registerModel, spoofShopper),
  );
  const [plain] = registerModel.threats.filter(({ id }) => id === spoofShopper);
  const [held] = modelWide.threats.filter(({ id }) => id === spoofShopper);
  const { number: _issued, appliesToModel: _link, ...unstated } = held;

  const heldIn = (model: typeof registerModel) =>
    model.threats.find(({ id }) => id === spoofShopper);

  const added = (stated: object) =>
    applying(registerModel, {
      op: 'add_threat',
      threat: { ...unstated, id: 'threat-added', elements: [], ...stated },
    }).model.threats.at(-1);

  it('replace_threat keeps the model link a replacement states, so one naming no element keeps the threat', () => {
    const applied = applying(modelWide, {
      op: 'replace_threat',
      threat: { ...held, elements: [] },
    });

    expect(heldIn(applied.model)).toEqual({ ...held, elements: [] });
    expect(applied.culledThreats).toEqual([]);
  });

  it('replace_threat culls a threat whose replacement takes away its model link and names no element', () => {
    const applied = applying(modelWide, {
      op: 'replace_threat',
      threat: { ...held, elements: [], appliesToModel: false },
    });

    expect(heldIn(applied.model)).toBeUndefined();
    expect(applied.culledThreats).toEqual([held]);
  });

  it('replace_threat is refused where it leaves the model link unstated', () => {
    expect(
      modelEditSchema.safeParse({ op: 'replace_threat', threat: unstated })
        .success,
    ).toBe(false);
  });

  it('add_threat adds a threat that applies to the model where the edit says so, and one that does not where it is left out', () => {
    expect(added({ appliesToModel: true })).toMatchObject({
      id: 'threat-added',
      elements: [],
      appliesToModel: true,
    });
    expect(added({})?.appliesToModel).toBe(false);
  });

  it('replace_threat sets and clears the model link, and keeps the elements', () => {
    const linked = applying(registerModel, {
      op: 'put',
      record: 'threat',
      id: spoofShopper,
      appliesToModel: true,
    });
    expect(heldIn(linked.model)).toEqual(held);

    const unlinked = applying(linked.model, {
      op: 'put',
      record: 'threat',
      id: spoofShopper,
      appliesToModel: false,
    });
    expect(heldIn(unlinked.model)).toEqual(plain);
    expect(unlinked.culledThreats).toEqual([]);
  });

  it('replace_threat culls, with a threat that loses its last reference, the records left on no threat', () => {
    const loose = applying(modelWide, {
      op: 'replace_threat',
      threat: { ...held, elements: [] },
    }).model;
    const onModelAlone = heldIn(loose);

    const applied = applying(loose, {
      op: 'put',
      record: 'threat',
      id: spoofShopper,
      appliesToModel: false,
    });

    expect(heldIn(applied.model)).toBeUndefined();
    expect(applied.culledThreats).toEqual([onModelAlone]);
    expect(applied.culled).toEqual([
      { kind: 'assumption', id: 'assumption-pci-scope' },
    ]);
  });

  it('replace_threat refuses a threat the model does not hold', () => {
    expect(
      applyBatch(registerModel, [
        { op: 'replace_threat', threat: { ...held, id: 'threat-missing' } },
      ]),
    ).toEqual(
      Result.fail({
        index: 0,
        failure: OperationFailure.UnknownThreat({
          threatId: threatId('threat-missing'),
        }),
      }),
    );
  });
});

describe('replace_assumption', () => {
  const managedDb = assumptionId('assumption-managed-db');
  const modelWide = Result.getOrThrow(
    linkAssumptionToModel(
      drawnFixture({
        ...validModelFixture,
        assumptions: validModelFixture.assumptions.map((assumption) => ({
          ...assumption,
          threats: [],
        })),
      }),
      managedDb,
    ),
  );
  const replacing = (appliesToModel: boolean) =>
    Result.getOrThrow(
      applyBatch(modelWide, [
        {
          op: 'replace_assumption',
          assumption: {
            id: managedDb,
            prose: 'Reworded.',
            status: 'valid',
            threats: [],
            elements: [],
            appliesToModel,
          },
        },
      ]),
    );

  it('keeps the model link a replacement states', () => {
    const applied = replacing(true);
    expect(applied.model.assumptions).toEqual([
      { ...modelWide.assumptions[0], prose: 'Reworded.' },
    ]);
    expect(applied.culled).toEqual([]);
  });

  it('culls an assumption whose replacement takes away its model link and links no threat', () => {
    const applied = replacing(false);
    expect(applied.model.assumptions).toEqual([]);
    expect(applied.culled).toEqual([{ kind: 'assumption', id: managedDb }]);
  });

  it('is refused where it leaves the model link unstated', () => {
    expect(
      modelEditSchema.safeParse({
        op: 'replace_assumption',
        assumption: {
          id: managedDb,
          prose: 'Reworded.',
          status: 'valid',
          threats: [],
          elements: [],
        },
      }).success,
    ).toBe(false);
  });
});
