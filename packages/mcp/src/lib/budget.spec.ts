import {
  readBudget,
  rowsWithinBudget,
  textBytes,
  withinBudget,
} from './budget.js';
import { prefaced } from './preface.js';

const line = 'x'.repeat(1023);

const lines = (rows: number): readonly string[] =>
  Array.from({ length: rows }, () => line);

describe('the read budget', () => {
  it('counts the bytes of the text as sent, its data line included', () => {
    expect(textBytes(['å'])).toBe(
      new TextEncoder().encode(prefaced(['å'])).length,
    );
  });

  it('holds a text of exactly the budget and no more', () => {
    const open = textBytes([]);
    expect(withinBudget(['y'.repeat(readBudget - open - 1)])).toBe(true);
    expect(withinBudget(['y'.repeat(readBudget - open)])).toBe(false);
  });
});

describe('the rows a result carries within the budget', () => {
  it('keeps every row of a result that fits', () => {
    expect(rowsWithinBudget(3, lines)).toBe(3);
  });

  it('keeps the most rows that fit, a kilobyte each', () => {
    const rows = rowsWithinBudget(40, lines);
    expect(withinBudget(lines(rows))).toBe(true);
    expect(withinBudget(lines(rows + 1))).toBe(false);
  });

  it('keeps one row that alone passes the budget, so a page moves on', () => {
    expect(rowsWithinBudget(5, () => ['z'.repeat(readBudget)])).toBe(1);
  });

  it('keeps nothing of nothing', () => {
    expect(rowsWithinBudget(0, lines)).toBe(0);
  });
});
