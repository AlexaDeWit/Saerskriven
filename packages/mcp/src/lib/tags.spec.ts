import { committedText } from '@saerskriven/model/fixtures';
import { getThreat, renderThreatRecord } from './get-threat.js';
import { answerOf, treeHolding } from './read-tools.fixtures.js';
import { register, registerArgumentsSchema } from './register.js';
import {
  renderElementSearch,
  searchElements,
  searchElementsArgumentsSchema,
} from './search-elements.js';
import {
  renderThreatSearch,
  searchThreats,
  searchThreatsArgumentsSchema,
} from './search-threats.js';

const workspace = treeHolding(
  committedText('saerskriven', 'feature-complete.yaml'),
);

const threatsTagged = (tag: string, format: 'concise' | 'detailed') =>
  answerOf(
    searchThreats(
      workspace,
      searchThreatsArgumentsSchema.parse({ response_format: format, tag }),
    ),
  );

describe('the tags a read carries and filters by', () => {
  it('keep the threats carrying a tag or attached to an element carrying it, and list them on every row', () => {
    const kept = threatsTagged('release-2', 'concise');
    const all = answerOf(
      searchThreats(workspace, searchThreatsArgumentsSchema.parse({})),
    );
    const onBooking = all.threats
      .filter(
        (threat) =>
          threat.id === 'threat-spoofing' ||
          threat.elements.some((id) => id === 'process-booking'),
      )
      .map(({ id }) => id);
    expect(kept.threats.map(({ id }) => id)).toEqual(onBooking);
    expect(kept.threats[0]).toMatchObject({
      id: 'threat-spoofing',
      tags: ['release-2'],
    });
    expect(renderThreatSearch(kept)).toContain('    tags: "release-2"');
    expect(threatsTagged('Release-2', 'concise').threats).toEqual([]);
  });

  it('keep the elements carrying a tag, and list it in the text of a concise row', () => {
    const found = answerOf(
      searchElements(
        workspace,
        searchElementsArgumentsSchema.parse({ tag: 'Team: booking' }),
      ),
    );
    expect(found.elements.map(({ id }) => id)).toEqual(['process-booking']);
    expect(renderElementSearch(found)).toContain(
      '    tags: "release-2", "Team: booking"',
    );
  });

  it('are listed by the read of one threat', () => {
    expect(
      renderThreatRecord(
        answerOf(getThreat(workspace, { ref: 'threat-spoofing' })),
      ),
    ).toContain('tags: "release-2"');
  });

  it('narrow the register as saer render --tag does, saying so under its title', () => {
    const registered = answerOf(
      register(workspace, registerArgumentsSchema.parse({ tag: 'release-2' })),
    );
    const kept = threatsTagged('release-2', 'concise').threats.length;
    expect(registered.counts.matched).toBe(kept);
    expect(registered.markdown).toContain(
      'This register lists only the threats tagged "release-2"',
    );
    expect(registered.markdown).toContain('- **Tags**: release-2');
  });
});
