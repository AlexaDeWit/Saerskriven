import { optionName } from '../ui/option-text.js';
import { distinctLabels } from './distinct-labels.js';

describe('distinctLabels', () => {
  it('keeps a unique name as it is', () => {
    expect(
      distinctLabels([
        { id: 'a1', label: 'Ledger', unnamed: false },
        { id: 'b2', label: 'Queue', unnamed: false },
      ]),
    ).toEqual(
      new Map([
        ['a1', { label: 'Ledger' }],
        ['b2', { label: 'Queue' }],
      ]),
    );
  });

  it('adds the id to a repeated name and to a stand-in name', () => {
    const labels = distinctLabels([
      { id: 'a1', label: 'Ledger', unnamed: false },
      { id: 'b2', label: 'Ledger', unnamed: false },
      { id: 'c3', label: 'the store', unnamed: true },
    ]);
    expect(labels.get('a1')?.suffix).toContain('a1');
    expect(labels.get('b2')?.suffix).toContain('b2');
    expect(labels.get('c3')?.suffix).toContain('c3');
    expect(labels.get('a1')?.label).toBe('Ledger');
  });

  it('tells apart texts that open alike by the words from where each parts from the others', () => {
    const opening = 'The card data crosses this line on its';
    const note = (id: string, whole: string) => ({
      id,
      label: `${opening}…`,
      unnamed: false,
      whole,
    });
    const labels = distinctLabels([
      note('a1', `${opening} way to the acquiring bank.`),
      note('b2', `${opening} way to the acquirer, and back again before noon.`),
      note('c3', `${opening} way`),
      note('d4', `${opening}\n way`),
    ]);

    expect([...labels.values()].map(({ suffix }) => suffix)).toEqual([
      '…acquiring bank.',
      '…acquirer, and back again before noon.',
      '(c3)',
      '(d4)',
    ]);
  });

  it('falls back to the ids of the texts alone whose parting words are the same', () => {
    const labels = distinctLabels([
      ...['z q', 'y z q', 'y w'].map((end) => ({
        id: end,
        label: 'Same',
        unnamed: false,
        whole: `Same ${end}`,
      })),
      { id: 'a1', label: 'Ledger', unnamed: false },
    ]);

    expect([...labels.values()]).toEqual([
      { label: 'Same', suffix: '(z q)' },
      { label: 'Same', suffix: '(y z q)' },
      { label: 'Same', suffix: '…w' },
      { label: 'Ledger' },
    ]);
  });

  it('keeps an emoji whole where two texts part inside it', () => {
    const opening = 'a'.repeat(30);
    const labels = distinctLabels(
      ['👩‍💻', '👩‍🚀'].map((end) => ({
        id: end,
        label: opening,
        unnamed: false,
        whole: `${opening}${end}`,
      })),
    );

    expect([...labels.values()].map(({ suffix }) => suffix)).toEqual([
      '…👩‍💻',
      '…👩‍🚀',
    ]);
  });

  it('parts texts that hold no spaces at the character that differs', () => {
    const opening = '信用卡数据通过这条线路传输到收单银行并在中午之前返回';
    const labels = distinctLabels(
      ['甲', '乙'].map((end) => ({
        id: end,
        label: opening,
        unnamed: false,
        whole: `${opening}${end}`,
      })),
    );

    expect([...labels.values()].map(({ suffix }) => suffix)).toEqual([
      '…甲',
      '…乙',
    ]);
  });

  it('numbers every label where they still collide once normalized', () => {
    const labels = distinctLabels([
      { id: 'a1', label: 'Ledger (b2)', unnamed: false },
      { id: 'b2', label: 'Ledger', unnamed: true },
    ]);
    expect(new Set([...labels.values()].map(optionName)).size).toBe(2);
    expect(labels.get('a1')?.label).toMatch(/^1\b/u);
    expect(labels.get('b2')?.label).toMatch(/^2\b/u);
  });
});
