import { reversed, type Point } from '@saerskriven/model';
import { snapped, snappedUp } from './snapping.js';
import { sortedBy } from './sorted.js';
import { gridSpacing } from './tokens.js';

/** The way the flows of a layout run: from left to right, or from top to bottom. */
export type LayoutDirection = 'right' | 'down';

/** What stands for the end of a link that is none of the boxes laid out. */
export const outside = -2;

/** A width and a height in canvas units. */
export type Extent = { readonly w: number; readonly h: number };

/**
 * A flow between two of the boxes laid out, by their place in the list, or
 * between one of them and {@link outside}, with the room its label takes.
 */
export type LayerLink = {
  readonly from: number;
  readonly to: number;
  readonly label: Extent;
};

/** Work counted in steps toward a total, which a layout adds its own to. */
export type Work = { steps: number; readonly total: number };

/** Where a layout puts each box, from its own top left corner, and its size. */
export type LayeredLayout = {
  readonly at: readonly Point[];
  readonly size: Extent;
};

const unlayered = -1;

const nodeGap = gridSpacing * 2;

const dummyGap = gridSpacing;

const leastLayerGap = gridSpacing * 4;

const mostLayerGap = gridSpacing * 12;

const labelMargin = gridSpacing * 2;

const sweepRounds = 24;

const steadyRounds = 3;

const balanceRounds = 8;

const sweepShare = 3 / 4;

const dummyCost = 64;

type LayerNode = {
  readonly along: number;
  readonly across: number;
  readonly dummy: boolean;
  readonly key: number;
  layer: number;
};

type Segment = {
  readonly upper: number;
  readonly lower: number;
  readonly weight: number;
};

/**
 * The boxes in layers along `direction`: each link runs from one layer to a
 * later one where the links allow, the order within each layer is chosen to
 * cross few links, and each box is drawn level with those it is linked to
 * where room allows. A box linked from {@link outside} and from no other box
 * is in the first layer, and one linked to it and to no other box in the last,
 * unless it is linked from outside alone. The rounds that choose the order and
 * draw boxes level stop once three quarters of the work's total are spent.
 */
export function layeredLayout(
  boxes: readonly Extent[],
  links: readonly LayerLink[],
  direction: LayoutDirection,
  work: Work,
): LayeredLayout {
  const source = boxes.length;
  const sink = source + 1;
  const count = boxes.length + 2;
  const nodes: LayerNode[] = [
    ...boxes.map((box, index) => ({
      along: direction === 'right' ? box.w : box.h,
      across: direction === 'right' ? box.h : box.w,
      dummy: false,
      key: index,
      layer: 0,
    })),
    ...[-1, count].map((key) => ({
      along: 0,
      across: 0,
      dummy: true,
      key,
      layer: 0,
    })),
  ];
  const pairs = joinedPairs(
    links.map(({ from, to, label }) => ({
      from: from === outside ? source : from,
      to: to === outside ? sink : to,
      label,
    })),
    count,
  );
  const edges = acyclic(pairs, count);
  assignLayers(nodes, edges, source, sink);
  const { segments, gaps } = withDummies(nodes, edges, direction, work);
  const layers = layerLists(nodes);
  work.steps += nodes.length + segments.length;
  const orders = orderedLayers(nodes, layers, segments, work);
  const across = balanced(nodes, orders, segments, work);
  const thickness = orders.map((order) =>
    Math.max(
      0,
      ...order.flatMap((node) =>
        nodes[node].dummy ? [] : [nodes[node].along],
      ),
    ),
  );
  const starts: number[] = [];
  thickness.forEach((thick, layer) => {
    starts.push(
      layer === 0
        ? 0
        : starts[layer - 1] +
            thickness[layer - 1] +
            layerGap(gaps.get(layer - 1) ?? 0),
    );
  });
  const placed = boxes.map((_, index) => {
    const node = nodes[index];
    const along = starts[node.layer] + (thickness[node.layer] - node.along) / 2;
    const side = across[index] - node.across / 2;
    return direction === 'right'
      ? { x: along, y: side }
      : { x: side, y: along };
  });
  const minX = Math.min(...placed.map(({ x }) => x));
  const minY = Math.min(...placed.map(({ y }) => y));
  const at = placed.map(({ x, y }) => ({
    x: snapped(x - minX),
    y: snapped(y - minY),
  }));
  return {
    at,
    size: {
      w: Math.max(...at.map(({ x }, index) => x + boxes[index].w)),
      h: Math.max(...at.map(({ y }, index) => y + boxes[index].h)),
    },
  };
}

