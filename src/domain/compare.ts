import { allocateBatchesToSlots } from './allocate';
import {
  BatchComparisonChange,
  CrossingComparison,
  EffectiveCrossingAssumption,
  EffectiveEdgeState,
  ENGINE_VERSION,
  EvaluationResult,
  parseZonedIsoToUtcMs,
  PerBatchComparison,
  RankedCrossing,
  RankingResult,
  ScenarioAssumptionsInput,
  ScenarioPacketV1,
} from './contracts';
import { resolveAllCrossings } from './evidence';
import { buildDirectedAdjacency } from './route';

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function evaluateScenario(
  packet: ScenarioPacketV1,
  replayAt: string,
  assumptions: ScenarioAssumptionsInput = {}
): EvaluationResult {
  const replayAtUtcMs = parseZonedIsoToUtcMs(replayAt);
  if (replayAtUtcMs === null) {
    throw new Error(
      `replayAt must be a valid zoned ISO-8601 timestamp, received "${replayAt}".`
    );
  }

  const crossingIds = new Set(packet.crossings.map((c) => c.id));
  const overridesInput = assumptions.crossingOverrides ?? {};
  const normalizedOverrides: Record<string, EffectiveEdgeState> = {};

  for (const key of Object.keys(overridesInput).sort(compareStrings)) {
    if (!crossingIds.has(key)) {
      throw new Error(`Assumption override references unknown crossingId "${key}".`);
    }
    const state = overridesInput[key];
    if (state !== 'open' && state !== 'closed') {
      throw new Error(`Invalid override state "${String(state)}" for crossing "${key}".`);
    }
    normalizedOverrides[key] = state;
  }

  const resolutions = resolveAllCrossings(packet, replayAtUtcMs);
  const effectiveCrossingStates: Record<string, EffectiveCrossingAssumption> = {};
  const routingStates: Record<string, EffectiveEdgeState> = {};

  const sortedCrossings = packet.crossings
    .slice()
    .sort((a, b) => compareStrings(a.id, b.id));

  for (const crossing of sortedCrossings) {
    const res = resolutions.get(crossing.id)!;
    const override = normalizedOverrides[crossing.id];
    let effectiveState: EffectiveEdgeState;

    if (override !== undefined) {
      effectiveState = override;
    } else if (res.resolvedState === 'open') {
      effectiveState = 'open';
    } else {
      // Both confirmed 'closed' and 'unknown' resolve to 'closed' in conservative baseline
      effectiveState = 'closed';
    }

    routingStates[crossing.id] = effectiveState;
    effectiveCrossingStates[crossing.id] = {
      crossingId: crossing.id,
      resolvedState: res.resolvedState,
      effectiveState,
      overridden: override !== undefined,
      reason: res.reason,
      activeAuthoritativeObservationIds: res.activeAuthoritativeObservationIds,
    };
  }

  const adjacency = buildDirectedAdjacency(packet, routingStates);
  const allocation = allocateBatchesToSlots(packet, replayAtUtcMs, adjacency);

  return {
    scenarioId: packet.scenarioId,
    packetRevision: packet.revision,
    engineVersion: ENGINE_VERSION,
    replayAt,
    replayAtUtcMs,
    assumptions: {
      defaultUncertainState: 'closed',
      crossingOverrides: normalizedOverrides,
      effectiveCrossingStates,
    },
    counts: {
      totalBatches: packet.batches.length,
      collectedBatches: allocation.collectedBatches,
      assignedBatches: allocation.assignedBatches,
      unassignedBatches: allocation.unassignedBatches,
    },
    batchOutcomes: allocation.batchOutcomes,
  };
}

