import React from 'react';
import { RankedCrossing, RoadEdge, RoadNode, ScenarioPacketV1 } from '../domain';
import { formatTimeInZone } from './formatters';

interface SchematicMapProps {
  packet: ScenarioPacketV1;
  rankedCrossings: RankedCrossing[];
  selectedCrossingId: string | null;
  onSelectCrossing: (crossingId: string) => void;
}

interface UndirectedSegment {
  key: string;
  from: RoadNode;
  to: RoadNode;
  travelSeconds: number;
  crossingId?: string;
  modeledState?: 'open' | 'closed';
}

function buildSchematicSegments(packet: ScenarioPacketV1): UndirectedSegment[] {
  const nodeMap = new Map<string, RoadNode>(
    packet.graph.nodes.map((n) => [n.id, n])
  );
  const seenPairs = new Set<string>();
  const segments: UndirectedSegment[] = [];

  for (const edge of packet.graph.edges) {
    const pairIds = [edge.from, edge.to].sort();
    const key = `${pairIds[0]}--${pairIds[1]}--${edge.crossingId ?? 'static'}`;
    if (seenPairs.has(key)) {
      continue;
    }
    seenPairs.add(key);
    const fromNode = nodeMap.get(edge.from);
    const toNode = nodeMap.get(edge.to);
    if (!fromNode?.schematic || !toNode?.schematic) {
      continue;
    }
    segments.push({
      key,
      from: fromNode,
      to: toNode,
      travelSeconds: edge.travelSeconds,
      crossingId: edge.crossingId,
      modeledState: edge.modeledState,
    });
  }
  return segments;
}

