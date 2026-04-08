import dagre from 'dagre';

import type { WorkflowEdge, WorkflowNode } from '../types/workflow';
import { catalogMap } from '../data/catalog';

const graph = new dagre.graphlib.Graph().setDefaultEdgeLabel(() => ({}));

export function autoLayoutNodes(
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
  direction: 'LR' | 'TB' = 'LR',
): WorkflowNode[] {
  graph.setGraph({
    rankdir: direction,
    ranksep: 120,
    nodesep: 72,
    marginx: 24,
    marginy: 24,
  });

  for (const node of nodes) {
    const definition = catalogMap[node.data.kind];
    const height = Math.max(definition.inputs.length, definition.outputs.length) * 28 + 126;
    graph.setNode(node.id, { width: 312, height });
  }

  for (const edge of edges) {
    graph.setEdge(edge.source, edge.target);
  }

  dagre.layout(graph);

  return nodes.map((node) => {
    const result = graph.node(node.id);
    if (!result) {
      return node;
    }

    return {
      ...node,
      position: {
        x: result.x - 156,
        y: result.y - result.height / 2,
      },
    };
  });
}
