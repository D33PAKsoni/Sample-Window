import { describe, expect, it } from 'vitest';
import { getReferenceScenarioPacket, rawReferencePacket } from '../fixtures';
import publicReferencePacket from '../public/scenarios/helene-phase1-synthetic/rev-01/scenario.json';
import {
  compareCrossing,
  evaluateScenario,
  rankCrossings,
  resolveAllCrossings,
  parseZonedIsoToUtcMs,
  ScenarioPacketV1,
  validatePacket,
} from '../src/domain';

function clonePacket(packet: ScenarioPacketV1): ScenarioPacketV1 {
  return JSON.parse(JSON.stringify(packet)) as ScenarioPacketV1;
}

describe('Phase 1 — ScenarioPacketV1 contract & bundled synthetic fixture', () => {
  it('validates the bundled synthetic fixture and resolves every ID reference', () => {
    const res = validatePacket(
      rawReferencePacket,
      'fixtures/phase1-reference.scenario.json'
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const packet = res.packet;
    expect(packet.crossings).toHaveLength(2);
    expect(packet.batches).toHaveLength(5);
    expect(packet.slots).toHaveLength(4);
    expect(packet.graph.nodes).toHaveLength(9);
    expect(packet.graph.edges).toHaveLength(20);
  });

  it('keeps public/scenarios pinned packet identical to fixtures/phase1-reference.scenario.json', () => {
    expect(publicReferencePacket).toEqual(rawReferencePacket);
  });

  it('rejects unsupported schema versions, orphan references, out-of-hours slots, and invalid timestamps', () => {
    const bad = clonePacket(getReferenceScenarioPacket()) as unknown as Record<
      string,
      unknown
    >;
    bad.schemaVersion = '2.0';
    const v1 = validatePacket(bad, 'bad-version.json');
    expect(v1.ok).toBe(false);
    if (!v1.ok) {
      expect(v1.errors[0]?.filePath).toBe('bad-version.json');
      expect(v1.errors.some((e) => e.code === 'unsupported_schema_version')).toBe(
        true
      );
    }

    const orphan = clonePacket(getReferenceScenarioPacket());
    orphan.batches[0]!.pickupNodeId = 'MISSING_HUB';
    orphan.slots[0]!.testStartAt = '2024-10-18T23:00:00Z'; // 19:00 EDT, after 17:00 lab close
    orphan.batches[1]!.readyAt = '2024-10-17T04:00:00-04:00'; // before collectedAt 05:00
    const v2 = validatePacket(orphan, 'orphan.json');
    expect(v2.ok).toBe(false);
    if (!v2.ok) {
      const codes = v2.errors.map((e) => `${e.field}:${e.code}`);
      expect(codes).toContain('batches[0].pickupNodeId:orphan_reference');
      expect(codes).toContain('slots[0].testStartAt:slot_outside_lab_hours');
      expect(codes).toContain('batches[1].readyAt:ready_before_collection');
    }

    const naiveTime = clonePacket(getReferenceScenarioPacket());
    naiveTime.defaultReplayAt = '2024-10-18T10:00:00'; // missing timezone offset
    const v3 = validatePacket(naiveTime);
    expect(v3.ok).toBe(false);
    if (!v3.ok) {
      expect(v3.errors.some((e) => e.field === 'defaultReplayAt')).toBe(true);
    }
  });
});

describe('Phase 1 — Reference fixture 5-versus-1, 1-versus-1, ranking, and 10:20 clock checks', () => {
  const packet = getReferenceScenarioPacket();
  const t1000 = '2024-10-18T10:00:00-04:00';
  const t1020 = '2024-10-18T10:20:00-04:00';

  it('passes the 5-versus-1 check on Crossing A at 10:00 (+4 delta)', () => {
    const comparisonA = compareCrossing(packet, t1000, 'crossing-A');

    expect(comparisonA.evidenceResolution.resolvedState).toBe('unknown');
    expect(comparisonA.assignedWhenAvailable).toBe(5);
    expect(comparisonA.assignedWhenUnavailable).toBe(1);
    expect(comparisonA.delta).toBe(4);

    expect(comparisonA.batchDiff.gainedBatchIds).toEqual([
      'B1',
      'B2',
      'B3',
      'B4',
    ]);
    expect(comparisonA.batchDiff.lostBatchIds).toEqual([]);
    expect(comparisonA.batchDiff.unchangedAssignedBatchIds).toEqual(['B5']);

    // Unavailable world: only B5 assigned, B1..B4 missed_deadline due to 80-min detour
    const unavailAssigned = comparisonA.unavailableResult.batchOutcomes.filter(
      (b) => b.status === 'assigned'
    );
    expect(unavailAssigned.map((b) => b.batchId)).toEqual(['B5']);
    expect(unavailAssigned[0]?.assignedLabId).toBe('L1');
    expect(unavailAssigned[0]?.assignedSlotId).toBe('slot-L1-1030');

    for (const id of ['B1', 'B2', 'B3', 'B4']) {
      const outcome = comparisonA.unavailableResult.batchOutcomes.find(
        (b) => b.batchId === id
      );
      expect(outcome?.status).toBe('unassigned');
      expect(outcome?.reason).toBe('missed_deadline');
    }

    // Available world: all 5 assigned with unique seats and valid slot capacities
    const availSeats = new Set<string>();
    const slotCounts = new Map<string, number>();
    for (const outcome of comparisonA.availableResult.batchOutcomes) {
      expect(outcome.status).toBe('assigned');
      if (outcome.status === 'assigned') {
        expect(availSeats.has(outcome.assignedSeatId)).toBe(false);
        availSeats.add(outcome.assignedSeatId);
        slotCounts.set(
          outcome.assignedSlotId,
          (slotCounts.get(outcome.assignedSlotId) ?? 0) + 1
        );
        expect(outcome.deadlineSlackSeconds).toBeGreaterThanOrEqual(0);
        expect(outcome.waitBeforeSlotSeconds).toBeGreaterThanOrEqual(0);
      }
    }
    expect(slotCounts.get('slot-L1-1030')).toBe(1);
    expect(slotCounts.get('slot-L1-1040')).toBe(2);
    expect(slotCounts.get('slot-L2-1045')).toBe(2);
    expect(slotCounts.get('slot-L2-1200') ?? 0).toBe(0);
  });

  it('passes the 1-versus-1 check on Crossing B at 10:00 (0 delta with Crossing A held unavailable)', () => {
    const comparisonB = compareCrossing(packet, t1000, 'crossing-B');

    expect(comparisonB.evidenceResolution.resolvedState).toBe('unknown');
    expect(comparisonB.assignedWhenAvailable).toBe(1);
    expect(comparisonB.assignedWhenUnavailable).toBe(1);
    expect(comparisonB.delta).toBe(0);
    expect(comparisonB.batchDiff.gainedBatchIds).toEqual([]);
    expect(comparisonB.batchDiff.lostBatchIds).toEqual([]);
    expect(comparisonB.batchDiff.unchangedAssignedBatchIds).toEqual(['B5']);
  });

  it('ranks Crossing A first (+4) and Crossing B second (0) at 10:00', () => {
    const ranking = rankCrossings(packet, t1000);

    expect(ranking.allZeroImpact).toBe(false);
    expect(ranking.baselineResult.counts.assignedBatches).toBe(1);
    expect(ranking.rankedCrossings).toHaveLength(2);

    const [first, second] = ranking.rankedCrossings;
    expect(first?.rank).toBe(1);
    expect(first?.crossingId).toBe('crossing-A');
    expect(first?.delta).toBe(4);
    expect(first?.assignedWhenAvailable).toBe(5);
    expect(first?.assignedWhenUnavailable).toBe(1);

    expect(second?.rank).toBe(2);
    expect(second?.crossingId).toBe('crossing-B');
    expect(second?.delta).toBe(0);
    expect(second?.assignedWhenAvailable).toBe(1);
    expect(second?.assignedWhenUnavailable).toBe(1);
  });

  it('returns 0 assignments in all branches when exercise clock advances to 10:20', () => {
    const ranking1020 = rankCrossings(packet, t1020);
    expect(ranking1020.allZeroImpact).toBe(true);
    expect(ranking1020.baselineResult.counts.assignedBatches).toBe(0);

    for (const ranked of ranking1020.rankedCrossings) {
      expect(ranked.assignedWhenAvailable).toBe(0);
      expect(ranked.assignedWhenUnavailable).toBe(0);
      expect(ranked.delta).toBe(0);
    }

    // Check why reachable batches fail at 10:20 even if Crossing A is open
    const compA1020 = compareCrossing(packet, t1020, 'crossing-A');
    const byId = new Map(
      compA1020.availableResult.batchOutcomes.map((b) => [b.batchId, b])
    );

    // B1..B4 reach L1 by 10:55 / 11:00 (within 11:00 deadline), but 10:30/10:40/10:45 passed and 12:00 is after 11:00
    for (const id of ['B1', 'B2', 'B3', 'B4']) {
      expect(byId.get(id)?.reason).toBe('no_eligible_slot');
      expect(byId.get(id)?.bestReachableLab?.meetsDeadlineByTravel).toBe(true);
    }
    // B5 reaches L1+buffer at 10:45, after its 10:34 deadline
    expect(byId.get('B5')?.reason).toBe('missed_deadline');
  });
});

describe('Phase 1 — Evidence integrity, edge cases, matching, and reason codes', () => {
  it('never resolves missing, future, stale, conflicting, unreviewed, scheduled, or aerial-only evidence as open', () => {
    const base = clonePacket(getReferenceScenarioPacket());
    const replayAt = '2024-10-18T10:00:00-04:00';
    const replayMs = parseZonedIsoToUtcMs(replayAt)!;

    // 1. Missing evidence
    const missingPkt = clonePacket(base);
    missingPkt.crossings[0]!.evidenceIds = [];
    missingPkt.observations = missingPkt.observations.filter(
      (o) => o.crossingId !== 'crossing-A'
    );
    expect(
      resolveAllCrossings(missingPkt, replayMs).get('crossing-A')?.resolvedState
    ).toBe('unknown');

    // 2. Future official open evidence (availableFrom > replayAt)
    const futurePkt = clonePacket(missingPkt);
    futurePkt.observations.push({
      id: 'obs-future-open',
      sourceId: 'src-ncdot-bulletin-sim',
      crossingId: 'crossing-A',
      matchedEdgeIds: ['edge-W-E', 'edge-E-W'],
      type: 'official_status',
      assertion: 'open',
      observedAt: '2024-10-18T10:05:00-04:00',
      availableFrom: '2024-10-18T10:15:00-04:00',
      reviewState: 'reviewed',
      summary: 'Future confirmation after 10:00 clock.',
    });
    futurePkt.crossings[0]!.evidenceIds = ['obs-future-open'];
    const futureRes = resolveAllCrossings(futurePkt, replayMs).get('crossing-A')!;
    expect(futureRes.resolvedState).toBe('unknown');
    expect(futureRes.reason).toBe('future_only');

    // 3. Conflicting active official records (open + closed)
    const conflictPkt = clonePacket(missingPkt);
    conflictPkt.observations.push(
      {
        id: 'obs-open-1',
        sourceId: 'src-ncdot-bulletin-sim',
        crossingId: 'crossing-A',
        matchedEdgeIds: ['edge-W-E', 'edge-E-W'],
        type: 'official_status',
        assertion: 'open',
        observedAt: '2024-10-18T09:00:00-04:00',
        availableFrom: '2024-10-18T09:10:00-04:00',
        reviewState: 'reviewed',
        summary: 'Open report.',
      },
      {
        id: 'obs-closed-2',
        sourceId: 'src-county-culvert-log',
        crossingId: 'crossing-A',
        matchedEdgeIds: ['edge-W-E', 'edge-E-W'],
        type: 'official_status',
        assertion: 'closed',
        observedAt: '2024-10-18T09:05:00-04:00',
        availableFrom: '2024-10-18T09:15:00-04:00',
        reviewState: 'reviewed',
        summary: 'Conflicting closed report.',
      }
    );
    conflictPkt.crossings[0]!.evidenceIds = ['obs-open-1', 'obs-closed-2'];
    const conflictRes = resolveAllCrossings(conflictPkt, replayMs).get(
      'crossing-A'
    )!;
    expect(conflictRes.resolvedState).toBe('unknown');
    expect(conflictRes.reason).toBe('conflicting_evidence');

    // 4. Draft official open evidence
    const draftPkt = clonePacket(missingPkt);
    draftPkt.observations.push({
      id: 'obs-draft-open',
      sourceId: 'src-ncdot-bulletin-sim',
      crossingId: 'crossing-A',
      matchedEdgeIds: ['edge-W-E', 'edge-E-W'],
      type: 'official_status',
      assertion: 'open',
      observedAt: '2024-10-18T09:00:00-04:00',
      availableFrom: '2024-10-18T09:10:00-04:00',
      reviewState: 'draft',
      summary: 'Unreviewed draft open record.',
    });
    draftPkt.crossings[0]!.evidenceIds = ['obs-draft-open'];
    expect(
      resolveAllCrossings(draftPkt, replayMs).get('crossing-A')?.resolvedState
    ).toBe('unknown');

    // 5. Aerial imagery missing capture time -> incomplete_imagery & unknown
    const incompleteImgPkt = clonePacket(missingPkt);
    incompleteImgPkt.observations.push({
      id: 'obs-img-no-time',
      sourceId: 'src-noaa-overflight-sim',
      crossingId: 'crossing-A',
      matchedEdgeIds: ['edge-W-E', 'edge-E-W'],
      type: 'aerial_imagery',
      assertion: 'open',
      observedAt: null,
      availableFrom: '2024-10-18T08:00:00-04:00',
      reviewState: 'reviewed',
      summary: 'Crop without capture timestamp.',
    });
    incompleteImgPkt.crossings[0]!.evidenceIds = ['obs-img-no-time'];
    const imgRes = resolveAllCrossings(incompleteImgPkt, replayMs).get(
      'crossing-A'
    )!;
    expect(imgRes.resolvedState).toBe('unknown');
    expect(imgRes.reason).toBe('incomplete_imagery');

    // 6. Reference packet already verifies scheduled + aerial (Crossing A) and expired official (Crossing B)
    const refRes = resolveAllCrossings(base, replayMs);
    expect(refRes.get('crossing-A')?.resolvedState).toBe('unknown');
    expect(refRes.get('crossing-A')?.reason).toBe('scheduled_only');
    expect(refRes.get('crossing-B')?.resolvedState).toBe('unknown');
    expect(refRes.get('crossing-B')?.reason).toBe('expired_evidence');
  });

  it('distinguishes all six unassigned reason codes, one-way legs, exact cutoff boundaries, and augmenting-path slot capacity', () => {
    const pkt = clonePacket(getReferenceScenarioPacket());
    const replayAt = '2024-10-18T10:00:00-04:00';

    // Close detour W->D (one-way closure!) while D->W stays open, and keep crossings A & B unknown (closed in baseline)
    const edgeWD = pkt.graph.edges.find((e) => e.id === 'edge-W-D')!;
    edgeWD.modeledState = 'closed';

    // B1: not_yet_collected (collected after 10:00)
    pkt.batches[0]!.collectedAt = '2024-10-18T10:15:00-04:00';
    pkt.batches[0]!.readyAt = '2024-10-18T10:15:00-04:00';

    // B2: no_compatible_lab
    pkt.batches[1]!.allowedLabIds = [];

    // B3 at H2: only allowed L1/L2, and W->D is closed while W->E is unknown(closed) -> disconnected (no_route)!
    // B4 at H3: exact cutoff boundary test + shared slot capacity with B5!
    pkt.batches[3]!.pickupNodeId = 'H3';
    // H3 -> E (10m) -> L1 (10m) + 5m buffer = 25m -> 10:25 earliest test start.
    // Set B4 collectedAt so deadline is EXACTLY 10:30 (04:30 on D-1 + 30h = 10:30 on D), matching slot-L1-1030 (cap 1)!
    pkt.batches[3]!.collectedAt = '2024-10-17T04:30:00-04:00';
    pkt.batches[3]!.readyAt = '2024-10-18T10:00:00-04:00';

    // B5 is also at H3 with deadline 10:34, so BOTH B4 and B5 compete for the single seat at slot-L1-1030!
    // Add B6 at H3 whose deadline is 10:44 (can reach L1 by 10:25, eligible for 10:30 and 10:40) to test augmenting path!
    pkt.batches.push({
      id: 'B6',
      label: 'Batch B6 (Augmenting Path Test)',
      pickupNodeId: 'H3',
      collectedAt: '2024-10-17T04:44:00-04:00', // deadline 10:44 -> eligible for L1 10:30 AND L1 10:40
      readyAt: '2024-10-18T10:00:00-04:00',
      allowedLabIds: ['L1'],
      capacityUnits: 1,
    });

    // Also add B7 at H3 with collectedAt giving deadline 10:24 (1 minute before 10:25 earliest test start -> missed_deadline)
    pkt.batches.push({
      id: 'B7',
      label: 'Batch B7 (Missed Deadline Test)',
      pickupNodeId: 'H3',
      collectedAt: '2024-10-17T04:24:00-04:00', // deadline 10:24 < 10:25
      readyAt: '2024-10-18T10:00:00-04:00',
      allowedLabIds: ['L1'],
      capacityUnits: 1,
    });

    // Also add B8 at H3 allowed ONLY at L2, with deadline 10:40 (reaches L2 at 10:27 <= 10:40, but L2 first slot is 10:45 -> no_eligible_slot)
    pkt.batches.push({
      id: 'B8',
      label: 'Batch B8 (No Eligible Slot Test)',
      pickupNodeId: 'H3',
      collectedAt: '2024-10-17T04:40:00-04:00', // deadline 10:40; L2 earliest test start 10:27, L2 slots 10:45 & 12:00
      readyAt: '2024-10-18T10:00:00-04:00',
      allowedLabIds: ['L2'],
      capacityUnits: 1,
    });

    expect(validatePacket(pkt).ok).toBe(true);

    const evalRes = evaluateScenario(pkt, replayAt);
    const byId = new Map(evalRes.batchOutcomes.map((b) => [b.batchId, b]));

    expect(byId.get('B1')?.reason).toBe('not_yet_collected');
    expect(byId.get('B2')?.reason).toBe('no_compatible_lab');
    expect(byId.get('B3')?.reason).toBe('no_route');

    // Between B4 (only 10:30) and B5 (only 10:30), one gets slot-L1-1030 and the other gets slot_capacity;
    // B6 (eligible for 10:30 and 10:40) MUST be routed to 10:40 so total assigned is maximized (2 assigned: one on 10:30, B6 on 10:40)!
    expect(byId.get('B4')?.status).toBe('assigned');
    expect(byId.get('B4')?.assignedSlotId).toBe('slot-L1-1030');
    expect(byId.get('B4')?.deadlineSlackSeconds).toBe(0); // exact boundary!
    expect(byId.get('B5')?.reason).toBe('slot_capacity');
    expect(byId.get('B6')?.status).toBe('assigned');
    expect(byId.get('B6')?.assignedSlotId).toBe('slot-L1-1040');

    expect(byId.get('B7')?.reason).toBe('missed_deadline');
    expect(byId.get('B8')?.reason).toBe('no_eligible_slot');
  });

  it('enforces monotonicity when adding open crossings, applies what-if to both directions, and breaks ranking ties deterministically by crossingId', () => {
    const packet = getReferenceScenarioPacket();
    const t1000 = '2024-10-18T10:00:00-04:00';

    const countNone = evaluateScenario(packet, t1000, {
      crossingOverrides: { 'crossing-A': 'closed', 'crossing-B': 'closed' },
    }).counts.assignedBatches;
    const countA = evaluateScenario(packet, t1000, {
      crossingOverrides: { 'crossing-A': 'open', 'crossing-B': 'closed' },
    }).counts.assignedBatches;
    const countB = evaluateScenario(packet, t1000, {
      crossingOverrides: { 'crossing-A': 'closed', 'crossing-B': 'open' },
    }).counts.assignedBatches;
    const countBoth = evaluateScenario(packet, t1000, {
      crossingOverrides: { 'crossing-A': 'open', 'crossing-B': 'open' },
    }).counts.assignedBatches;

    expect(countA).toBeGreaterThanOrEqual(countNone);
    expect(countB).toBeGreaterThanOrEqual(countNone);
    expect(countBoth).toBeGreaterThanOrEqual(countA);
    expect(countBoth).toBeGreaterThanOrEqual(countB);

    // Reverse-direction traversal across Crossing A (E -> W): place a batch at H3 allowed only at a new west-side lab at H1
    const reversePkt = clonePacket(packet);
    reversePkt.labs.push({
      id: 'LW',
      label: 'West Lab Synthetic',
      nodeId: 'H1',
      intakeBufferSeconds: 300,
      hours: {
        opensAt: '2024-10-18T08:00:00-04:00',
        closesAt: '2024-10-18T17:00:00-04:00',
      },
    });
    reversePkt.slots.push({
      id: 'slot-LW-1035',
      labId: 'LW',
      testStartAt: '2024-10-18T14:35:00Z', // 10:35 EDT
      capacity: 1,
    });
    reversePkt.batches = [
      {
        id: 'B-REV',
        label: 'Reverse Batch (H3 to West Lab)',
        pickupNodeId: 'H3',
        collectedAt: '2024-10-17T04:40:00-04:00', // deadline 10:40
        readyAt: '2024-10-18T10:00:00-04:00',
        allowedLabIds: ['LW'],
        capacityUnits: 1,
      },
    ];
    expect(validatePacket(reversePkt).ok).toBe(true);
    // H3 -> E (10m) -> W (10m via edge-E-W!) -> H1 (10m) + 5m buffer = 35m -> 10:35 when Crossing A is open
    const revComp = compareCrossing(reversePkt, t1000, 'crossing-A');
    expect(revComp.assignedWhenUnavailable).toBe(0);
    expect(revComp.assignedWhenAvailable).toBe(1);

    // Deterministic tie-breaking at 10:20 when both crossings have delta 0
    const tied = rankCrossings(packet, '2024-10-18T10:20:00-04:00');
    expect(tied.rankedCrossings.map((c) => c.crossingId)).toEqual([
      'crossing-A',
      'crossing-B',
    ]);
  });
});