export const SchematicMap: React.FC<SchematicMapProps> = ({
  packet,
  rankedCrossings,
  selectedCrossingId,
  onSelectCrossing,
}) => {
  const segments = React.useMemo(() => buildSchematicSegments(packet), [packet]);
  const rankedById = React.useMemo(
    () => new Map(rankedCrossings.map((r) => [r.crossingId, r])),
    [rankedCrossings]
  );

  const batchesByNode = React.useMemo(() => {
    const grouped = new Map<string, string[]>();
    for (const b of packet.batches) {
      const list = grouped.get(b.pickupNodeId) ?? [];
      list.push(b.id);
      grouped.set(b.pickupNodeId, list);
    }
    return grouped;
  }, [packet.batches]);

  const slotsByLabNode = React.useMemo(() => {
    const grouped = new Map<string, string[]>();
    for (const lab of packet.labs) {
      const labSlots = packet.slots
        .filter((s) => s.labId === lab.id)
        .map(
          (s) =>
            `${formatTimeInZone(s.testStartAt, packet.timeZone).split(' ')[0]}×${s.capacity}`
        );
      grouped.set(lab.nodeId, labSlots);
    }
    return grouped;
  }, [packet.labs, packet.slots, packet.timeZone]);

  const renderEdgeLabel = (seg: UndirectedSegment) => {
    const x1 = seg.from.schematic!.x;
    const y1 = seg.from.schematic!.y;
    const x2 = seg.to.schematic!.x;
    const y2 = seg.to.schematic!.y;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const mins = Math.round(seg.travelSeconds / 60);

    if (seg.crossingId) {
      const ranked = rankedById.get(seg.crossingId);
      const isSelected = seg.crossingId === selectedCrossingId;
      const shortCode = seg.crossingId === 'crossing-A' ? 'Crossing A' : 'Crossing B';
      const deltaStr = ranked
        ? ranked.delta > 0
          ? `+${ranked.delta}`
          : `${ranked.delta}`
        : '?';

      return (
        <g
          key={`${seg.key}-badge`}
          className={`map-crossing-pill ${isSelected ? 'selected' : ''}`}
          onClick={() => onSelectCrossing(seg.crossingId!)}
          role="button"
          tabIndex={0}
          aria-label={`Select ${shortCode} (${mins} minutes, impact ${deltaStr})`}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectCrossing(seg.crossingId!);
            }
          }}
        >
          <rect
            x={mx - 58}
            y={my - 22}
            width={116}
            height={36}
            rx={6}
            className="crossing-pill-bg"
          />
          <text x={mx} y={my - 6} textAnchor="middle" className="crossing-pill-title">
            ? {shortCode} · {mins}m
          </text>
          <text x={mx} y={my + 9} textAnchor="middle" className="crossing-pill-sub">
            Uncertain ({deltaStr} batches)
          </text>
        </g>
      );
    }

    return (
      <g key={`${seg.key}-lbl`}>
        <rect
          x={mx - 18}
          y={my - 10}
          width={36}
          height={18}
          rx={4}
          className="edge-time-bg"
        />
        <text x={mx} y={my + 3} textAnchor="middle" className="edge-time-text">
          {mins}m
        </text>
      </g>
    );
  };

  return (
    <div className="schematic-container">
      <div className="schematic-header">
        <div>
          <h3>Corridor Schematic (Offline Bundled Geometry)</h3>
          <p className="muted-sm">
            Two-way road arcs with modeled travel times. Click a crossing badge or use the ranked list to compare outcomes.
          </p>
        </div>
        <div className="schematic-legend" aria-label="Map legend">
          <span className="legend-item">
            <span className="legend-swatch swatch-hub" aria-hidden="true" /> Hub [■]
          </span>
          <span className="legend-item">
            <span className="legend-swatch swatch-junction" aria-hidden="true" /> Junction (●)
          </span>
          <span className="legend-item">
            <span className="legend-swatch swatch-lab" aria-hidden="true" /> Lab ◆ (+5m buffer)
          </span>
          <span className="legend-item">
            <span className="legend-line-uncertain" aria-hidden="true" /> ? Uncertain crossing
          </span>
        </div>
      </div>

      <svg
        viewBox="0 0 820 405"
        className="schematic-svg"
        role="img"
        aria-label="Schematic road network linking hubs H1, H2, H3 through junctions Q, W, D, E to labs L1 and L2, highlighting uncertain crossings A and B"
      >
        {/* Detour callout banner */}
        <text x={425} y={32} textAnchor="middle" className="detour-caption">
          North Ridge Detour (W → D → E: 40m + 40m = 80m when Crossing A is unavailable)
        </text>

        {/* Road segments */}
        {segments.map((seg: UndirectedSegment) => {
          const x1 = seg.from.schematic!.x;
          const y1 = seg.from.schematic!.y;
          const x2 = seg.to.schematic!.x;
          const y2 = seg.to.schematic!.y;
          const isCrossing = Boolean(seg.crossingId);
          const isSelected = seg.crossingId === selectedCrossingId;
          const isClosedStatic = !isCrossing && seg.modeledState === 'closed';

          return (
            <g key={seg.key}>
              {isSelected && (
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  className="map-edge-highlight"
                />
              )}
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                className={
                  isCrossing
                    ? `map-edge-crossing ${isSelected ? 'selected' : ''}`
                    : isClosedStatic
                      ? 'map-edge-closed'
                      : 'map-edge-open'
                }
              />
            </g>
          );
        })}

        {/* Edge travel-time and crossing badges */}
        {segments.map(renderEdgeLabel)}

        {/* Nodes */}
        {packet.graph.nodes.map((node) => {
          if (!node.schematic) return null;
          const { x, y } = node.schematic;
          const hubBatches = batchesByNode.get(node.id);
          const labSlots = slotsByLabNode.get(node.id);

          if (node.kind === 'hub') {
            return (
              <g key={node.id} transform={`translate(${x}, ${y})`}>
                <rect
                  x={-36}
                  y={-22}
                  width={72}
                  height={44}
                  rx={8}
                  className="node-hub"
                />
                <text x={0} y={-4} textAnchor="middle" className="node-id-light">
                  ■ {node.id}
                </text>
                <text x={0} y={12} textAnchor="middle" className="node-sub-light">
                  {hubBatches ? hubBatches.join(', ') : 'Hub'}
                </text>
              </g>
            );
          }

          if (node.kind === 'lab') {
            return (
              <g key={node.id} transform={`translate(${x}, ${y})`}>
                <rect
                  x={-58}
                  y={-26}
                  width={116}
                  height={52}
                  rx={8}
                  className="node-lab"
                />
                <text x={0} y={-7} textAnchor="middle" className="node-id-light">
                  ◆ {node.id} (+5m buf)
                </text>
                <text x={0} y={11} textAnchor="middle" className="node-sub-light">
                  {labSlots ? labSlots.join(' · ') : 'Lab'}
                </text>
              </g>
            );
          }

          return (
            <g key={node.id} transform={`translate(${x}, ${y})`}>
              <circle r={20} className="node-junction" />
              <text x={0} y={5} textAnchor="middle" className="node-id-dark">
                {node.id}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

// Re-export unused RoadEdge check cleanliness
export type { RoadEdge };
