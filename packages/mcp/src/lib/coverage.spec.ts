import {
  elementsWithoutThreats,
  openThreatsBySeverity,
  threatCountByElement,
} from '@saerskriven/model';
import { coverage, renderCoverage } from './coverage.js';
import { drawingChecks, renderDrawingChecks } from './drawing-checks.js';
import {
  answerOf,
  featureCompleteFile,
  featureCompleteWorkspace,
  sharedTree,
} from './read-tools.fixtures.js';
import { readNamed } from './reading.js';

const workspace = featureCompleteWorkspace();

const reported = answerOf(coverage(workspace, {}));

const reading = answerOf(readNamed(workspace, undefined));

const { model } = reading;

describe('what saer_coverage reports', () => {
  it('lists the elements the model coverage query calls unanalyzed', () => {
    expect(reported.unanalyzed.map((row) => row.id)).toEqual(
      elementsWithoutThreats(model).map((element) => element.id),
    );
  });

  it('groups the open threats by every severity the model knows', () => {
    const grouped = openThreatsBySeverity(model);
    expect(reported.open.map((group) => [group.severity, group.count])).toEqual(
      Object.entries(grouped).map(([severity, threats]) => [
        severity,
        threats.length,
      ]),
    );
  });

  it('counts the threats of every element across every diagram', () => {
    expect(
      new Map(reported.perElement.map((row) => [row.id, row.threats])),
    ).toEqual(threatCountByElement(model));
  });

  it('reports the drawing problems of every diagram, and ends its text with them', () => {
    expect(reported.drawing).toEqual(drawingChecks(model));
    const drawn = renderDrawingChecks(reported.drawing);
    expect(renderCoverage(reported).slice(-drawn.length)).toEqual(drawn);
  });

  it('opens its text with the file, the format and the revision', () => {
    expect(renderCoverage(reported).slice(0, 3)).toEqual([
      `file: ${featureCompleteFile}`,
      'format: threat-dragon',
      `revision: ${reading.revision}`,
    ]);
  });
});

describe('the coverage of a model sharing elements', () => {
  it('lists each element once, with every diagram it is on', () => {
    const shared = answerOf(coverage(sharedTree(), {}));
    const ids = shared.perElement.map(({ id }) => id);
    expect(ids).toEqual([...new Set(ids)]);
    expect(
      shared.perElement.find(({ id }) => id === 'payments-api')?.diagrams,
    ).toEqual(['overview', 'payments']);
  });
});
