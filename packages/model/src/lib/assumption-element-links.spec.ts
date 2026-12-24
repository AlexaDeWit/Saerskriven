import { Result } from 'effect';
import {
  assumptionId,
  diagramId,
  drawnFixture,
  elementId,
  registerModel,
} from '../fixtures.js';
import {
  addAssumption,
  linkAssumptionToElement,
  replaceAssumption,
  unlinkAssumptionFromElement,
  unlinkAssumptionFromModel,
} from './assumption-operations.js';
import { assumptionSchema, type AssumptionInput } from './assumptions.js';
import { compareModels } from './compare.js';
import { placementOn } from './drawing.js';
import { removeElement } from './element-operations.js';
import {
  insertFragment,
  remapFragment,
  selectionFragment,
} from './fragment.js';
import { mergeElements } from './merge-operations.js';
import { threatRegisterFixture } from './model.fixtures.js';
import { OperationFailure } from './operation-failures.js';
import { errorOf, modelOf, operationContract } from './operations.fixtures.js';
import { parseModel, type Model } from './parse.js';
import { placeElement, unplaceElement } from './placement-operations.js';
import { droppedRecords } from './records.js';
import { threatFlags } from './threat-flags.js';

const adminPort = assumptionId('assumption-admin-port');
const pciScope = assumptionId('assumption-pci-scope');
const vault = elementId('element-vault');
const ledger = elementId('element-ledger');
const shopper = elementId('element-shopper');
const checkout = elementId('element-checkout');
const ghost = elementId('element-ghost');
const front = diagramId('diagram-front');

const adminPortInput: AssumptionInput = {
  id: 'assumption-admin-port',
  prose: 'The admin port listens on localhost only.',
  status: 'unconfirmed',
  threats: [],
  elements: ['element-vault'],
  appliesToModel: false,
};

const onVault = drawnFixture({
  ...threatRegisterFixture,
  assumptions: [...threatRegisterFixture.assumptions, adminPortInput],
});

const elementsOf = (model: Model, id: string) =>
  model.assumptions.find((assumption) => assumption.id === id)?.elements;

const held = (model: Model) => model.assumptions.map(({ id }) => id);

const vaultPlacement = placementOn(onVault.diagrams[1], vault);

const placedTwice =
  vaultPlacement === undefined
    ? onVault
    : modelOf(placeElement(onVault, front, vaultPlacement));

describe('an assumption that links elements', () => {
  it('is added with only an element link, and refused with a link to an element the model does not hold', () => {
    const added = modelOf(
      addAssumption(registerModel, assumptionSchema.parse(adminPortInput)),
    );
    expect(elementsOf(added, adminPort)).toEqual([vault]);
    expect(
      errorOf(
        addAssumption(
          registerModel,
          assumptionSchema.parse({ ...adminPortInput, elements: [ghost] }),
        ),
      ),
    ).toEqual(OperationFailure.UnknownElement({ elementId: ghost }));
  });

  it('is refused on replace with a link to an element the model does not hold', () => {
    expect(
      errorOf(
        replaceAssumption(
          onVault,
          assumptionSchema.parse({ ...adminPortInput, elements: [ghost] }),
        ),
      ),
    ).toEqual(OperationFailure.UnknownElement({ elementId: ghost }));
  });

  it('is culled by a replace that takes its last element link and leaves no other reference', () => {
    const next = modelOf(
      replaceAssumption(
        onVault,
        assumptionSchema.parse({ ...adminPortInput, elements: [] }),
      ),
    );
    expect(droppedRecords(onVault, next)).toEqual([
      { kind: 'assumption', id: adminPort },
    ]);
  });

  it('is not culled by taking its model link away while it links an element', () => {
    const scoped = modelOf(
      addAssumption(
        registerModel,
        assumptionSchema.parse({ ...adminPortInput, appliesToModel: true }),
      ),
    );
    const next = modelOf(unlinkAssumptionFromModel(scoped, adminPort));
    expect(elementsOf(next, adminPort)).toEqual([vault]);
  });

  it('fails parsing where an element link names nothing', () => {
    const parsed = parseModel({
      ...onVault,
      assumptions: [{ ...adminPortInput, elements: ['element-ghost'] }],
    });
    expect(Result.isFailure(parsed) ? parsed.failure.issues : []).toEqual([
      {
        path: ['assumptions', 0, 'elements', 0],
        detail: {
          code: 'unknown-element-reference',
          parameters: { id: 'element-ghost' },
        },
        record: adminPort,
      },
    ]);
  });

  it('raises no flag when invalidated and linked to no threat', () => {
    const invalidated = drawnFixture({
      ...threatRegisterFixture,
      assumptions: [{ ...adminPortInput, status: 'invalidated' }],
    });
    expect(
      invalidated.threats.flatMap((threat) => threatFlags(invalidated, threat)),
    ).not.toContain('rests-on-invalidated-assumption');
  });

  it('is compared on its element links', () => {
    const elsewhere = modelOf(
      linkAssumptionToElement(onVault, adminPort, ledger),
    );
    expect(compareModels(onVault, elsewhere).differences).toEqual([
      {
        register: 'assumption',
        id: adminPort,
        fields: [
          { field: 'elements', first: [vault], second: [ledger, vault] },
        ],
      },
    ]);
  });
});

describe('linkAssumptionToElement', () => {
  it('adds the element to the assumption links, once', () => {
    const next = modelOf(linkAssumptionToElement(onVault, pciScope, vault));
    expect(elementsOf(next, pciScope)).toEqual([vault]);
    expect(linkAssumptionToElement(next, pciScope, vault)).toEqual(
      Result.succeed(next),
    );
  });

  it('refuses an unknown element or an unknown assumption', () => {
    expect(errorOf(linkAssumptionToElement(onVault, pciScope, ghost))).toEqual(
      OperationFailure.UnknownElement({ elementId: ghost }),
    );
    const unknown = assumptionId('assumption-ghost');
    expect(errorOf(linkAssumptionToElement(onVault, unknown, vault))).toEqual(
      OperationFailure.UnknownAssumption({ assumptionId: unknown }),
    );
  });
});

