import { renderRegister, renderRegisterOverview } from '@saerskriven/render';
import { withinBudget } from './budget.js';
import { largeModelWorkspace } from './large-model.fixtures.js';
import {
  answerOf,
  featureCompleteFile,
  featureCompleteWorkspace,
  refusalOf,
} from './read-tools.fixtures.js';
import { readNamed } from './reading.js';
import { register, renderRegisterResult } from './register.js';

const workspace = featureCompleteWorkspace();

const byNumber = <Threat extends { readonly number: number }>(
  threats: readonly Threat[],
): Threat[] => {
  const ordered = [...threats];
  ordered.sort((one, other) => one.number - other.number);
  return ordered;
};

describe('what the register report writes', () => {
  it('carries the markdown the render package writes for the model', () => {
    const model = answerOf(readNamed(workspace, undefined)).model;
    expect(answerOf(register(workspace, {})).markdown).toEqual(
      renderRegister(model, 'en-CA'),
    );
  });

  it('opens its text with the reading before the document itself', () => {
    const rendered = renderRegisterResult(answerOf(register(workspace, {})));
    expect(rendered[0]).toEqual(`file: ${featureCompleteFile}`);
    expect(rendered.at(-1)).toEqual(answerOf(register(workspace, {})).markdown);
  });
});

describe('the register report narrowed by filters', () => {
  it('writes the register of only the threats the filters keep', () => {
    const model = answerOf(readNamed(workspace, undefined)).model;
    const kept = model.threats.filter(({ status }) => status === 'open');
    const answer = answerOf(register(workspace, { status: 'open' }));
    expect(answer.form).toBe('whole');
    expect(answer.counts.matched).toBe(kept.length);
    expect(answer.markdown).toEqual(
      renderRegister({ ...model, threats: kept }, 'en-CA'),
    );
  });

  it('refuses a diagram the model does not hold', () => {
    expect(refusalOf(register(workspace, { diagram: 'nowhere' }))[0]).toBe(
      'The model holds no diagram named "nowhere".',
    );
  });
});

describe('the register of a model of many systems', () => {
  const large = largeModelWorkspace(4);
  const first = answerOf(register(large, {}));

  it('comes as its overview, within the read budget, where the whole would pass it', () => {
    expect(first.form).toBe('overview');
    expect(withinBudget(renderRegisterResult(first))).toBe(true);
    expect(first.markdown).toEqual(
      renderRegisterOverview(
        {
          ...answerOf(readNamed(large, undefined)).model,
          threats: byNumber(
            answerOf(readNamed(large, undefined)).model.threats,
          ).slice(0, first.counts.returned),
        },
        'en-CA',
      ),
    );
    expect(renderRegisterResult(first)).toContain(
      'Narrow it with `diagram`, `element`, `status`, `severity` or `tag`, or read one threat in full with saer_get.',
    );
  });

  it('reads on through the overview from the offset a page carries', () => {
    expect(first.counts.nextOffset).toBeDefined();
    const next = answerOf(register(large, { offset: first.counts.nextOffset }));
    expect(next.form).toBe('overview');
    expect(next.counts.offset).toBe(first.counts.returned);
  });

  it('says a page past the last threat holds none', () => {
    const past = answerOf(register(large, { offset: first.counts.matched }));
    expect(past.counts.returned).toBe(0);
    expect(renderRegisterResult(past)).toContain(
      `This page of the register's overview holds no threat: ${String(first.counts.matched)} threats are kept, and offset ${String(first.counts.matched)} is past them.`,
    );
  });

  it('says no threat is kept where the filters match none', () => {
    const none = answerOf(register(large, { status: 'eliminated', offset: 1 }));
    expect(none.form).toBe('overview');
    expect(none.counts.matched).toBe(0);
    expect(renderRegisterResult(none)).toContain(
      'No threat of the model is kept here.',
    );
    expect(none.markdown).not.toContain('records no threats');
  });

  it('claims the whole register is too long only of the first page', () => {
    expect(renderRegisterResult(first).join('\n')).toContain(
      'since the whole register of these threats would not fit within 16 KB here',
    );
    const small = answerOf(register(workspace, { offset: 1 }));
    expect(small.form).toBe('overview');
    expect(renderRegisterResult(small).join('\n')).not.toContain(
      'would not fit',
    );
  });

  it('writes the whole register again once the filters keep few enough threats', () => {
    const model = answerOf(readNamed(large, undefined)).model;
    const [one] = model.threats;
    const narrowed = answerOf(register(large, { element: one?.elements[0] }));
    expect(narrowed.form).toBe('whole');
  });
});
