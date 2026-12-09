import { EffectiveEdgeState, RoadEdge, ScenarioPacketV1 } from './contracts';

export interface ShortestPathResult {
  targetNodeId: string;
  travelSeconds: number;
  nodeIds: string[];
  edgeIds: string[];
}

export type DirectedAdjacency = Map<string, RoadEdge[]>;

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function isEdgeTraversable(
  edge: RoadEdge,
  effectiveCrossingStates: Record<string, EffectiveEdgeState>
): boolean {
  if (edge.crossingId !== undefined) {
    return effectiveCrossingStates[edge.crossingId] === 'open';
  }
  return edge.modeledState === 'open';
}

export function buildDirectedAdjacency(
  packet: ScenarioPacketV1,
  effectiveCrossingStates: Record<string, EffectiveEdgeState>
): DirectedAdjacency {
  const adjacency: DirectedAdjacency = new Map();
  for (const node of packet.graph.nodes) {
    adjacency.set(node.id, []);
  }

  const sortedEdges = packet.graph.edges
    .slice()
    .sort((a, b) => compareStrings(a.id, b.id));

  for (const edge of sortedEdges) {
    if (!isEdgeTraversable(edge, effectiveCrossingStates)) {
      continue;
    }
    const list = adjacency.get(edge.from);
    if (list) {
      list.push(edge);
    }
  }

  return adjacency;
}

export function computeShortestPaths(
  startNodeId: string,
  adjacency: DirectedAdjacency
): Map<string, ShortestPathResult> {
  const results = new Map<string, ShortestPathResult>();
  if (!adjacency.has(startNodeId)) {
    return results;
  }

  const dist = new Map<string, number>();
  const pathNodes = new Map<string, string[]>();
  const pathEdges = new Map<string, string[]>();
  const visited = new Set<string>();

  dist.set(startNodeId, 0);
  pathNodes.set(startNodeId, [startNodeId]);
  pathEdges.set(startNodeId, []);

  while (true) {
    let currentNode: string | null = null;
    let currentDist = Infinity;

    for (const [nodeId, d] of dist.entries()) {
      if (visited.has(nodeId)) {
        continue;
      }
      if (
        d < currentDist ||
        (d === currentDist && currentNode !== null && compareStrings(nodeId, currentNode) < 0)
      ) {
        currentDist = d;
        currentNode = nodeId;
      }
    }

    if (currentNode === null || !Number.isFinite(currentDist)) {
      break;
    }

    visited.add(currentNode);
    const currentNodePath = pathNodes.get(currentNode)!;
    const currentEdgePath = pathEdges.get(currentNode)!;

    results.set(currentNode, {
      targetNodeId: currentNode,
      travelSeconds: currentDist,
      nodeIds: currentNodePath,
      edgeIds: currentEdgePath,
    });

    const outgoing = adjacency.get(currentNode) ?? [];
    for (const edge of outgoing) {
      if (visited.has(edge.to)) {
        continue;
      }
      const candidateDist = currentDist + edge.travelSeconds;
      const candidateEdgePath = [...currentEdgePath, edge.id];
      const existingDist = dist.get(edge.to);

      let shouldUpdate = false;
      if (existingDist === undefined || candidateDist < existingDist) {
        shouldUpdate = true;
      } else if (candidateDist === existingDist) {
        const existingEdgesKey = (pathEdges.get(edge.to) ?? []).join('>');
        const candidateEdgesKey = candidateEdgePath.join('>');
        if (compareStrings(candidateEdgesKey, existingEdgesKey) < 0) {
          shouldUpdate = true;
        }
      }

      if (shouldUpdate) {
        dist.set(edge.to, candidateDist);
        pathNodes.set(edge.to, [...currentNodePath, edge.to]);
        pathEdges.set(edge.to, candidateEdgePath);
      }
    }
  }

  return results;
}