describe('unlinkAssumptionFromElement', () => {
  it('culls the assumption when the element was its last reference, and droppedRecords names it', () => {
    const next = modelOf(
      unlinkAssumptionFromElement(onVault, adminPort, vault),
    );
    expect(held(next)).toEqual([pciScope]);
    expect(droppedRecords(onVault, next)).toEqual([
      { kind: 'assumption', id: adminPort },
    ]);
  });

  it('keeps an assumption that still links a threat', () => {
    const linked = modelOf(linkAssumptionToElement(onVault, pciScope, vault));
    const next = modelOf(unlinkAssumptionFromElement(linked, pciScope, vault));
    expect(next.assumptions).toEqual(onVault.assumptions);
  });

  it('returns the model it was given for an element not linked', () => {
    expect(unlinkAssumptionFromElement(onVault, adminPort, ledger)).toEqual(
      Result.succeed(onVault),
    );
  });

  it('refuses an unknown element', () => {
    expect(
      errorOf(unlinkAssumptionFromElement(onVault, adminPort, ghost)),
    ).toEqual(OperationFailure.UnknownElement({ elementId: ghost }));
  });
});

describe('an element link and the element', () => {
  it('goes with the element, culling an assumption it was the last reference of', () => {
    const next = modelOf(removeElement(onVault, vault));
    expect(held(next)).toEqual([pciScope]);
  });

  it('leaves an assumption that still links a threat, without the element', () => {
    const linked = modelOf(linkAssumptionToElement(onVault, pciScope, ledger));
    const next = modelOf(removeElement(linked, ledger));
    expect(elementsOf(next, pciScope)).toEqual([]);
    expect(next.assumptions).toContainEqual(
      expect.objectContaining({ id: pciScope }),
    );
  });

  it('culls an assumption whose threat and element both go with the element', () => {
    const linked = modelOf(linkAssumptionToElement(onVault, pciScope, shopper));
    expect(held(modelOf(removeElement(linked, shopper)))).toEqual([adminPort]);
  });

  it('keeps an assumption that applies to the model when its element goes', () => {
    const scoped = drawnFixture({
      ...threatRegisterFixture,
      assumptions: [{ ...adminPortInput, appliesToModel: true }],
    });
    expect(
      elementsOf(modelOf(removeElement(scoped, vault)), adminPort),
    ).toEqual([]);
  });

  it('holds on every diagram, so taking the element off one changes no link', () => {
    expect(placementOn(placedTwice.diagrams[0], vault)).toBeDefined();
    const next = modelOf(unplaceElement(placedTwice, front, vault));
    expect(next.assumptions).toEqual(onVault.assumptions);
  });

  it('moves to the kept element on a merge, once', () => {
    const both = modelOf(
      Result.flatMap(
        linkAssumptionToElement(onVault, adminPort, ledger),
        (linked) => linkAssumptionToElement(linked, adminPort, checkout),
      ),
    );
    const merged = modelOf(mergeElements(both, ledger, checkout));
    expect(elementsOf(merged, adminPort)).toEqual([vault, checkout]);
  });
});

const copied = (source: Model, target: Model) => {
  const fragment = Result.getOrThrow(
    selectionFragment(source, diagramId('diagram-back'), [vault]),
  );
  const remapped = Result.getOrThrow(
    remapFragment(fragment, 'pasted', { x: 20, y: 20 }, target),
  );
  return { fragment, remapped };
};

describe('an element link through copy and paste', () => {
  it('copies the assumptions a copied element carries, without a model link', () => {
    const scoped = drawnFixture({
      ...threatRegisterFixture,
      assumptions: [{ ...adminPortInput, appliesToModel: true }],
    });
    expect(copied(scoped, scoped).fragment.assumptions).toEqual([
      expect.objectContaining({
        id: adminPort,
        elements: [vault],
        threats: [],
        appliesToModel: false,
      }),
    ]);
  });

  it('links a pasted element to an identical assumption the target holds', () => {
    const { remapped } = copied(onVault, onVault);
    const inserted = Result.getOrThrow(
      insertFragment(onVault, diagramId('diagram-back'), remapped),
    );
    expect(held(inserted)).toEqual(held(onVault));
    expect(elementsOf(inserted, adminPort)).toEqual([
      vault,
      elementId('pasted:element-vault'),
    ]);
  });

  it('clones an assumption the target holds no identical one of', () => {
    const { remapped } = copied(onVault, registerModel);
    const inserted = Result.getOrThrow(
      insertFragment(registerModel, diagramId('diagram-back'), remapped),
    );
    expect(inserted.assumptions.at(-1)).toEqual(
      expect.objectContaining({
        id: assumptionId('pasted:assumption-admin-port'),
        elements: [elementId('pasted:element-vault')],
        appliesToModel: false,
      }),
    );
  });
});

describe('assumption element link operations', () => {
  operationContract({
    linkAssumptionToElement: {
      input: onVault,
      run: (model) => linkAssumptionToElement(model, pciScope, vault),
    },
    unlinkAssumptionFromElement: {
      input: onVault,
      run: (model) => unlinkAssumptionFromElement(model, adminPort, vault),
    },
    removeElement: {
      input: onVault,
      run: (model) => removeElement(model, vault),
    },
    mergeElements: {
      input: onVault,
      run: (model) => mergeElements(model, ledger, checkout),
    },
  });
});