function buildCrossingComparisonWithBaseline(
  packet: ScenarioPacketV1,
  replayAt: string,
  crossingId: string,
  precomputedBaseline?: EvaluationResult
): CrossingComparison {
  const crossing = packet.crossings.find((c) => c.id === crossingId);
  if (!crossing) {
    throw new Error(`Unknown crossingId "${crossingId}".`);
  }

  const replayAtUtcMs = parseZonedIsoToUtcMs(replayAt);
  if (replayAtUtcMs === null) {
    throw new Error(
      `replayAt must be a valid zoned ISO-8601 timestamp, received "${replayAt}".`
    );
  }

  const resolutions = resolveAllCrossings(packet, replayAtUtcMs);
  const evidenceResolution = resolutions.get(crossingId)!;

  const availableResult = evaluateScenario(packet, replayAt, {
    crossingOverrides: { [crossingId]: 'open' },
  });

  let unavailableResult: EvaluationResult;
  if (
    precomputedBaseline &&
    Object.keys(precomputedBaseline.assumptions.crossingOverrides).length === 0 &&
    evidenceResolution.resolvedState !== 'open'
  ) {
    // Reuse conservative baseline outcomes directly without re-running routing/matching
    const currentEffective =
      precomputedBaseline.assumptions.effectiveCrossingStates[crossingId]!;
    unavailableResult = {
      ...precomputedBaseline,
      assumptions: {
        ...precomputedBaseline.assumptions,
        crossingOverrides: { [crossingId]: 'closed' },
        effectiveCrossingStates: {
          ...precomputedBaseline.assumptions.effectiveCrossingStates,
          [crossingId]: {
            ...currentEffective,
            effectiveState: 'closed',
            overridden: true,
          },
        },
      },
    };
  } else {
    unavailableResult = evaluateScenario(packet, replayAt, {
      crossingOverrides: { [crossingId]: 'closed' },
    });
  }

  const unavailByBatch = new Map(
    unavailableResult.batchOutcomes.map((o) => [o.batchId, o])
  );

  const gainedBatchIds: string[] = [];
  const lostBatchIds: string[] = [];
  const reassignedBatchIds: string[] = [];
  const unchangedAssignedBatchIds: string[] = [];
  const unchangedUnassignedBatchIds: string[] = [];
  const perBatchChanges: PerBatchComparison[] = [];

  for (const availOutcome of availableResult.batchOutcomes) {
    const unavailOutcome = unavailByBatch.get(availOutcome.batchId)!;
    let change: BatchComparisonChange;

    if (availOutcome.status === 'assigned' && unavailOutcome.status === 'unassigned') {
      change = 'gained';
      gainedBatchIds.push(availOutcome.batchId);
    } else if (
      availOutcome.status === 'unassigned' &&
      unavailOutcome.status === 'assigned'
    ) {
      change = 'lost';
      lostBatchIds.push(availOutcome.batchId);
    } else if (
      availOutcome.status === 'assigned' &&
      unavailOutcome.status === 'assigned'
    ) {
      if (
        availOutcome.assignedSlotId !== unavailOutcome.assignedSlotId ||
        availOutcome.assignedLabId !== unavailOutcome.assignedLabId
      ) {
        change = 'reassigned';
        reassignedBatchIds.push(availOutcome.batchId);
      } else {
        change = 'unchanged_assigned';
        unchangedAssignedBatchIds.push(availOutcome.batchId);
      }
    } else {
      change = 'unchanged_unassigned';
      unchangedUnassignedBatchIds.push(availOutcome.batchId);
    }

    perBatchChanges.push({
      batchId: availOutcome.batchId,
      change,
      whenAvailable: availOutcome,
      whenUnavailable: unavailOutcome,
    });
  }

  const assignedWhenAvailable = availableResult.counts.assignedBatches;
  const assignedWhenUnavailable = unavailableResult.counts.assignedBatches;

  return {
    crossingId: crossing.id,
    crossingLabel: crossing.label,
    evidenceResolution,
    assignedWhenAvailable,
    assignedWhenUnavailable,
    delta: assignedWhenAvailable - assignedWhenUnavailable,
    availableResult,
    unavailableResult,
    batchDiff: {
      gainedBatchIds,
      lostBatchIds,
      reassignedBatchIds,
      unchangedAssignedBatchIds,
      unchangedUnassignedBatchIds,
      perBatchChanges,
    },
  };
}

export function compareCrossing(
  packet: ScenarioPacketV1,
  replayAt: string,
  crossingId: string
): CrossingComparison {
  return buildCrossingComparisonWithBaseline(packet, replayAt, crossingId);
}

export function rankCrossings(
  packet: ScenarioPacketV1,
  replayAt: string
): RankingResult {
  const baselineResult = evaluateScenario(packet, replayAt);
  const resolutions = resolveAllCrossings(packet, baselineResult.replayAtUtcMs);

  const comparisons: CrossingComparison[] = [];
  const nonCandidateCrossings = [];

  const sortedCrossings = packet.crossings
    .slice()
    .sort((a, b) => compareStrings(a.id, b.id));

  for (const crossing of sortedCrossings) {
    const res = resolutions.get(crossing.id)!;
    if (res.resolvedState !== 'unknown') {
      nonCandidateCrossings.push(res);
      continue;
    }
    comparisons.push(
      buildCrossingComparisonWithBaseline(
        packet,
        replayAt,
        crossing.id,
        baselineResult
      )
    );
  }

  comparisons.sort((a, b) => {
    if (b.delta !== a.delta) {
      return b.delta - a.delta;
    }
    return compareStrings(a.crossingId, b.crossingId);
  });

  const rankedCrossings: RankedCrossing[] = comparisons.map((comp, idx) => ({
    ...comp,
    rank: idx + 1,
  }));

  const allZeroImpact =
    rankedCrossings.length === 0 || rankedCrossings.every((c) => c.delta === 0);

  return {
    scenarioId: packet.scenarioId,
    packetRevision: packet.revision,
    engineVersion: ENGINE_VERSION,
    replayAt,
    replayAtUtcMs: baselineResult.replayAtUtcMs,
    baselineResult,
    rankedCrossings,
    nonCandidateCrossings,
    allZeroImpact,
  };
}
