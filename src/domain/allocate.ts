import {
  AssignedBatchOutcome,
  Batch,
  BatchEvaluationOutcome,
  formatUtcIso,
  Lab,
  LabSlot,
  parseUtcZIsoToUtcMs,
  parseZonedIsoToUtcMs,
  ReachableLabSummary,
  ScenarioPacketV1,
  UnassignedBatchOutcome,
  UnassignedReasonCode,
} from './contracts';
import { computeShortestPaths, DirectedAdjacency, ShortestPathResult } from './route';

interface ExpandedSeat {
  seatId: string;
  slot: LabSlot;
  slotStartUtcMs: number;
  seatIndex: number;
}

interface BatchPreEvaluation {
  batch: Batch;
  collectedAtUtcMs: number;
  readyAtUtcMs: number;
  deadlineUtcMs: number;
  deadlineIso: string;
  earliestDispatchUtcMs: number | null;
  earliestDispatchIso: string | null;
  reachableByLabId: Map<string, ReachableLabSummary>;
  bestReachableLab: ReachableLabSummary | null;
  immediateReason: UnassignedReasonCode | null;
  eligibleSeatIndices: number[];
}

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function expandSlotsToSeats(slots: LabSlot[]): ExpandedSeat[] {
  const parsedSlots = slots.map((slot) => {
    const ms = parseUtcZIsoToUtcMs(slot.testStartAt);
    if (ms === null) {
      throw new Error(`Invalid UTC slot timestamp on slot "${slot.id}": ${slot.testStartAt}`);
    }
    return { slot, slotStartUtcMs: ms };
  });

  parsedSlots.sort((a, b) => {
    if (a.slotStartUtcMs !== b.slotStartUtcMs) {
      return a.slotStartUtcMs - b.slotStartUtcMs;
    }
    const labCmp = compareStrings(a.slot.labId, b.slot.labId);
    if (labCmp !== 0) {
      return labCmp;
    }
    return compareStrings(a.slot.id, b.slot.id);
  });

  const seats: ExpandedSeat[] = [];
  for (const { slot, slotStartUtcMs } of parsedSlots) {
    for (let seatIndex = 1; seatIndex <= slot.capacity; seatIndex++) {
      seats.push({
        seatId: `${slot.id}#seat-${seatIndex}`,
        slot,
        slotStartUtcMs,
        seatIndex,
      });
    }
  }
  return seats;
}

function makeUnassigned(
  pre: BatchPreEvaluation,
  reason: UnassignedReasonCode
): UnassignedBatchOutcome {
  return {
    batchId: pre.batch.id,
    pickupNodeId: pre.batch.pickupNodeId,
    collectedAt: pre.batch.collectedAt,
    readyAt: pre.batch.readyAt,
    deadlineAt: pre.deadlineIso,
    earliestDispatchAt: pre.earliestDispatchIso,
    status: 'unassigned',
    assignedLabId: null,
    assignedSlotId: null,
    assignedSeatId: null,
    slotStartAt: null,
    routeNodeIds: null,
    routeEdgeIds: null,
    travelSeconds: null,
    arrivalAtLabAt: null,
    earliestTestStartAt: null,
    deadlineSlackSeconds: null,
    waitBeforeSlotSeconds: null,
    reason,
    bestReachableLab: pre.bestReachableLab,
  };
}

