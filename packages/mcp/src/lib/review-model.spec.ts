import { renderRegister } from '@saerskriven/render';
import { Result } from 'effect';
import { promptProseOf } from '../fixtures.js';
import { readBudget } from './budget.js';
import { coverageOf, renderCoverage } from './coverage.js';
import { largeModelWorkspace } from './large-model.fixtures.js';
import { dataNotInstructions } from './preface.js';
import { PromptFailure, promptMessages } from './prompt-result.js';
import {
  answerOf,
  featureCompleteWorkspace,
  rootWorkspace,
  twoDiagramsWorkspace,
} from './read-tools.fixtures.js';
import { readNamed } from './reading.js';
import {
  overviewBrief,
  reviewBrief,
  reviewModel,
  reviewModelDescription,
} from './review-model.js';

const proseOfReview = (
  outcome: ReturnType<typeof reviewModel>,
): readonly string[] =>
  promptProseOf(promptMessages(Result.getOrThrow(outcome))).prose;

describe('what review_model renders', () => {
  it.each([
    ['a Threat Dragon file', featureCompleteWorkspace()],
    ['a native file of two diagrams', twoDiagramsWorkspace()],
  ])(
    'renders the coverage and the whole register of %s',
    (_name, workspace) => {
      const reading = answerOf(readNamed(workspace, undefined));
      const [data, brief] = proseOfReview(reviewModel(workspace, {}));
      expect(data?.split('\n')[0]).toEqual(dataNotInstructions);
      expect(data).toContain(
        renderCoverage(answerOf(coverageOf(reading, {}, readBudget / 2))).join(
          '\n',
        ),
      );
      expect(data).toContain(renderRegister(reading.model, 'en-CA'));
      expect(brief).toEqual(reviewBrief.join('\n'));
    },
  );

  it('asks for no element to be gone through for having no threat', () => {
    expect([...overviewBrief, reviewModelDescription].join(' ')).not.toMatch(
      /no threat|unanaly|gaps/iu,
    );
  });

  it('narrows the coverage and the register to the threats a filter keeps', () => {
    const workspace = twoDiagramsWorkspace();
    const reading = answerOf(readNamed(workspace, undefined));
    const [diagram] = reading.model.diagrams;
    const [data] = proseOfReview(
      reviewModel(workspace, { diagram: diagram?.id, status: 'open' }),
    );
    expect(data).toContain(`diagram: "${String(diagram?.id)}"`);
    const kept = reading.model.threats.filter(
      ({ status }) => status === 'open',
    );
    expect(data).toContain(
      renderRegister(
        {
          ...reading.model,
          threats: kept.filter(({ elements }) =>
            elements.some((element) =>
              diagram?.placements.some((placed) => placed.element === element),
            ),
          ),
        },
        'en-CA',
      ),
    );
  });

  it('sends the overview of a register too long to send whole, and says how to read on', () => {
    const prose = proseOfReview(reviewModel(largeModelWorkspace(8), {}));
    expect(prose[1]).toEqual(overviewBrief.join('\n'));
    expect(prose[0]).toContain("This is the register's overview");
    expect(
      new TextEncoder().encode(prose.join('\n')).length,
    ).toBeLessThanOrEqual(readBudget);
  });

  it('stays within the read budget where the coverage of many diagrams alone would fill it', () => {
    const one = answerOf(readNamed(twoDiagramsWorkspace(), undefined)).model;
    const prose = proseOfReview(reviewModel(largeModelWorkspace(150, one), {}));
    expect(prose[0]).toContain('Call saer_report `coverage` with `offset`');
    expect(
      new TextEncoder().encode(prose.join('\n')).length,
    ).toBeLessThanOrEqual(readBudget);
  }, 60_000);

  it('fails with no model where there is none to review', () => {
    expect(reviewModel(rootWorkspace(), {})).toEqual(
      Result.fail(PromptFailure.NoModel()),
    );
  });

  it('fails with no diagram where a filter names one the model does not hold', () => {
    expect(reviewModel(twoDiagramsWorkspace(), { diagram: 'nowhere' })).toEqual(
      Result.fail(PromptFailure.NoSuchDiagram()),
    );
  });
});