type Pair = {
  readonly from: number;
  readonly to: number;
  readonly weight: number;
  readonly label: Extent;
};

function joinedPairs(links: readonly LayerLink[], count: number): Pair[] {
  const byKey = new Map<number, Pair>();
  for (const link of links) {
    const [from, to] =
      link.from < link.to ? [link.from, link.to] : [link.to, link.from];
    const key = from * count + to;
    const held = byKey.get(key);
    byKey.set(
      key,
      held === undefined
        ? { from: link.from, to: link.to, weight: 1, label: link.label }
        : {
            ...held,
            weight: held.weight + 1,
            label: {
              w: Math.max(held.label.w, link.label.w),
              h: Math.max(held.label.h, link.label.h),
            },
          },
    );
  }
  return sortedBy([...byKey.entries()], ([one], [other]) => one - other).map(
    ([, pair]) => pair,
  );
}

function acyclic(pairs: readonly Pair[], count: number): Pair[] {
  const out = Array.from({ length: count }, () => [] as number[]);
  pairs.forEach((pair, index) => {
    out[pair.from].push(index);
  });
  for (const list of out) {
    list.sort((one, other) => pairs[one].to - pairs[other].to || one - other);
  }
  const state = new Uint8Array(count);
  const flipped = new Uint8Array(pairs.length);
  for (let start = 0; start < count; start += 1) {
    if (state[start] !== 0) {
      continue;
    }
    const stack: [number, number][] = [[start, 0]];
    state[start] = 1;
    while (stack.length > 0) {
      const top = stack[stack.length - 1];
      const [node, next] = top;
      if (next >= out[node].length) {
        state[node] = 2;
        stack.pop();
        continue;
      }
      top[1] = next + 1;
      const edge = out[node][next];
      const to = pairs[edge].to;
      if (state[to] === 1) {
        flipped[edge] = 1;
      } else if (state[to] === 0) {
        state[to] = 1;
        stack.push([to, 0]);
      }
    }
  }
  return pairs.map((pair, index) =>
    flipped[index] === 1 ? { ...pair, from: pair.to, to: pair.from } : pair,
  );
}

