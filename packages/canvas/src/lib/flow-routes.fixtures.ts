/**
 * How long a spec that routes a hundred or more boxes with the default budget
 * is given, past the root `vitest.shared.mts` sets. Such a spec runs a few
 * million search states, under a second on an unloaded machine and about
 * five with coverage, but CI runs the canvas suites with coverage on shared
 * runners, where the 169-box spec took 31 seconds.
 */
export const crowdedRoutingTimeout = 60_000;

/**
 * How long a spec that routes hundreds or thousands of boxes, to show the
 * bound on the router's work and memory, is given, past the root
 * `vitest.shared.mts` sets. Laying out, merging and nudging that many boxes
 * and flows costs more than the searches: the two thousand nested notes take
 * under two seconds on an unloaded machine and nine with coverage, which CI's
 * shared runners stretch about sixfold.
 */
export const largeRoutingTimeout = 120_000;

/**
 * How long a spec that routes a few hundred flows with the default budget, to
 * show they keep clear of boxes, is given, past the root `vitest.shared.mts`
 * sets. Its searches take up about ten million states, four seconds on an
 * unloaded machine and thirty with coverage, which CI's shared runners stretch
 * about sixfold.
 */
export const fullBudgetRoutingTimeout = 300_000;
