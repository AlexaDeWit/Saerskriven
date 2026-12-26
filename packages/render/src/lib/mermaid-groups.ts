import { holdsPoint, type NodeBox } from '@saerskriven/canvas';
import type { Point } from '@saerskriven/model';

/** What a flowchart draws, by its Mermaid id, with the points that bound where the diagram draws it. */
export type GroupMember = {
  readonly id: string;
  readonly points: readonly Point[];
};

/** A trust boundary with the ids of what the file lists in it, and the box it is drawn as where it is one. */
export type GroupBoundary = GroupMember & {
  readonly box?: NodeBox | undefined;
  readonly listed: readonly string[];
};

/** The boundaries a flowchart can draw as groups, and the group each member stands in where it stands in one. */
export type MermaidGroups = {
  readonly shown: ReadonlySet<string>;
  readonly within: ReadonlyMap<string, string>;
};

/**
 * The boundaries as groups that nest or stand apart, since a flowchart draws
 * a node in one group. A boundary holds what is drawn wholly inside its box
 * and what the file lists in it, and all that a boundary it holds does. It
 * goes inside another that holds all of the same nodes and more, or the same
 * nodes and the boundary itself. Two that share a node and do not nest that
 * way are both left out, as is one that holds no node.
 */
export function mermaidGroups(
  boundaries: readonly GroupBoundary[],
  nodes: readonly GroupMember[],
): MermaidGroups {
  const reach = reachOf(boundaries, nodes);
  const known = new Set(nodes.map(({ id }) => id));
  const outermostFirst = boundaries
    .map(({ id }): Reached => {
      const reached = reach.get(id) ?? new Set();
      return {
        id,
        reached,
        held: [...reached].filter((one) => known.has(one)),
      };
    })
    .filter(({ held }) => held.length > 0);
  outermostFirst.sort(
    (one, other) =>
      other.held.length - one.held.length ||
      other.reached.size - one.reached.size,
  );
  const overlapping = overlaps(outermostFirst);
  const shown = new Set<string>();
  const within = new Map<string, string>();
  for (const { id, held } of outermostFirst) {
    if (overlapping.has(id)) {
      continue;
    }
    const around = within.get(held[0]);
    if (around !== undefined) {
      within.set(id, around);
    }
    for (const node of held) {
      within.set(node, id);
    }
    shown.add(id);
  }
  return { shown, within };
}

type Reached = {
  readonly id: string;
  readonly reached: ReadonlySet<string>;
  readonly held: readonly string[];
};

function reachOf(
  boundaries: readonly GroupBoundary[],
  nodes: readonly GroupMember[],
): ReadonlyMap<string, ReadonlySet<string>> {
  const members = [...boundaries, ...nodes];
  const known = new Set(members.map(({ id }) => id));
  const direct = new Map(
    boundaries.map(({ id, box, listed }) => [
      id,
      [
        ...listed.filter((one) => known.has(one)),
        ...members
          .filter(
            ({ points }) =>
              box !== undefined &&
              points.length > 0 &&
              points.every((point) => holdsPoint(box, point)),
          )
          .map((member) => member.id),
      ],
    ]),
  );
  return new Map(
    boundaries.map(({ id }) => {
      const reached = new Set<string>();
      const pending = [id];
      for (let at = pending.pop(); at !== undefined; at = pending.pop()) {
        for (const next of direct.get(at) ?? []) {
          if (next !== id && !reached.has(next)) {
            reached.add(next);
            pending.push(next);
          }
        }
      }
      return [id, reached];
    }),
  );
}

function overlaps(outermostFirst: readonly Reached[]): ReadonlySet<string> {
  const overlapping = new Set<string>();
  const holders = new Map<string, Reached[]>();
  for (const inner of outermostFirst) {
    const shared = new Map<Reached, number>();
    for (const node of inner.held) {
      const around = holders.get(node) ?? [];
      for (const outer of around) {
        shared.set(outer, (shared.get(outer) ?? 0) + 1);
      }
      holders.set(node, [...around, inner]);
    }
    for (const [outer, count] of shared) {
      const holdsMore = outer.held.length > inner.held.length;
      if (
        count < inner.held.length ||
        (!holdsMore &&
          (!outer.reached.has(inner.id) || inner.reached.has(outer.id)))
      ) {
        overlapping.add(outer.id).add(inner.id);
      }
    }
  }
  return overlapping;
}