function assignLayers(
  nodes: LayerNode[],
  edges: readonly Pair[],
  source: number,
  sink: number,
): void {
  const entered = new Set(
    edges.flatMap(({ from, to }) => (from === source ? [to] : [])),
  );
  const left = new Set(
    edges.flatMap(({ from, to }) => (to === sink ? [from] : [])),
  );
  const incoming = Array.from({ length: source }, () => 0);
  const out = Array.from({ length: source }, () => [] as number[]);
  const into = Array.from({ length: source }, () => [] as number[]);
  for (const { from, to } of edges) {
    if (from !== source && to !== sink) {
      incoming[to] += 1;
      out[from].push(to);
      into[to].push(from);
    }
  }
  const boxes = Array.from({ length: source }, (_, index) => index);
  const sorted = boxes.filter((index) => incoming[index] === 0);
  const layer = boxes.map(() => 0);
  for (let at = 0; at < sorted.length; at += 1) {
    const node = sorted[at];
    for (const to of out[node]) {
      layer[to] = Math.max(layer[to], layer[node] + 1);
      incoming[to] -= 1;
      if (incoming[to] === 0) {
        sorted.push(to);
      }
    }
  }
  for (const node of reversed(sorted)) {
    if (into[node].length === 0 && out[node].length > 0 && !entered.has(node)) {
      layer[node] = Math.min(...out[node].map((to) => layer[to])) - 1;
    }
  }
  const linked = (index: number): boolean =>
    out[index].length > 0 ||
    into[index].length > 0 ||
    entered.has(index) ||
    left.has(index);
  const deepest = Math.max(...layer);
  for (const index of left) {
    if (
      out[index].length === 0 &&
      (into[index].length > 0 || !entered.has(index))
    ) {
      layer[index] = deepest;
    }
  }
  const sizes: number[] = [];
  for (const index of boxes.filter(linked)) {
    sizes[layer[index]] = (sizes[layer[index]] ?? 0) + 1;
  }
  for (let at = 0; at < sizes.length; at += 1) {
    sizes[at] = sizes[at] ?? 0;
  }
  const cap = Math.max(Math.ceil(Math.sqrt(nodes.length)), ...sizes);
  for (const index of boxes.filter((box) => !linked(box))) {
    let least = -1;
    sizes.forEach((size, at) => {
      if (size < cap && (least === -1 || size < sizes[least])) {
        least = at;
      }
    });
    if (least === -1) {
      least = sizes.length;
      sizes.push(0);
    }
    sizes[least] += 1;
    layer[index] = least;
  }
  const before = entered.size > 0 ? 1 : 0;
  const opened = left.size > 0 ? sizes.length - 1 - deepest : 0;
  for (const index of boxes) {
    const at = layer[index];
    nodes[index].layer =
      before +
      (at === deepest ? at + opened : at > deepest && opened > 0 ? at - 1 : at);
  }
  nodes[source].layer = entered.size > 0 ? 0 : unlayered;
  nodes[sink].layer = left.size > 0 ? before + sizes.length : unlayered;
}

function withDummies(
  nodes: LayerNode[],
  edges: readonly Pair[],
  direction: LayoutDirection,
  work: Work,
): { segments: Segment[]; gaps: Map<number, number> } {
  const segments: Segment[] = [];
  const gaps = new Map<number, number>();
  const need = (pair: Pair): number =>
    (direction === 'right' ? pair.label.w : pair.label.h) + labelMargin * 2;
  const spanOf = (edge: Pair): number =>
    nodes[edge.to].layer - nodes[edge.from].layer - 1;
  const long = sortedBy(
    edges.flatMap((edge, index) => (spanOf(edge) > 0 ? [index] : [])),
    (one, other) => spanOf(edges[one]) - spanOf(edges[other]) || one - other,
  );
  work.steps += edges.length + long.length;
  let room = Math.floor(
    Math.max(0, work.total * sweepShare - work.steps) / dummyCost,
  );
  const passed = new Uint8Array(edges.length);
  for (const index of long) {
    const span = spanOf(edges[index]);
    if (span > room) {
      break;
    }
    room -= span;
    passed[index] = 1;
  }
  edges.forEach((edge, index) => {
    const gap = nodes[edge.from].layer;
    gaps.set(gap, Math.max(gaps.get(gap) ?? 0, need(edge)));
    if (spanOf(edge) > 0 && passed[index] === 0) {
      return;
    }
    let upper = edge.from;
    const last = nodes[edge.to].layer;
    for (let layer = nodes[edge.from].layer + 1; layer < last; layer += 1) {
      const dummy = nodes.length;
      nodes.push({
        along: 0,
        across: 0,
        dummy: true,
        key: nodes[edge.from].key + (layer - nodes[edge.from].layer) / 1024,
        layer,
      });
      segments.push({ upper, lower: dummy, weight: edge.weight });
      upper = dummy;
    }
    segments.push({ upper, lower: edge.to, weight: edge.weight });
  });
  return { segments, gaps };
}

function layerGap(need: number): number {
  return Math.min(mostLayerGap, Math.max(leastLayerGap, snappedUp(need)));
}

function layerLists(nodes: readonly LayerNode[]): number[][] {
  const layers: number[][] = [];
  nodes.forEach((node, index) => {
    if (node.layer !== unlayered) {
      (layers[node.layer] ??= []).push(index);
    }
  });
  for (let at = 0; at < layers.length; at += 1) {
    layers[at] = layers[at] ?? [];
  }
  return layers.map((layer) =>
    sortedBy(
      [...layer],
      (one, other) => nodes[one].key - nodes[other].key || one - other,
    ),
  );
}