export function allocateBatchesToSlots(
  packet: ScenarioPacketV1,
  replayAtUtcMs: number,
  adjacency: DirectedAdjacency
): {
  batchOutcomes: BatchEvaluationOutcome[];
  collectedBatches: number;
  assignedBatches: number;
  unassignedBatches: number;
} {
  const labMap = new Map<string, Lab>();
  for (const lab of packet.labs) {
    labMap.set(lab.id, lab);
  }

  const seats = expandSlotsToSeats(packet.slots);
  const sortedBatches = packet.batches
    .slice()
    .sort((a, b) => compareStrings(a.id, b.id));

  // Cache shortest paths by pickupNodeId
  const shortestPathsCache = new Map<string, Map<string, ShortestPathResult>>();
  const getPathsFrom = (nodeId: string): Map<string, ShortestPathResult> => {
    let cached = shortestPathsCache.get(nodeId);
    if (!cached) {
      cached = computeShortestPaths(nodeId, adjacency);
      shortestPathsCache.set(nodeId, cached);
    }
    return cached;
  };

  let collectedBatches = 0;
  const preEvaluations: BatchPreEvaluation[] = [];

  for (const batch of sortedBatches) {
    const collectedAtUtcMs = parseZonedIsoToUtcMs(batch.collectedAt);
    const readyAtUtcMs = parseZonedIsoToUtcMs(batch.readyAt);
    if (collectedAtUtcMs === null || readyAtUtcMs === null) {
      throw new Error(`Invalid timestamp on batch "${batch.id}".`);
    }

    const deadlineUtcMs = collectedAtUtcMs + packet.rules.maxHoldingSeconds * 1000;
    const deadlineIso = formatUtcIso(deadlineUtcMs);

    if (collectedAtUtcMs > replayAtUtcMs) {
      preEvaluations.push({
        batch,
        collectedAtUtcMs,
        readyAtUtcMs,
        deadlineUtcMs,
        deadlineIso,
        earliestDispatchUtcMs: null,
        earliestDispatchIso: null,
        reachableByLabId: new Map(),
        bestReachableLab: null,
        immediateReason: 'not_yet_collected',
        eligibleSeatIndices: [],
      });
      continue;
    }

    collectedBatches += 1;
    const earliestDispatchUtcMs = Math.max(replayAtUtcMs, readyAtUtcMs);
    const earliestDispatchIso = formatUtcIso(earliestDispatchUtcMs);

    const sortedAllowedLabIds = batch.allowedLabIds
      .slice()
      .sort(compareStrings);

    if (sortedAllowedLabIds.length === 0) {
      preEvaluations.push({
        batch,
        collectedAtUtcMs,
        readyAtUtcMs,
        deadlineUtcMs,
        deadlineIso,
        earliestDispatchUtcMs,
        earliestDispatchIso,
        reachableByLabId: new Map(),
        bestReachableLab: null,
        immediateReason: 'no_compatible_lab',
        eligibleSeatIndices: [],
      });
      continue;
    }

    const pathsFromHub = getPathsFrom(batch.pickupNodeId);
    const reachableByLabId = new Map<string, ReachableLabSummary>();
    let bestReachableLab: ReachableLabSummary | null = null;

    for (const labId of sortedAllowedLabIds) {
      const lab = labMap.get(labId);
      if (!lab) {
        continue;
      }
      const route = pathsFromHub.get(lab.nodeId);
      if (!route) {
        continue;
      }
      const arrivalAtLabUtcMs = earliestDispatchUtcMs + route.travelSeconds * 1000;
      const earliestTestStartUtcMs =
        arrivalAtLabUtcMs + lab.intakeBufferSeconds * 1000;
      const summary: ReachableLabSummary = {
        labId: lab.id,
        routeNodeIds: route.nodeIds,
        routeEdgeIds: route.edgeIds,
        travelSeconds: route.travelSeconds,
        arrivalAtLabAt: formatUtcIso(arrivalAtLabUtcMs),
        arrivalAtLabUtcMs,
        earliestTestStartAt: formatUtcIso(earliestTestStartUtcMs),
        earliestTestStartUtcMs,
        meetsDeadlineByTravel: earliestTestStartUtcMs <= deadlineUtcMs,
      };
      reachableByLabId.set(lab.id, summary);

      if (
        bestReachableLab === null ||
        summary.earliestTestStartUtcMs < bestReachableLab.earliestTestStartUtcMs ||
        (summary.earliestTestStartUtcMs === bestReachableLab.earliestTestStartUtcMs &&
          compareStrings(summary.labId, bestReachableLab.labId) < 0)
      ) {
        bestReachableLab = summary;
      }
    }

    if (reachableByLabId.size === 0) {
      preEvaluations.push({
        batch,
        collectedAtUtcMs,
        readyAtUtcMs,
        deadlineUtcMs,
        deadlineIso,
        earliestDispatchUtcMs,
        earliestDispatchIso,
        reachableByLabId,
        bestReachableLab: null,
        immediateReason: 'no_route',
        eligibleSeatIndices: [],
      });
      continue;
    }

    const anyLabMeetsDeadline = Array.from(reachableByLabId.values()).some(
      (r) => r.meetsDeadlineByTravel
    );
    if (!anyLabMeetsDeadline) {
      preEvaluations.push({
        batch,
        collectedAtUtcMs,
        readyAtUtcMs,
        deadlineUtcMs,
        deadlineIso,
        earliestDispatchUtcMs,
        earliestDispatchIso,
        reachableByLabId,
        bestReachableLab,
        immediateReason: 'missed_deadline',
        eligibleSeatIndices: [],
      });
      continue;
    }

    const eligibleSeatIndices: number[] = [];
    for (let seatIdx = 0; seatIdx < seats.length; seatIdx++) {
      const seat = seats[seatIdx]!;
      const labReach = reachableByLabId.get(seat.slot.labId);
      if (!labReach) {
        continue;
      }
      if (
        labReach.earliestTestStartUtcMs <= seat.slotStartUtcMs &&
        seat.slotStartUtcMs <= deadlineUtcMs
      ) {
        eligibleSeatIndices.push(seatIdx);
      }
    }

    if (eligibleSeatIndices.length === 0) {
      preEvaluations.push({
        batch,
        collectedAtUtcMs,
        readyAtUtcMs,
        deadlineUtcMs,
        deadlineIso,
        earliestDispatchUtcMs,
        earliestDispatchIso,
        reachableByLabId,
        bestReachableLab,
        immediateReason: 'no_eligible_slot',
        eligibleSeatIndices: [],
      });
      continue;
    }

    preEvaluations.push({
      batch,
      collectedAtUtcMs,
      readyAtUtcMs,
      deadlineUtcMs,
      deadlineIso,
      earliestDispatchUtcMs,
      earliestDispatchIso,
      reachableByLabId,
      bestReachableLab,
      immediateReason: null,
      eligibleSeatIndices,
    });
  }

  // Deterministic maximum bipartite matching (Kuhn's augmenting-path algorithm)
  const seatOwnerPreIdx = new Array<number>(seats.length).fill(-1);

  function tryAugment(preIdx: number, visitedSeats: Uint8Array): boolean {
    const candidateSeats = preEvaluations[preIdx]!.eligibleSeatIndices;
    for (const seatIdx of candidateSeats) {
      if (visitedSeats[seatIdx] === 1) {
        continue;
      }
      visitedSeats[seatIdx] = 1;
      const currentOwner = seatOwnerPreIdx[seatIdx]!;
      if (currentOwner === -1 || tryAugment(currentOwner, visitedSeats)) {
        seatOwnerPreIdx[seatIdx] = preIdx;
        return true;
      }
    }
    return false;
  }

  for (let preIdx = 0; preIdx < preEvaluations.length; preIdx++) {
    if (preEvaluations[preIdx]!.immediateReason !== null) {
      continue;
    }
    const visitedSeats = new Uint8Array(seats.length);
    tryAugment(preIdx, visitedSeats);
  }

  const matchedSeatByPreIdx = new Map<number, ExpandedSeat>();
  for (let seatIdx = 0; seatIdx < seats.length; seatIdx++) {
    const owner = seatOwnerPreIdx[seatIdx]!;
    if (owner !== -1) {
      matchedSeatByPreIdx.set(owner, seats[seatIdx]!);
    }
  }

  const batchOutcomes: BatchEvaluationOutcome[] = [];
  let assignedBatches = 0;
  let unassignedBatches = 0;

  for (let preIdx = 0; preIdx < preEvaluations.length; preIdx++) {
    const pre = preEvaluations[preIdx]!;
    if (pre.immediateReason !== null) {
      unassignedBatches += 1;
      batchOutcomes.push(makeUnassigned(pre, pre.immediateReason));
      continue;
    }

    const matchedSeat = matchedSeatByPreIdx.get(preIdx);
    if (!matchedSeat) {
      unassignedBatches += 1;
      batchOutcomes.push(makeUnassigned(pre, 'slot_capacity'));
      continue;
    }

    assignedBatches += 1;
    const labReach = pre.reachableByLabId.get(matchedSeat.slot.labId)!;
    const deadlineSlackSeconds = Math.round(
      (pre.deadlineUtcMs - matchedSeat.slotStartUtcMs) / 1000
    );
    const waitBeforeSlotSeconds = Math.round(
      (matchedSeat.slotStartUtcMs - labReach.earliestTestStartUtcMs) / 1000
    );

    const assignedOutcome: AssignedBatchOutcome = {
      batchId: pre.batch.id,
      pickupNodeId: pre.batch.pickupNodeId,
      collectedAt: pre.batch.collectedAt,
      readyAt: pre.batch.readyAt,
      deadlineAt: pre.deadlineIso,
      earliestDispatchAt: pre.earliestDispatchIso!,
      status: 'assigned',
      assignedLabId: matchedSeat.slot.labId,
      assignedSlotId: matchedSeat.slot.id,
      assignedSeatId: matchedSeat.seatId,
      slotStartAt: matchedSeat.slot.testStartAt,
      routeNodeIds: labReach.routeNodeIds,
      routeEdgeIds: labReach.routeEdgeIds,
      travelSeconds: labReach.travelSeconds,
      arrivalAtLabAt: labReach.arrivalAtLabAt,
      earliestTestStartAt: labReach.earliestTestStartAt,
      deadlineSlackSeconds,
      waitBeforeSlotSeconds,
      reason: null,
      bestReachableLab: pre.bestReachableLab!,
    };
    batchOutcomes.push(assignedOutcome);
  }

  return {
    batchOutcomes,
    collectedBatches,
    assignedBatches,
    unassignedBatches,
  };
}
