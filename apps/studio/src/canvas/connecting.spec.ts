import {
  boundaryElement,
  noteElement,
  openCanvas,
  requestFlow,
} from './canvas.fixtures.js';
import {
  endFlow,
  headTowards,
  commitFlowTarget,
  currentConnecting,
  startFlow,
} from './connecting.js';
import {
  actorElement,
  heldElements,
  processElement,
} from '../store/store.fixtures.js';

const atRest = { open: false, from: undefined, towards: undefined };

describe('startFlow', () => {
  it('opens the chooser on the selected element', () => {
    openCanvas([actorElement]);

    startFlow();

    expect(currentConnecting()).toEqual({
      open: true,
      from: actorElement,
      towards: undefined,
    });
  });

  it('starts nothing from a selection no flow can run from', () => {
    for (const selection of [
      [],
      [boundaryElement],
      [noteElement],
      [requestFlow],
    ]) {
      openCanvas(selection);

      startFlow();

      expect(currentConnecting().open).toBe(false);
    }
  });
});

describe('commitFlowTarget', () => {
  it('draws the flow from the element the command started at', () => {
    openCanvas([actorElement]);
    startFlow();

    const drew = commitFlowTarget(processElement, 'pointer');

    expect(drew).toBe(true);
    expect(heldElements()).toBe(7);
    expect(currentConnecting()).toEqual(atRest);
  });

  it('draws nothing where no flow is in progress', () => {
    openCanvas([actorElement]);

    const drew = commitFlowTarget(processElement, 'pointer');

    expect(drew).toBe(false);
    expect(heldElements()).toBe(6);
  });
});

describe('headTowards', () => {
  it('holds the target the list is on until the flow ends', () => {
    openCanvas([actorElement]);
    startFlow();

    headTowards(processElement);
    expect(currentConnecting().towards).toBe(processElement);

    endFlow();
    expect(currentConnecting()).toEqual(atRest);
    expect(heldElements()).toBe(6);
  });

  it('holds nothing where no flow is in progress', () => {
    openCanvas([actorElement]);

    headTowards(processElement);

    expect(currentConnecting()).toEqual(atRest);
  });
});