function orderedLayers(
  nodes: readonly LayerNode[],
  layers: number[][],
  segments: readonly Segment[],
  work: Work,
): number[][] {
  const above = Array.from({ length: nodes.length }, () => [] as Segment[]);
  const below = Array.from({ length: nodes.length }, () => [] as Segment[]);
  for (const segment of segments) {
    above[segment.lower].push(segment);
    below[segment.upper].push(segment);
  }
  const position = new Float64Array(nodes.length);
  const place = (order: readonly number[]): void => {
    order.forEach((node, at) => {
      position[node] = at;
    });
  };
  layers.forEach(place);
  let current = layers.map((layer) => [...layer]);
  let best = current.map((layer) => [...layer]);
  let fewest = crossings(current, below, position, work);
  let steady = 0;
  for (let round = 0; round < sweepRounds; round += 1) {
    if (work.steps >= work.total * sweepShare) {
      break;
    }
    for (let layer = 1; layer < current.length; layer += 1) {
      current[layer] = swept(current[layer], above, position, 'upper', work);
      place(current[layer]);
    }
    for (let layer = current.length - 2; layer >= 0; layer -= 1) {
      current[layer] = swept(current[layer], below, position, 'lower', work);
      place(current[layer]);
    }
    const crossed = crossings(current, below, position, work);
    if (crossed < fewest) {
      fewest = crossed;
      best = current.map((layer) => [...layer]);
      steady = 0;
    } else {
      steady += 1;
      if (steady >= steadyRounds) {
        break;
      }
    }
  }
  current = best;
  current.forEach(place);
  return current;
}

function swept(
  layer: readonly number[],
  links: readonly (readonly Segment[])[],
  position: Float64Array,
  end: 'upper' | 'lower',
  work: Work,
): number[] {
  const centre = new Map<number, number>();
  for (const node of layer) {
    const near = links[node];
    work.steps += near.length + 1;
    if (near.length === 0) {
      centre.set(node, position[node]);
      continue;
    }
    let sum = 0;
    let weight = 0;
    for (const segment of near) {
      sum += position[segment[end]] * segment.weight;
      weight += segment.weight;
    }
    centre.set(node, sum / weight);
  }
  return sortedBy(
    [...layer],
    (one, other) =>
      (centre.get(one) ?? 0) - (centre.get(other) ?? 0) ||
      position[one] - position[other],
  );
}

function crossings(
  layers: readonly (readonly number[])[],
  below: readonly (readonly Segment[])[],
  position: Float64Array,
  work: Work,
): number {
  let total = 0;
  for (let layer = 0; layer + 1 < layers.length; layer += 1) {
    const between = sortedBy(
      layers[layer].flatMap((node) => below[node]),
      (one, other) =>
        position[one.upper] - position[other.upper] ||
        position[one.lower] - position[other.lower],
    );
    const size = layers[layer + 1].length;
    const tree = new Float64Array(size + 1);
    let seen = 0;
    for (const segment of between) {
      const at = position[segment.lower];
      let upTo = 0;
      for (let index = at + 1; index > 0; index -= index & -index) {
        upTo += tree[index];
      }
      total += (seen - upTo) * segment.weight;
      for (let index = at + 1; index <= size; index += index & -index) {
        tree[index] += segment.weight;
      }
      seen += segment.weight;
    }
    work.steps += between.length * (1 + Math.ceil(Math.log2(size + 1)));
  }
  return total;
}

