import { Result } from 'effect';
import { diagramId, elementId, validModel } from '../fixtures.js';
import { compareModels } from './compare.js';
import { moveElement, removeElement, setAccent } from './element-operations.js';
import type { Model } from './parse.js';

const sharedRecords =
  validModel.elements.length +
  validModel.threats.length +
  validModel.mitigations.length +
  validModel.assumptions.length;

const withThreat = (
  model: Model,
  change: Partial<Model['threats'][number]>,
): Model => ({
  ...model,
  threats: model.threats.map((threat) => ({ ...threat, ...change })),
});

describe('compareModels', () => {
  it('reports no difference between a model and itself, counting every record both hold', () => {
    expect(compareModels(validModel, validModel)).toEqual({
      shared: sharedRecords,
      differences: [],
    });
  });

  it('names each field a record of the same id disagrees on, with both values', () => {
    const disclosed = withThreat(validModel, {
      category: { methodology: 'STRIDE', category: 'information-disclosure' },
      severity: 'low',
    });
    expect(compareModels(validModel, disclosed).differences).toEqual([
      {
        register: 'threat',
        id: 'threat-tamper-order',
        fields: [
          {
            field: 'category',
            first: { methodology: 'STRIDE', category: 'tampering' },
            second: {
              methodology: 'STRIDE',
              category: 'information-disclosure',
            },
          },
          { field: 'severity', first: 'high', second: 'low' },
        ],
      },
    ]);
  });

  it("leaves out geometry, accents and a threat's number", () => {
    const main = diagramId('diagram-main');
    const api = elementId('element-api');
    const drawnElsewhere = Result.getOrThrow(
      Result.flatMap(
        moveElement(validModel, main, api, { x: 40, y: 0 }),
        (moved) => setAccent(moved, main, [api], 's2'),
      ),
    );
    expect(
      compareModels(validModel, withThreat(drawnElsewhere, { number: 7 }))
        .differences,
    ).toEqual([]);
  });

  it('compares a list of ids as a set, and only on the ids both models hold', () => {
    const withoutFlow = Result.getOrThrow(
      removeElement(validModel, elementId('element-order-flow')),
    );
    expect(compareModels(validModel, withoutFlow).differences).toEqual([]);
    const reordered = withThreat(validModel, {
      elements: [elementId('element-order-flow'), elementId('element-api')],
    });
    expect(compareModels(validModel, reordered).differences).toEqual([]);
    const detached = withThreat(validModel, {
      elements: [elementId('element-order-flow')],
    });
    expect(compareModels(validModel, detached).differences).toEqual([
      {
        register: 'threat',
        id: 'threat-tamper-order',
        fields: [
          {
            field: 'elements',
            first: ['element-api', 'element-order-flow'],
            second: ['element-order-flow'],
          },
        ],
      },
    ]);
  });

  it('reports a security fact one record leaves not recorded, and skips a record only one model holds', () => {
    const recorded: Model = {
      ...validModel,
      elements: validModel.elements.map((element) =>
        element.kind === 'store' ? { ...element, isEncrypted: false } : element,
      ),
      mitigations: [],
    };
    expect(compareModels(validModel, recorded)).toEqual({
      shared: sharedRecords - validModel.mitigations.length,
      differences: [
        {
          register: 'element',
          id: 'element-db',
          fields: [{ field: 'isEncrypted', first: undefined, second: false }],
        },
      ],
    });
  });

  it('counts a list holding no shared id as matching one that is not recorded', () => {
    const elsewhere: Model = {
      ...validModel,
      elements: validModel.elements.map((element) =>
        element.kind === 'flow'
          ? { ...element, trustBoundaryIds: [elementId('element-only-here')] }
          : element,
      ),
    };
    expect(compareModels(elsewhere, validModel).differences).toEqual([]);
    expect(compareModels(validModel, elsewhere).differences).toEqual([]);
  });

  it('leaves out scope and whether a record applies to the model, which each side decides', () => {
    const decidedElsewhere: Model = {
      ...withThreat(validModel, { appliesToModel: true }),
      elements: validModel.elements.map((element) => ({
        ...element,
        outOfScope: !element.outOfScope,
        reasonOutOfScope: 'Decided on the other side.',
      })),
      assumptions: validModel.assumptions.map((assumption) => ({
        ...assumption,
        appliesToModel: !assumption.appliesToModel,
      })),
    };
    expect(compareModels(validModel, decidedElsewhere).differences).toEqual([]);
  });

  it("compares a mitigation's title", () => {
    const retitled: Model = {
      ...validModel,
      mitigations: validModel.mitigations.map((mitigation) => ({
        ...mitigation,
        title: 'Mutual TLS',
      })),
    };
    expect(compareModels(validModel, retitled).differences).toEqual([
      {
        register: 'mitigation',
        id: 'mitigation-tls',
        fields: [
          {
            field: 'title',
            first: 'TLS on the order flow',
            second: 'Mutual TLS',
          },
        ],
      },
    ]);
  });
});
