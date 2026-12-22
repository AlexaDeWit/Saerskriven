import {
  flowLabelFollows,
  layoutAtReactFlowNodes,
  type CanvasEdge,
  type CanvasFlowEdge,
  type CanvasLayout,
  type CanvasNode,
  type GestureInput,
  type SideSpread,
} from '@saerskriven/canvas';
import type { ElementId } from '@saerskriven/model';
import { NodeChangeset, type NodeChange } from '@xyflow/react';
import { createContext, useCallback, useRef, useState } from 'react';
import { applyChanges, gestureSelection } from './changes.js';
import {
  canvasEdgesById,
  withLiveEdges,
  withMeasurements,
  type DiagramGraph,
  type DiagramNode,
} from './nodes.js';

const unfolded: DiagramNode[] = [];

const nothingToFold = (): void => undefined;

/**
 * Folds the nodes the canvas above draws back onto the model's own, as
 * {@link useLiveEdges} hands it out. A node body calls it when its resize ends
 * with nothing to record: the model does not move then, so nothing else puts
 * the node back where the model has it.
 */
export const NodeFold = createContext(nothingToFold);

/**
 * The nodes React Flow draws and the flows laid out against them while a drag
 * or resize is in flight. On each change a flow whose block no longer follows
 * its segment is placed again, clear of the blocks every other flow keeps
 * where it was, and every block is placed afresh once the gesture ends. A
 * resize ends only on a node that is resizing on screen: an end reported for
 * any other node leaves the flows as they are. The nodes fold back onto the
 * model's own as soon as the model or the selection moves, which forgets a
 * resize that never got its end, and on the next render after `fold` is
 * called. `rebase` takes the settled layout's flows as the base for the next
 * gesture, and `onNodesChange` is told what made the gesture its changes
 * report. A change that spreads the ends sharing a side in another order, or
 * moves an end to another side, draws the live flows at once, so an end is
 * drawn during the gesture where it lands once the gesture ends.
 */
export function useLiveEdges(
  layout: CanvasLayout,
  graph: DiagramGraph,
  selection: readonly ElementId[],
  elements: ReadonlyMap<string, ElementId>,
  positions: ReadonlyMap<string, CanvasNode>,
) {
  const [onScreen, setOnScreen] = useState<DiagramNode[]>(graph.nodes);
  const [folded, setFolded] = useState<DiagramNode[]>(graph.nodes);
  const [exactEdges, setExactEdges] = useState<CanvasFlowEdge[] | undefined>();
  const edgeBases = useRef<ReadonlyMap<string, CanvasEdge>>(new Map());
  const fold = useCallback((): void => {
    setFolded(unfolded);
  }, []);

  if (folded !== graph.nodes) {
    setFolded(graph.nodes);
    setOnScreen(withMeasurements(graph.nodes, onScreen));
    setExactEdges(undefined);
  }

  return {
    nodes: onScreen,
    edges: exactEdges ?? graph.edges,
    rebase: (): void => {
      edgeBases.current = canvasEdgesById(layout);
    },
    fold,
    onNodesChange: (
      changes: NodeChange<DiagramNode>[],
      input: GestureInput,
    ): void => {
      const next = new NodeChangeset(changes).applyTo(onScreen);
      setOnScreen(next);
      const active = changes.some(
        (change) =>
          (change.type === 'position' && change.dragging === true) ||
          (change.type === 'dimensions' && change.resizing === true),
      );
      const finished = changes.some(
        (change) =>
          (change.type === 'position' && change.dragging === false) ||
          (change.type === 'dimensions' &&
            change.resizing === false &&
            onScreen.some(
              (node) => node.id === change.id && node.resizing === true,
            )),
      );
      if (active || finished) {
        const live = layoutAtReactFlowNodes(
          layout,
          next,
          gestureSelection(changes, positions, selection),
          finished,
          edgeBases.current,
        );
        const blockReplaced = live.edges.some((edge) => {
          const base = edgeBases.current.get(edge.id);
          return (
            base === undefined ||
            (base !== edge && !flowLabelFollows(base, edge))
          );
        });
        const respread = live.edges.some((edge) => {
          const base = edgeBases.current.get(edge.id);
          return base !== undefined && endsRespread(base, edge);
        });
        if (finished || blockReplaced || respread) {
          setExactEdges(withLiveEdges(graph.edges, live));
          edgeBases.current = canvasEdgesById(live);
        }
      }
      applyChanges(changes, elements, positions, input);
    },
  };
}

function endsRespread(base: CanvasEdge, live: CanvasEdge): boolean {
  return (
    base.sourceSide !== live.sourceSide ||
    base.targetSide !== live.targetSide ||
    !sameSpread(base.sourceSpread, live.sourceSpread) ||
    !sameSpread(base.targetSpread, live.targetSpread)
  );
}

function sameSpread(
  one: SideSpread | undefined,
  other: SideSpread | undefined,
): boolean {
  return one?.fraction === other?.fraction && one?.ellipse === other?.ellipse;
}
