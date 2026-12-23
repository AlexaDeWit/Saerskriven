import { withinBudget } from './budget.js';
import {
  budgetedPage,
  readOnLines,
  renderCounts,
  searchLimits,
  type ResponseFormat,
} from './search.js';

const listing = Array.from(
  { length: searchLimits.concise + 10 },
  (unused, index) => index,
);

const pageFrom = (
  matched: readonly number[],
  page: { readonly response_format: ResponseFormat; readonly offset?: number },
) =>
  budgetedPage(
    matched,
    page.offset,
    searchLimits[page.response_format],
    (cut) => cut,
    () => [],
  );

const narrowing = ['`status`', '`query`'];

describe('one page of a listing', () => {
  it('starts at the first match where the call names no offset', () => {
    expect(pageFrom(listing, { response_format: 'concise' })).toEqual({
      rows: listing.slice(0, searchLimits.concise),
      counts: {
        matched: listing.length,
        offset: 0,
        returned: searchLimits.concise,
        truncated: true,
        nextOffset: searchLimits.concise,
      },
    });
  });

  it('carries the rest of the listing from the offset a cut page names', () => {
    const first = pageFrom(listing, { response_format: 'concise' });
    const next = pageFrom(listing, {
      response_format: 'concise',
      offset: first.counts.nextOffset,
    });
    expect([...first.rows, ...next.rows]).toEqual(listing);
    expect(next.counts).toEqual({
      matched: listing.length,
      offset: searchLimits.concise,
      returned: 10,
      truncated: false,
    });
  });

  it('names no next page for a listing that fills one page exactly', () => {
    expect(
      pageFrom(listing.slice(0, searchLimits.concise), {
        response_format: 'concise',
      }).counts,
    ).toEqual({
      matched: searchLimits.concise,
      offset: 0,
      returned: searchLimits.concise,
      truncated: false,
    });
  });

  it('names no next page for a page that ends at the last match', () => {
    const offset = listing.length - searchLimits.detailed;
    expect(
      pageFrom(listing, { response_format: 'detailed', offset }).counts,
    ).toEqual({
      matched: listing.length,
      offset,
      returned: searchLimits.detailed,
      truncated: false,
    });
  });

  it('carries nothing from an offset past the last match', () => {
    expect(
      pageFrom(listing, { response_format: 'detailed', offset: 500 }).counts,
    ).toEqual({
      matched: listing.length,
      offset: 500,
      returned: 0,
      truncated: false,
    });
  });
});

const rendered = (offset: number | undefined, format: 'concise' | 'detailed') =>
  renderCounts(
    pageFrom(listing, { response_format: format, offset }).counts,
    format,
    narrowing,
  );

describe('the counts a text result opens with', () => {
  it('names the count alone for a whole listing', () => {
    expect(
      renderCounts(
        pageFrom(listing.slice(0, 3), { response_format: 'concise' }).counts,
        'concise',
        narrowing,
      ),
    ).toEqual(['matches: 3']);
  });

  it('names the next offset and the narrowing arguments for a cut page', () => {
    expect(rendered(undefined, 'concise')).toEqual([
      'matches: 60, returned: 50, offset: 0',
      'Truncated. Use `offset` 50 for the next page. Narrow it with `status`, `query`.',
    ]);
  });

  it('offers the concise form to a detailed page that was cut', () => {
    expect(rendered(20, 'detailed')).toEqual([
      'matches: 60, returned: 20, offset: 20',
      'Truncated. Use `offset` 40 for the next page. Narrow it with `status`, `query`, or ask for the concise form.',
    ]);
  });

  it('says where the last page starts, and names no next page', () => {
    expect(rendered(50, 'concise')).toEqual([
      'matches: 60, returned: 10, offset: 50',
    ]);
  });
});

describe('a page cut by the read budget', () => {
  const wide = Array.from({ length: 30 }, (unused, index) =>
    String(index).padEnd(1500, '.'),
  );
  const pageAt = (offset?: number) =>
    budgetedPage(
      wide,
      offset,
      searchLimits.concise,
      (page) => page,
      (page) => page.rows,
    );

  it('stops where the next row would pass the budget, and names where it stopped', () => {
    const first = pageAt();
    expect(withinBudget(first.rows)).toBe(true);
    expect(withinBudget(wide.slice(0, first.counts.returned + 1))).toBe(false);
    expect(first.counts).toEqual({
      matched: wide.length,
      offset: 0,
      returned: first.rows.length,
      truncated: true,
      nextOffset: first.rows.length,
    });
  });

  it('reads on to the end from the offsets its pages carry', () => {
    const read: string[] = [];
    let offset: number | undefined = 0;
    while (offset !== undefined) {
      const page = pageAt(offset);
      read.push(...page.rows);
      offset = page.counts.nextOffset;
    }
    expect(read).toEqual(wide);
  });

  it('stops at its row limit first where the rows are small', () => {
    expect(
      budgetedPage(
        listing,
        0,
        searchLimits.detailed,
        (page) => page,
        (page) => page.rows.map(String),
      ).counts.returned,
    ).toBe(searchLimits.detailed);
  });
});

describe('the line saying a list stopped at the budget', () => {
  it('names how much of the list it holds and how to read on', () => {
    expect(
      readOnLines(
        { matched: 9, offset: 3, returned: 4, truncated: true, nextOffset: 7 },
        'divergences',
        'Read on.',
      ),
    ).toEqual(['divergences: 4 of 9, from offset 3. Read on.']);
  });

  it('names the offset a last page started from', () => {
    expect(
      readOnLines(
        { matched: 9, offset: 7, returned: 2, truncated: false },
        'divergences',
        'Read on.',
      ),
    ).toEqual(['divergences: 2 of 9, from offset 7.']);
  });

  it('is absent where the result holds the whole list', () => {
    expect(
      readOnLines(
        { matched: 2, offset: 0, returned: 2, truncated: false },
        'divergences',
        'Read on.',
      ),
    ).toEqual([]);
  });
});
