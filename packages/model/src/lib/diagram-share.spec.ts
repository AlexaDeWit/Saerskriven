import { Result } from 'effect';
import {
  assumptionOf,
  diagramId,
  mitigationOf,
  sharedModel,
  threatOf,
} from '../fixtures.js';
import { diagramShare, type DiagramShare } from './fragment.js';
import type { Model } from './parse.js';

const model: Model = {
  ...sharedModel,
  threats: [
    ...sharedModel.threats,
    threatOf({ number: 3, elements: ['payments-api', 'customer'] }),
    threatOf({ number: 4, appliesToModel: true }),
    threatOf({ number: 5, elements: ['customer'] }),
  ],
  lastIssuedThreatNumber: 5,
  mitigations: [
    mitigationOf({
      id: 'mitigation-both',
      threats: ['threat-charge-replay', 'threat-5'],
    }),
    mitigationOf({ id: 'mitigation-overview', threats: ['threat-5'] }),
  ],
  assumptions: [
    assumptionOf({
      id: 'assumption-model',
      threats: ['threat-5'],
      appliesToModel: true,
    }),
    assumptionOf({ id: 'assumption-overview', threats: ['threat-5'] }),
    assumptionOf({ id: 'assumption-api', threats: ['threat-card-data'] }),
  ],
};

const shared = (diagram: string): DiagramShare =>
  Result.getOrThrow(diagramShare(model, diagramId(diagram)));

const zone = (share: DiagramShare) =>
  share.model.elements.find(({ id }) => id === 'payments-zone');

const ids = (records: readonly { readonly id: string }[]): string[] =>
  records.map(({ id }) => id);

describe('diagramShare', () => {
  it('holds the one diagram and the elements it places, in the order it places them', () => {
    const { model: payments } = shared('payments');
    expect(payments.diagrams).toEqual([model.diagrams[1]]);
    expect(ids(payments.elements)).toEqual([
      'payments-zone',
      'fraud-check',
      'payments-api',
      'card-vault',
      'legend',
      'charge',
      'score',
    ]);
  });

  it('restricts a relationship list to the elements the diagram places', () => {
    expect(zone(shared('payments'))).toMatchObject({
      containedElements: ['payments-api', 'card-vault'],
      crossingFlows: [],
    });
    expect(zone(shared('overview'))).toMatchObject({
      containedElements: ['payments-api'],
      crossingFlows: ['card-details'],
    });
  });

  it('frees an end drawn away from its element where it was drawn', () => {
    const overview = shared('overview');
    const charge = overview.model.elements.find(({ id }) => id === 'charge');
    expect(charge).toMatchObject({
      source: { kind: 'attached', element: 'payments-api' },
      target: { kind: 'free' },
    });
    expect(
      overview.model.diagrams[0].placements.find(
        ({ element }) => element === 'charge',
      ),
    ).toMatchObject({ target: { position: { x: 680, y: 210 } } });
    expect(overview.freedEnds).toBe(1);
    expect(shared('payments').freedEnds).toBe(0);
  });

  it('carries a threat naming the diagram, cut to it, and one on the model', () => {
    const { model: payments } = shared('payments');
    expect(
      payments.threats.map(({ id, number, elements, appliesToModel }) => ({
        id,
        number,
        elements,
        appliesToModel,
      })),
    ).toEqual([
      {
        id: 'threat-card-data',
        number: 1,
        elements: ['payments-api'],
        appliesToModel: false,
      },
      {
        id: 'threat-charge-replay',
        number: 2,
        elements: ['charge'],
        appliesToModel: false,
      },
      {
        id: 'threat-3',
        number: 3,
        elements: ['payments-api'],
        appliesToModel: false,
      },
      { id: 'threat-4', number: 4, elements: [], appliesToModel: true },
    ]);
    expect(payments.lastIssuedThreatNumber).toBe(5);
  });

  it('carries the records linked to a threat that travels, cut to those', () => {
    const { model: payments } = shared('payments');
    expect(payments.mitigations).toEqual([
      { ...model.mitigations[0], threats: ['threat-charge-replay'] },
    ]);
    expect(payments.assumptions).toEqual([
      { ...model.assumptions[0], threats: [] },
      model.assumptions[2],
    ]);
  });

  it('counts what it carries for the model and what it leaves out', () => {
    const { model: _, ...counts } = shared('payments');
    expect(counts).toEqual({
      freedEnds: 0,
      modelThreats: 1,
      modelAssumptions: 1,
      left: {
        diagrams: 1,
        elements: 4,
        threats: 1,
        mitigations: 1,
        assumptions: 1,
      },
    });
  });

  it('keeps the metadata, its description included', () => {
    const described = {
      ...model,
      metadata: { ...model.metadata, description: 'All of it.' },
    };
    expect(
      Result.getOrThrow(diagramShare(described, diagramId('payments'))).model
        .metadata,
    ).toEqual(described.metadata);
  });

  it('gives a model of one diagram back as it is, with nothing left out', () => {
    const one = Result.getOrThrow(
      diagramShare(shared('payments').model, diagramId('payments')),
    );
    expect(one.model).toEqual(shared('payments').model);
    expect(one.left).toEqual({
      diagrams: 0,
      elements: 0,
      threats: 0,
      mitigations: 0,
      assumptions: 0,
    });
  });

  it('refuses a diagram the model does not hold', () => {
    expect(diagramShare(model, diagramId('missing'))).toEqual(
      Result.fail(
        expect.objectContaining({
          _tag: 'UnknownDiagram',
          diagramId: 'missing',
        }),
      ),
    );
  });
});