function balanced(
  nodes: readonly LayerNode[],
  orders: readonly (readonly number[])[],
  segments: readonly Segment[],
  work: Work,
): Float64Array {
  const above = Array.from({ length: nodes.length }, () => [] as number[]);
  const below = Array.from({ length: nodes.length }, () => [] as number[]);
  for (const segment of segments) {
    above[segment.lower].push(segment.upper);
    below[segment.upper].push(segment.lower);
  }
  const across = new Float64Array(nodes.length);
  for (const order of orders) {
    let at = 0;
    order.forEach((node, index) => {
      if (index > 0) {
        at += separation(nodes[order[index - 1]], nodes[node]);
      }
      across[node] = at;
    });
  }
  const pull = (
    order: readonly number[],
    near: readonly (readonly number[])[],
  ) => {
    const wanted = order.map((node) => {
      const links = near[node];
      if (links.length === 0) {
        return across[node];
      }
      let sum = 0;
      for (const other of links) {
        sum += across[other];
      }
      return sum / links.length;
    });
    const weights = order.map((node) =>
      near[node].length === 0 ? 0.01 : nodes[node].dummy ? 2 : 1,
    );
    const gaps = order
      .slice(1)
      .map((node, index) => separation(nodes[order[index]], nodes[node]));
    const settledAt = isotonic(wanted, weights, gaps);
    order.forEach((node, index) => {
      across[node] = settledAt[index];
    });
    work.steps += order.length;
  };
  const both = nodes.map((_, index) => [...above[index], ...below[index]]);
  for (let round = 0; round < balanceRounds; round += 1) {
    if (work.steps >= work.total * sweepShare) {
      break;
    }
    for (let layer = 1; layer < orders.length; layer += 1) {
      pull(orders[layer], above);
    }
    for (let layer = orders.length - 2; layer >= 0; layer -= 1) {
      pull(orders[layer], below);
    }
  }
  for (const order of orders) {
    pull(order, both);
  }
  hugged(nodes, orders, both, across);
  return across;
}

function hugged(
  nodes: readonly LayerNode[],
  orders: readonly (readonly number[])[],
  links: readonly (readonly number[])[],
  across: Float64Array,
): void {
  const linked = (node: number): boolean => links[node].length > 0;
  const held = orders.flat().filter(linked);
  const centre =
    held.length === 0
      ? 0
      : held.reduce((sum, node) => sum + across[node], 0) / held.length;
  for (const order of orders) {
    const first = order.findIndex(linked);
    if (first === -1) {
      let at = 0;
      order.forEach((node, index) => {
        if (index > 0) {
          at += separation(nodes[order[index - 1]], nodes[node]);
        }
        across[node] = at;
      });
      const shift = centre - at / 2;
      for (const node of order) {
        across[node] += shift;
      }
      continue;
    }
    let last = order.length - 1;
    while (!linked(order[last])) {
      last -= 1;
    }
    for (let index = first - 1; index >= 0; index -= 1) {
      across[order[index]] =
        across[order[index + 1]] -
        separation(nodes[order[index]], nodes[order[index + 1]]);
    }
    for (let index = last + 1; index < order.length; index += 1) {
      across[order[index]] =
        across[order[index - 1]] +
        separation(nodes[order[index - 1]], nodes[order[index]]);
    }
  }
}

function separation(one: LayerNode, other: LayerNode): number {
  return (
    one.across / 2 +
    other.across / 2 +
    (one.dummy || other.dummy ? dummyGap : nodeGap)
  );
}

function isotonic(
  wanted: readonly number[],
  weights: readonly number[],
  gaps: readonly number[],
): number[] {
  const offsets: number[] = [0];
  gaps.forEach((gap, index) => {
    offsets.push(offsets[index] + gap);
  });
  const values: number[] = [];
  const masses: number[] = [];
  const lengths: number[] = [];
  wanted.forEach((value, index) => {
    values.push(value - offsets[index]);
    masses.push(weights[index]);
    lengths.push(1);
    while (
      values.length > 1 &&
      values[values.length - 2] > values[values.length - 1]
    ) {
      const mass = masses[masses.length - 2] + masses[masses.length - 1];
      const pooled =
        (values[values.length - 2] * masses[masses.length - 2] +
          values[values.length - 1] * masses[masses.length - 1]) /
        mass;
      const length = lengths[lengths.length - 2] + lengths[lengths.length - 1];
      values.splice(-2, 2, pooled);
      masses.splice(-2, 2, mass);
      lengths.splice(-2, 2, length);
    }
  });
  const settled: number[] = [];
  values.forEach((value, block) => {
    for (let at = 0; at < lengths[block]; at += 1) {
      settled.push(value + offsets[settled.length]);
    }
  });
  return settled;
}
