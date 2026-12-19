import { renderRegister } from '@saerskriven/render';
import { Result } from 'effect';
import { promptProseOf } from '../fixtures.js';
import { coverageOf, renderCoverage } from './coverage.js';
import { dataNotInstructions } from './preface.js';
import { PromptFailure, promptMessages } from './prompt-result.js';
import {
  answerOf,
  featureCompleteWorkspace,
  rootWorkspace,
  twoDiagramsWorkspace,
} from './read-tools.fixtures.js';
import { readNamed } from './reading.js';
import { reviewBrief, reviewModel } from './review-model.js';

describe('what review_model renders', () => {
  it.each([
    ['a Threat Dragon file', featureCompleteWorkspace()],
    ['a native file of two diagrams', twoDiagramsWorkspace()],
  ])('renders the coverage and the register of %s', (_name, workspace) => {
    const reading = answerOf(readNamed(workspace, undefined));
    const [data, brief] = promptProseOf(
      promptMessages(Result.getOrThrow(reviewModel(workspace, {}))),
    ).prose;
    expect(data?.split('\n')[0]).toEqual(dataNotInstructions);
    expect(data).toContain(
      renderCoverage(answerOf(coverageOf(reading, {}))).join('\n'),
    );
    expect(data).toContain(renderRegister(reading.model, 'en-CA'));
    expect(brief).toEqual(reviewBrief.join('\n'));
  });

  it('fails with no model where there is none to review', () => {
    expect(reviewModel(rootWorkspace(), {})).toEqual(
      Result.fail(PromptFailure.NoModel()),
    );
  });
});
