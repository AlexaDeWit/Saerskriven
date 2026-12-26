import type { Model } from '@saerskriven/model';
import {
  assumptionOf,
  mitigationOf,
  modelFrom,
  threatOf,
} from '@saerskriven/model/fixtures';
import type { RootContent } from 'mdast';
import {
  badgesIn,
  modelSectionIn,
  recordItems,
  scopedAssumptionsModel,
  sectionItems,
  textOf,
  threatSectionsIn,
} from './register-tree.fixtures.js';
import { registerDocument } from './register-tree.js';

const linksIn = (nodes: readonly RootContent[]): readonly string[] =>
  nodes.flatMap((node) =>
    node.type === 'link'
      ? [node.url]
      : 'children' in node
        ? linksIn(node.children)
        : [],
  );

const flagsBySection = (model: Model) =>
  threatSectionsIn(registerDocument(model, 'en-CA')).map((section) =>
    badgesIn(section).filter((badge) => badge.kind === 'flag'),
  );

const sharedItem = (
  fields: Partial<Parameters<typeof mitigationOf>[0]>,
  options: Parameters<typeof registerDocument>[2] = {},
) => {
  const model = modelFrom({
    threats: [
      threatOf({ number: 3, tags: ['kept'] }),
      threatOf({ number: 2, tags: ['kept'] }),
      threatOf({ number: 1 }),
    ],
    mitigations: [
      mitigationOf({
        id: 'mitigation-a',
        threats: ['threat-3', 'threat-1', 'threat-2'],
        ...fields,
      }),
    ],
  });
  return threatSectionsIn(registerDocument(model, 'en-CA', options)).map(
    (section) => recordItems(section, 'Mitigations')[0],
  );
};

describe('registerDocument', () => {
  describe('the assumptions that apply to the model', () => {
    const model = scopedAssumptionsModel;

    it('also list under a threat they link, and leave out an assumption that does not apply to the model', () => {
      const tree = registerDocument(model, 'en-CA');
      expect(
        sectionItems(modelSectionIn(tree)).map((item) =>
          textOf(item.children.slice(1)),
        ),
      ).toEqual(['model only', 'model and threat']);
      expect(
        threatSectionsIn(tree).map((section) =>
          recordItems(section, 'Assumptions').map((item) =>
            textOf(item.children),
          ),
        ),
      ).toEqual([
        [
          'Validthreat only',
          'Unconfirmed "model and threat" (see "Assumptions that apply to the model")',
        ],
        [],
      ]);
    });

    it('carry no flag, and raise none on a threat', () => {
      const tree = registerDocument(model, 'en-CA');
      expect(
        badgesIn(modelSectionIn(tree)).filter((badge) => badge.kind === 'flag'),
      ).toEqual([]);
      expect(
        badgesIn(tree.children).filter((badge) => badge.kind === 'flag'),
      ).toEqual([]);
    });
  });

  describe('a record listed in several places', () => {
    it('is written in full under its lowest threat number, and links to it from the others by its title', () => {
      const [first, second, third] = sharedItem({
        title: 'Signed callbacks',
        prose: 'Every callback carries a signature.',
        links: [{ label: 'Runbook', url: 'https://wiki.test/run' }],
      });
      expect(textOf(first.children)).toContain(
        'Every callback carries a signature.',
      );
      expect(textOf(first.children)).toContain('wiki.test');
      for (const other of [second, third]) {
        expect(textOf(other.children)).toBe(
          'Proposed Signed callbacks (see threat 1)',
        );
        expect(linksIn(other.children)).toEqual(['#threat-1']);
      }
    });

    it('is written in full under the first threat a tag keeps', () => {
      const [first, second] = sharedItem({ prose: 'alpha' }, { tag: 'kept' });
      expect(textOf(first.children)).toBe('Proposedalpha');
      expect(textOf(second.children)).toBe('Proposed "alpha" (see threat 2)');
    });

    it.each([
      ['a heading', '# Signed callbacks\n\nMore.', 'Signed callbacks'],
      ['a code block', '```\nufw deny 22\n```', 'ufw deny 22'],
      ['a table', '| Port |\n| --- |\n| 22 |', 'Port'],
      ['an HTML comment', '<!-- locked -->', '<!-- locked -->'],
      ['after an HTML comment', '<!-- locked -->\n\nZones.', 'Zones.'],
      ['an image', '![Trust zones](zones.png)', 'Trust zones'],
      ['an unnamed image', '![](zones.png)\n\nZones.', 'Zones.'],
      ['a definition', '[zones]: zones.png', '[zones]: zones.png'],
      ['tags', 'Strips <script> tags.', 'Strips <script> tags.'],
      ['one long word', `See ${'x'.repeat(90)}`, `See ${'x'.repeat(55)}…`],
    ])('is named by its opening words where they are %s', (_, prose, words) => {
      const [, second] = sharedItem({ prose });
      expect(textOf(second.children)).toBe(
        `Proposed "${words}" (see threat 1)`,
      );
    });

    it('is named by the opening words of its prose where it has no title, without their Markdown, cut at a word', () => {
      const [, second] = sharedItem({
        prose:
          'The **operator** runs `saer` on a machine that only they control, behind a lock.\n\nMore.',
      });
      expect(textOf(second.children)).toBe(
        'Proposed "The operator runs saer on a machine that only they…" (see threat 1)',
      );
    });

    it('keeps the opening words whole where the prose itself ends on an ellipsis', () => {
      const [, second] = sharedItem({ prose: 'Trust the network…' });
      expect(textOf(second.children)).toBe(
        'Proposed "Trust the network…" (see threat 1)',
      );
    });

    it('is named by its status alone where it holds neither title nor prose', () => {
      const [, second] = sharedItem({});
      expect(textOf(second.children)).toBe('Proposed (see threat 1)');
    });
  });

  it('calls a threat with no title by its number, in the overview and in its heading', () => {
    const { children } = registerDocument(
      modelFrom({ threats: [threatOf({ number: 3, title: ' ' })] }),
      'en-CA',
    );
    const [, row] = children.flatMap((node) =>
      node.type === 'table' ? node.children : [],
    );
    expect(textOf(row.children[1].children)).toBe('Threat 3');
    expect(
      children.flatMap((node) =>
        node.type === 'heading' ? [textOf(node.children)] : [],
      ),
    ).toContain('Threat 3');
  });

  describe("a threat's flags", () => {
    it('carries a badge for each flag the model derives, and none where there is none', () => {
      const model = modelFrom({
        threats: [
          threatOf({ number: 1, status: 'mitigated' }),
          threatOf({ number: 2 }),
          threatOf({ number: 3, status: 'mitigated' }),
        ],
        mitigations: [
          mitigationOf({
            id: 'mitigation-a',
            threats: ['threat-3'],
            status: 'implemented',
          }),
        ],
        assumptions: [
          assumptionOf({
            id: 'assumption-a',
            threats: ['threat-1', 'threat-3'],
            status: 'invalidated',
          }),
        ],
      });
      expect(flagsBySection(model)).toEqual([
        [
          { kind: 'flag', value: 'mitigated-without-implemented-work' },
          { kind: 'flag', value: 'rests-on-invalidated-assumption' },
        ],
        [],
        [{ kind: 'flag', value: 'rests-on-invalidated-assumption' }],
      ]);
    });
  });
});
