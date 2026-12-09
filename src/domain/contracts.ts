export const SUPPORTED_SCHEMA_VERSION = '1.0' as const;
export const ENGINE_VERSION = '0.1.0-phase1' as const;

export type RoadNodeKind = 'hub' | 'junction' | 'lab';
export type StaticEdgeState = 'open' | 'closed';
export type EffectiveEdgeState = 'open' | 'closed';
export type ResolvedCrossingState = 'open' | 'closed' | 'unknown';

export type ObservationType =
  | 'official_status'
  | 'scheduled_notice'
  | 'aerial_imagery'
  | 'field_report';

export type ObservationAssertion =
  | 'open'
  | 'closed'
  | 'scheduled_open'
  | 'damaged'
  | 'unclear';

export type ReviewState = 'reviewed' | 'draft' | 'rejected';

export interface SchematicPoint {
  x: number;
  y: number;
}

export interface RoadNode {
  id: string;
  label: string;
  kind: RoadNodeKind;
  schematic?: SchematicPoint;
}

export interface RoadEdge {
  id: string;
  from: string;
  to: string;
  travelSeconds: number;
  geometryRef: string;
  crossingId?: string;
  modeledState?: StaticEdgeState;
  label?: string;
}

export interface Crossing {
  id: string;
  label: string;
  corridor?: string;
  edgeIds: string[];
  evidenceIds: string[];
}

export interface Source {
  id: string;
  title: string;
  organization: string;
  url: string;
  dataRights: string;
  publishedAt?: string;
}

export interface Observation {
  id: string;
  sourceId: string;
  crossingId: string;
  matchedEdgeIds: string[];
  type: ObservationType;
  assertion: ObservationAssertion;
  observedAt: string | null;
  availableFrom: string;
  validFrom?: string;
  validUntil?: string;
  reviewState: ReviewState;
  summary: string;
}

export interface Batch {
  id: string;
  label: string;
  pickupNodeId: string;
  collectedAt: string;
  readyAt: string;
  allowedLabIds: string[];
  capacityUnits: 1;
}

export interface LabHours {
  opensAt: string;
  closesAt: string;
}

export interface Lab {
  id: string;
  label: string;
  nodeId: string;
  intakeBufferSeconds: number;
  hours: LabHours;
}

export interface LabSlot {
  id: string;
  labId: string;
  testStartAt: string;
  capacity: number;
}

export interface ScenarioRules {
  maxHoldingSeconds: number;
  ruleName: string;
  ruleSourceId?: string;
}

export interface ScenarioPacketV1 {
  schemaVersion: typeof SUPPORTED_SCHEMA_VERSION;
  scenarioId: string;
  revision: string;
  name: string;
  description: string;
  timeZone: string;
  dataTimestamp: string;
  defaultReplayAt: string;
  rules: ScenarioRules;
  graph: {
    nodes: RoadNode[];
    edges: RoadEdge[];
  };
  crossings: Crossing[];
  sources: Source[];
  observations: Observation[];
  batches: Batch[];
  labs: Lab[];
  slots: LabSlot[];
}

export type UnassignedReasonCode =
  | 'not_yet_collected'
  | 'no_compatible_lab'
  | 'no_route'
  | 'missed_deadline'
  | 'no_eligible_slot'
  | 'slot_capacity';

export type EvidenceResolutionReason =
  | 'confirmed_open'
  | 'confirmed_closed'
  | 'missing_evidence'
  | 'future_only'
  | 'unreviewed_only'
  | 'expired_evidence'
  | 'not_yet_valid'
  | 'imagery_only'
  | 'incomplete_imagery'
  | 'scheduled_only'
  | 'non_authoritative'
  | 'conflicting_evidence';

export interface EvaluatedObservationStatus {
  observationId: string;
  sourceId: string;
  availableAtReplay: boolean;
  withinValidityWindow: boolean;
  isIncompleteImagery: boolean;
  isAuthoritativeStatus: boolean;
  exclusionNote: string | null;
}

export interface CrossingEvidenceResolution {
  crossingId: string;
  resolvedState: ResolvedCrossingState;
  reason: EvidenceResolutionReason;
  explanation: string;
  activeAuthoritativeObservationIds: string[];
  visibleObservationIds: string[];
  observationStatuses: EvaluatedObservationStatus[];
}

export interface ReachableLabSummary {
  labId: string;
  routeNodeIds: string[];
  routeEdgeIds: string[];
  travelSeconds: number;
  arrivalAtLabAt: string;
  arrivalAtLabUtcMs: number;
  earliestTestStartAt: string;
  earliestTestStartUtcMs: number;
  meetsDeadlineByTravel: boolean;
}

export interface AssignedBatchOutcome {
  batchId: string;
  pickupNodeId: string;
  collectedAt: string;
  readyAt: string;
  deadlineAt: string;
  earliestDispatchAt: string;
  status: 'assigned';
  assignedLabId: string;
  assignedSlotId: string;
  assignedSeatId: string;
  slotStartAt: string;
  routeNodeIds: string[];
  routeEdgeIds: string[];
  travelSeconds: number;
  arrivalAtLabAt: string;
  earliestTestStartAt: string;
  deadlineSlackSeconds: number;
  waitBeforeSlotSeconds: number;
  reason: null;
  bestReachableLab: ReachableLabSummary;
}

export interface UnassignedBatchOutcome {
  batchId: string;
  pickupNodeId: string;
  collectedAt: string;
  readyAt: string;
  deadlineAt: string;
  earliestDispatchAt: string | null;
  status: 'unassigned';
  assignedLabId: null;
  assignedSlotId: null;
  assignedSeatId: null;
  slotStartAt: null;
  routeNodeIds: null;
  routeEdgeIds: null;
  travelSeconds: null;
  arrivalAtLabAt: null;
  earliestTestStartAt: null;
  deadlineSlackSeconds: null;
  waitBeforeSlotSeconds: null;
  reason: UnassignedReasonCode;
  bestReachableLab: ReachableLabSummary | null;
}

export type BatchEvaluationOutcome = AssignedBatchOutcome | UnassignedBatchOutcome;

export interface ScenarioAssumptionsInput {
  crossingOverrides?: Record<string, EffectiveEdgeState>;
}

export interface EffectiveCrossingAssumption {
  crossingId: string;
  resolvedState: ResolvedCrossingState;
  effectiveState: EffectiveEdgeState;
  overridden: boolean;
  reason: EvidenceResolutionReason;
  activeAuthoritativeObservationIds: string[];
}

export interface EvaluationResult {
  scenarioId: string;
  packetRevision: string;
  engineVersion: typeof ENGINE_VERSION;
  replayAt: string;
  replayAtUtcMs: number;
  assumptions: {
    defaultUncertainState: 'closed';
    crossingOverrides: Record<string, EffectiveEdgeState>;
    effectiveCrossingStates: Record<string, EffectiveCrossingAssumption>;
  };
  counts: {
    totalBatches: number;
    collectedBatches: number;
    assignedBatches: number;
    unassignedBatches: number;
  };
  batchOutcomes: BatchEvaluationOutcome[];
}

export type BatchComparisonChange =
  | 'gained'
  | 'lost'
  | 'reassigned'
  | 'unchanged_assigned'
  | 'unchanged_unassigned';

export interface PerBatchComparison {
  batchId: string;
  change: BatchComparisonChange;
  whenAvailable: BatchEvaluationOutcome;
  whenUnavailable: BatchEvaluationOutcome;
}

export interface CrossingComparison {
  crossingId: string;
  crossingLabel: string;
  evidenceResolution: CrossingEvidenceResolution;
  assignedWhenAvailable: number;
  assignedWhenUnavailable: number;
  delta: number;
  availableResult: EvaluationResult;
  unavailableResult: EvaluationResult;
  batchDiff: {
    gainedBatchIds: string[];
    lostBatchIds: string[];
    reassignedBatchIds: string[];
    unchangedAssignedBatchIds: string[];
    unchangedUnassignedBatchIds: string[];
    perBatchChanges: PerBatchComparison[];
  };
}

export interface RankedCrossing extends CrossingComparison {
  rank: number;
}

export interface RankingResult {
  scenarioId: string;
  packetRevision: string;
  engineVersion: typeof ENGINE_VERSION;
  replayAt: string;
  replayAtUtcMs: number;
  baselineResult: EvaluationResult;
  rankedCrossings: RankedCrossing[];
  nonCandidateCrossings: CrossingEvidenceResolution[];
  allZeroImpact: boolean;
}

export interface ValidationIssue {
  filePath: string;
  field: string;
  code: string;
  message: string;
}

export type ValidationResult =
  | { ok: true; packet: ScenarioPacketV1; errors: [] }
  | { ok: false; packet?: undefined; errors: ValidationIssue[] };

const ZONED_ISO_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2})$/;

const UTC_Z_ISO_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/;

export function parseZonedIsoToUtcMs(iso: string): number | null {
  if (typeof iso !== 'string') {
    return null;
  }
  const match = ZONED_ISO_REGEX.exec(iso);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const msRaw = match[7] ? match[7].padEnd(3, '0') : '000';
  const millisecond = Number(msRaw);
  const offsetToken = match[8]!;

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return null;
  }

  const localAsUtc = Date.UTC(year, month - 1, day, hour, minute, second, millisecond);
  const verify = new Date(localAsUtc);
  if (
    verify.getUTCFullYear() !== year ||
    verify.getUTCMonth() !== month - 1 ||
    verify.getUTCDate() !== day ||
    verify.getUTCHours() !== hour ||
    verify.getUTCMinutes() !== minute ||
    verify.getUTCSeconds() !== second
  ) {
    return null;
  }

  let offsetMinutes = 0;
  if (offsetToken !== 'Z') {
    const sign = offsetToken.startsWith('-') ? -1 : 1;
    const offHours = Number(offsetToken.slice(1, 3));
    const offMins = Number(offsetToken.slice(4, 6));
    if (offHours > 23 || offMins > 59) {
      return null;
    }
    offsetMinutes = sign * (offHours * 60 + offMins);
  }

  return localAsUtc - offsetMinutes * 60_000;
}

export function parseUtcZIsoToUtcMs(iso: string): number | null {
  if (typeof iso !== 'string' || !UTC_Z_ISO_REGEX.test(iso)) {
    return null;
  }
  return parseZonedIsoToUtcMs(iso);
}

export function formatUtcIso(utcMs: number): string {
  return new Date(utcMs).toISOString().replace('.000Z', 'Z');
}

export function formatZonedDisplay(
  utcMs: number,
  timeZone: string,
  includeDate = false
): string {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: includeDate ? 'numeric' : undefined,
    month: includeDate ? 'short' : undefined,
    day: includeDate ? '2-digit' : undefined,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZoneName: includeDate ? 'short' : undefined,
  });
  return formatter.format(new Date(utcMs));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function validatePacket(
  input: unknown,
  filePath = 'scenario.json'
): ValidationResult {
  const errors: ValidationIssue[] = [];
  const pushError = (field: string, code: string, message: string) => {
    errors.push({ filePath, field, code, message });
  };

  if (!isRecord(input)) {
    pushError('$', 'invalid_root', 'Packet root must be a JSON object.');
    return { ok: false, errors };
  }

  if (input.schemaVersion !== SUPPORTED_SCHEMA_VERSION) {
    pushError(
      'schemaVersion',
      'unsupported_schema_version',
      `Expected schemaVersion "${SUPPORTED_SCHEMA_VERSION}", received ${JSON.stringify(input.schemaVersion)}.`
    );
  }

  for (const key of ['scenarioId', 'revision', 'name', 'description'] as const) {
    if (!isNonEmptyString(input[key])) {
      pushError(key, 'required_string', `Field "${key}" must be a non-empty string.`);
    }
  }

  if (!isNonEmptyString(input.timeZone) || !isValidTimeZone(input.timeZone)) {
    pushError(
      'timeZone',
      'invalid_timezone',
      'Field "timeZone" must be a valid IANA time zone identifier.'
    );
  }

  if (!isNonEmptyString(input.dataTimestamp) || parseZonedIsoToUtcMs(input.dataTimestamp) === null) {
    pushError(
      'dataTimestamp',
      'invalid_timestamp',
      'Field "dataTimestamp" must be a zoned ISO-8601 timestamp.'
    );
  }

  if (
    !isNonEmptyString(input.defaultReplayAt) ||
    parseZonedIsoToUtcMs(input.defaultReplayAt) === null
  ) {
    pushError(
      'defaultReplayAt',
      'invalid_timestamp',
      'Field "defaultReplayAt" must be a zoned ISO-8601 timestamp.'
    );
  }

  // Sources
  const sourceIds = new Set<string>();
  if (!Array.isArray(input.sources)) {
    pushError('sources', 'required_array', 'Field "sources" must be an array.');
  } else {
    input.sources.forEach((src, i) => {
      const base = `sources[${i}]`;
      if (!isRecord(src)) {
        pushError(base, 'invalid_object', 'Source must be an object.');
        return;
      }
      if (!isNonEmptyString(src.id)) {
        pushError(`${base}.id`, 'required_string', 'Source id must be a non-empty string.');
      } else if (sourceIds.has(src.id)) {
        pushError(`${base}.id`, 'duplicate_id', `Duplicate source id "${src.id}".`);
      } else {
        sourceIds.add(src.id);
      }
      for (const f of ['title', 'organization', 'url', 'dataRights'] as const) {
        if (!isNonEmptyString(src[f])) {
          pushError(`${base}.${f}`, 'required_string', `Source "${f}" must be a non-empty string.`);
        }
      }
      if (
        src.publishedAt !== undefined &&
        (!isNonEmptyString(src.publishedAt) || parseZonedIsoToUtcMs(src.publishedAt) === null)
      ) {
        pushError(
          `${base}.publishedAt`,
          'invalid_timestamp',
          'Source publishedAt must be a zoned ISO-8601 timestamp when provided.'
        );
      }
    });
  }

  // Rules
  if (!isRecord(input.rules)) {
    pushError('rules', 'required_object', 'Field "rules" must be an object.');
  } else {
    if (
      typeof input.rules.maxHoldingSeconds !== 'number' ||
      !Number.isInteger(input.rules.maxHoldingSeconds) ||
      input.rules.maxHoldingSeconds <= 0
    ) {
      pushError(
        'rules.maxHoldingSeconds',
        'invalid_positive_integer',
        'rules.maxHoldingSeconds must be a positive integer.'
      );
    }
    if (!isNonEmptyString(input.rules.ruleName)) {
      pushError('rules.ruleName', 'required_string', 'rules.ruleName must be a non-empty string.');
    }
    if (input.rules.ruleSourceId !== undefined) {
      if (!isNonEmptyString(input.rules.ruleSourceId)) {
        pushError(
          'rules.ruleSourceId',
          'invalid_reference',
          'rules.ruleSourceId must be a non-empty string when provided.'
        );
      } else if (!sourceIds.has(input.rules.ruleSourceId)) {
        pushError(
          'rules.ruleSourceId',
          'orphan_reference',
          `rules.ruleSourceId references unknown source "${input.rules.ruleSourceId}".`
        );
      }
    }
  }

  // Graph
  const nodeIds = new Set<string>();
  const edgeMap = new Map<string, Record<string, unknown>>();
  if (!isRecord(input.graph)) {
    pushError('graph', 'required_object', 'Field "graph" must be an object.');
  } else {
    if (!Array.isArray(input.graph.nodes) || input.graph.nodes.length === 0) {
      pushError('graph.nodes', 'required_array', 'graph.nodes must be a non-empty array.');
    } else {
      input.graph.nodes.forEach((node, i) => {
        const base = `graph.nodes[${i}]`;
        if (!isRecord(node)) {
          pushError(base, 'invalid_object', 'RoadNode must be an object.');
          return;
        }
        if (!isNonEmptyString(node.id)) {
          pushError(`${base}.id`, 'required_string', 'RoadNode id must be a non-empty string.');
        } else if (nodeIds.has(node.id)) {
          pushError(`${base}.id`, 'duplicate_id', `Duplicate RoadNode id "${node.id}".`);
        } else {
          nodeIds.add(node.id);
        }
        if (!isNonEmptyString(node.label)) {
          pushError(`${base}.label`, 'required_string', 'RoadNode label must be a non-empty string.');
        }
        if (node.kind !== 'hub' && node.kind !== 'junction' && node.kind !== 'lab') {
          pushError(
            `${base}.kind`,
            'invalid_enum',
            'RoadNode kind must be one of "hub", "junction", or "lab".'
          );
        }
        if (node.schematic !== undefined) {
          if (
            !isRecord(node.schematic) ||
            typeof node.schematic.x !== 'number' ||
            !Number.isFinite(node.schematic.x) ||
            typeof node.schematic.y !== 'number' ||
            !Number.isFinite(node.schematic.y)
          ) {
            pushError(
              `${base}.schematic`,
              'invalid_coordinates',
              'RoadNode schematic coordinates must be finite numbers { x, y }.'
            );
          }
        }
      });
    }

    if (!Array.isArray(input.graph.edges) || input.graph.edges.length === 0) {
      pushError('graph.edges', 'required_array', 'graph.edges must be a non-empty array.');
    } else {
      input.graph.edges.forEach((edge, i) => {
        const base = `graph.edges[${i}]`;
        if (!isRecord(edge)) {
          pushError(base, 'invalid_object', 'RoadEdge must be an object.');
          return;
        }
        if (!isNonEmptyString(edge.id)) {
          pushError(`${base}.id`, 'required_string', 'RoadEdge id must be a non-empty string.');
        } else if (edgeMap.has(edge.id)) {
          pushError(`${base}.id`, 'duplicate_id', `Duplicate RoadEdge id "${edge.id}".`);
        } else {
          edgeMap.set(edge.id, edge);
        }

        if (!isNonEmptyString(edge.from) || !nodeIds.has(edge.from)) {
          pushError(
            `${base}.from`,
            'orphan_reference',
            `RoadEdge "from" references unknown node ${JSON.stringify(edge.from)}.`
          );
        }
        if (!isNonEmptyString(edge.to) || !nodeIds.has(edge.to)) {
          pushError(
            `${base}.to`,
            'orphan_reference',
            `RoadEdge "to" references unknown node ${JSON.stringify(edge.to)}.`
          );
        }
        if (
          typeof edge.travelSeconds !== 'number' ||
          !Number.isFinite(edge.travelSeconds) ||
          edge.travelSeconds <= 0
        ) {
          pushError(
            `${base}.travelSeconds`,
            'invalid_positive_number',
            'RoadEdge travelSeconds must be a positive finite number.'
          );
        }
        if (!isNonEmptyString(edge.geometryRef)) {
          pushError(
            `${base}.geometryRef`,
            'required_string',
            'RoadEdge geometryRef must be a non-empty string.'
          );
        }

        if (edge.crossingId === undefined) {
          if (edge.modeledState !== 'open' && edge.modeledState !== 'closed') {
            pushError(
              `${base}.modeledState`,
              'missing_modeled_state',
              'Non-crossing RoadEdge must carry an explicit modeledState of "open" or "closed".'
            );
          }
        } else {
          if (!isNonEmptyString(edge.crossingId)) {
            pushError(
              `${base}.crossingId`,
              'invalid_reference',
              'RoadEdge crossingId must be a non-empty string when provided.'
            );
          }
          if (edge.modeledState !== undefined) {
            pushError(
              `${base}.modeledState`,
              'conflicting_edge_state',
              'Crossing-linked RoadEdge must not define static modeledState; crossing resolution governs its state.'
            );
          }
        }
      });
    }
  }

  // Crossings
  const crossingMap = new Map<string, { edgeIds: Set<string>; evidenceIds: Set<string> }>();
  if (!Array.isArray(input.crossings)) {
    pushError('crossings', 'required_array', 'Field "crossings" must be an array.');
  } else {
    input.crossings.forEach((crossing, i) => {
      const base = `crossings[${i}]`;
      if (!isRecord(crossing)) {
        pushError(base, 'invalid_object', 'Crossing must be an object.');
        return;
      }
      if (!isNonEmptyString(crossing.id)) {
        pushError(`${base}.id`, 'required_string', 'Crossing id must be a non-empty string.');
        return;
      }
      if (crossingMap.has(crossing.id)) {
        pushError(`${base}.id`, 'duplicate_id', `Duplicate Crossing id "${crossing.id}".`);
        return;
      }
      if (!isNonEmptyString(crossing.label)) {
        pushError(`${base}.label`, 'required_string', 'Crossing label must be a non-empty string.');
      }

      const cEdges = new Set<string>();
      if (!Array.isArray(crossing.edgeIds) || crossing.edgeIds.length === 0) {
        pushError(
          `${base}.edgeIds`,
          'required_array',
          'Crossing edgeIds must be a non-empty array of linked directed edges.'
        );
      } else {
        crossing.edgeIds.forEach((edgeId, j) => {
          if (!isNonEmptyString(edgeId) || !edgeMap.has(edgeId)) {
            pushError(
              `${base}.edgeIds[${j}]`,
              'orphan_reference',
              `Crossing "${crossing.id}" references unknown edge ${JSON.stringify(edgeId)}.`
            );
          } else {
            const edgeObj = edgeMap.get(edgeId)!;
            if (edgeObj.crossingId !== crossing.id) {
              pushError(
                `${base}.edgeIds[${j}]`,
                'crossing_link_mismatch',
                `Edge "${edgeId}" has crossingId=${JSON.stringify(edgeObj.crossingId)}, expected "${crossing.id}".`
              );
            }
            cEdges.add(edgeId);
          }
        });
      }

      const cEvidence = new Set<string>();
      if (!Array.isArray(crossing.evidenceIds)) {
        pushError(`${base}.evidenceIds`, 'required_array', 'Crossing evidenceIds must be an array.');
      } else {
        crossing.evidenceIds.forEach((obsId, j) => {
          if (!isNonEmptyString(obsId)) {
            pushError(
              `${base}.evidenceIds[${j}]`,
              'required_string',
              'Crossing evidenceId must be a non-empty string.'
            );
          } else {
            cEvidence.add(obsId);
          }
        });
      }

      crossingMap.set(crossing.id, { edgeIds: cEdges, evidenceIds: cEvidence });
    });
  }

  // Verify every edge with crossingId resolves to an existing crossing that lists it
  if (isRecord(input.graph) && Array.isArray(input.graph.edges)) {
    input.graph.edges.forEach((edge, i) => {
      if (isRecord(edge) && isNonEmptyString(edge.crossingId) && isNonEmptyString(edge.id)) {
        const cEntry = crossingMap.get(edge.crossingId);
        if (!cEntry) {
          pushError(
            `graph.edges[${i}].crossingId`,
            'orphan_reference',
            `RoadEdge "${edge.id}" references unknown crossing "${edge.crossingId}".`
          );
        } else if (!cEntry.edgeIds.has(edge.id)) {
          pushError(
            `graph.edges[${i}].crossingId`,
            'crossing_link_mismatch',
            `RoadEdge "${edge.id}" sets crossingId="${edge.crossingId}", which does not list "${edge.id}" in edgeIds.`
          );
        }
      }
    });
  }

  // Observations
  const observationMap = new Map<string, Record<string, unknown>>();
  const validObsTypes = new Set([
    'official_status',
    'scheduled_notice',
    'aerial_imagery',
    'field_report',
  ]);
  const validAssertions = new Set([
    'open',
    'closed',
    'scheduled_open',
    'damaged',
    'unclear',
  ]);
  const validReviewStates = new Set(['reviewed', 'draft', 'rejected']);

  if (!Array.isArray(input.observations)) {
    pushError('observations', 'required_array', 'Field "observations" must be an array.');
  } else {
    input.observations.forEach((obs, i) => {
      const base = `observations[${i}]`;
      if (!isRecord(obs)) {
        pushError(base, 'invalid_object', 'Observation must be an object.');
        return;
      }
      if (!isNonEmptyString(obs.id)) {
        pushError(`${base}.id`, 'required_string', 'Observation id must be a non-empty string.');
      } else if (observationMap.has(obs.id)) {
        pushError(`${base}.id`, 'duplicate_id', `Duplicate Observation id "${obs.id}".`);
      } else {
        observationMap.set(obs.id, obs);
      }

      if (!isNonEmptyString(obs.sourceId) || !sourceIds.has(obs.sourceId)) {
        pushError(
          `${base}.sourceId`,
          'orphan_reference',
          `Observation references unknown source ${JSON.stringify(obs.sourceId)}.`
        );
      }

      const crossingEntry = isNonEmptyString(obs.crossingId)
        ? crossingMap.get(obs.crossingId)
        : undefined;
      if (!isNonEmptyString(obs.crossingId) || !crossingEntry) {
        pushError(
          `${base}.crossingId`,
          'orphan_reference',
          `Observation references unknown crossing ${JSON.stringify(obs.crossingId)}.`
        );
      } else if (isNonEmptyString(obs.id) && !crossingEntry.evidenceIds.has(obs.id)) {
        pushError(
          `${base}.crossingId`,
          'crossing_evidence_mismatch',
          `Observation "${obs.id}" targets crossing "${obs.crossingId}", which does not list it in evidenceIds.`
        );
      }

      if (!Array.isArray(obs.matchedEdgeIds) || obs.matchedEdgeIds.length === 0) {
        pushError(
          `${base}.matchedEdgeIds`,
          'required_array',
          'Observation matchedEdgeIds must be a non-empty array.'
        );
      } else {
        obs.matchedEdgeIds.forEach((edgeId, j) => {
          if (!isNonEmptyString(edgeId) || !edgeMap.has(edgeId)) {
            pushError(
              `${base}.matchedEdgeIds[${j}]`,
              'orphan_reference',
              `Observation references unknown edge ${JSON.stringify(edgeId)}.`
            );
          } else if (crossingEntry && !crossingEntry.edgeIds.has(edgeId)) {
            pushError(
              `${base}.matchedEdgeIds[${j}]`,
              'edge_crossing_mismatch',
              `Matched edge "${edgeId}" does not belong to crossing "${obs.crossingId}".`
            );
          }
        });
      }

      if (typeof obs.type !== 'string' || !validObsTypes.has(obs.type)) {
        pushError(`${base}.type`, 'invalid_enum', 'Observation type is invalid.');
      }
      if (typeof obs.assertion !== 'string' || !validAssertions.has(obs.assertion)) {
        pushError(`${base}.assertion`, 'invalid_enum', 'Observation assertion is invalid.');
      }
      if (typeof obs.reviewState !== 'string' || !validReviewStates.has(obs.reviewState)) {
        pushError(`${base}.reviewState`, 'invalid_enum', 'Observation reviewState is invalid.');
      }
      if (!isNonEmptyString(obs.summary)) {
        pushError(`${base}.summary`, 'required_string', 'Observation summary must be a non-empty string.');
      }

      if (obs.observedAt !== null) {
        if (!isNonEmptyString(obs.observedAt) || parseZonedIsoToUtcMs(obs.observedAt) === null) {
          pushError(
            `${base}.observedAt`,
            'invalid_timestamp',
            'Observation observedAt must be null or a zoned ISO-8601 timestamp.'
          );
        }
      }

      if (!isNonEmptyString(obs.availableFrom) || parseZonedIsoToUtcMs(obs.availableFrom) === null) {
        pushError(
          `${base}.availableFrom`,
          'invalid_timestamp',
          'Observation availableFrom must be a zoned ISO-8601 timestamp.'
        );
      }

      const validFromMs =
        obs.validFrom !== undefined
          ? isNonEmptyString(obs.validFrom)
            ? parseZonedIsoToUtcMs(obs.validFrom)
            : null
          : undefined;
      if (obs.validFrom !== undefined && validFromMs === null) {
        pushError(
          `${base}.validFrom`,
          'invalid_timestamp',
          'Observation validFrom must be a zoned ISO-8601 timestamp when provided.'
        );
      }

      const validUntilMs =
        obs.validUntil !== undefined
          ? isNonEmptyString(obs.validUntil)
            ? parseZonedIsoToUtcMs(obs.validUntil)
            : null
          : undefined;
      if (obs.validUntil !== undefined && validUntilMs === null) {
        pushError(
          `${base}.validUntil`,
          'invalid_timestamp',
          'Observation validUntil must be a zoned ISO-8601 timestamp when provided.'
        );
      }

      if (
        typeof validFromMs === 'number' &&
        typeof validUntilMs === 'number' &&
        validFromMs > validUntilMs
      ) {
        pushError(
          `${base}.validUntil`,
          'invalid_interval',
          'Observation validUntil must be at or after validFrom.'
        );
      }
    });
  }

  // Verify every crossing.evidenceIds entry resolves to an existing observation
  if (Array.isArray(input.crossings)) {
    input.crossings.forEach((crossing, i) => {
      if (isRecord(crossing) && Array.isArray(crossing.evidenceIds)) {
        crossing.evidenceIds.forEach((obsId, j) => {
          if (isNonEmptyString(obsId) && !observationMap.has(obsId)) {
            pushError(
              `crossings[${i}].evidenceIds[${j}]`,
              'orphan_reference',
              `Crossing "${String(crossing.id)}" references unknown observation "${obsId}".`
            );
          }
        });
      }
    });
  }

  // Labs
  const labHoursMap = new Map<string, { opensAtMs: number; closesAtMs: number }>();
  const labIds = new Set<string>();
  if (!Array.isArray(input.labs) || input.labs.length === 0) {
    pushError('labs', 'required_array', 'Field "labs" must be a non-empty array.');
  } else {
    input.labs.forEach((lab, i) => {
      const base = `labs[${i}]`;
      if (!isRecord(lab)) {
        pushError(base, 'invalid_object', 'Lab must be an object.');
        return;
      }
      if (!isNonEmptyString(lab.id)) {
        pushError(`${base}.id`, 'required_string', 'Lab id must be a non-empty string.');
      } else if (labIds.has(lab.id)) {
        pushError(`${base}.id`, 'duplicate_id', `Duplicate Lab id "${lab.id}".`);
      } else {
        labIds.add(lab.id);
      }
      if (!isNonEmptyString(lab.label)) {
        pushError(`${base}.label`, 'required_string', 'Lab label must be a non-empty string.');
      }
      if (!isNonEmptyString(lab.nodeId) || !nodeIds.has(lab.nodeId)) {
        pushError(
          `${base}.nodeId`,
          'orphan_reference',
          `Lab references unknown graph node ${JSON.stringify(lab.nodeId)}.`
        );
      }
      if (
        typeof lab.intakeBufferSeconds !== 'number' ||
        !Number.isFinite(lab.intakeBufferSeconds) ||
        lab.intakeBufferSeconds < 0
      ) {
        pushError(
          `${base}.intakeBufferSeconds`,
          'invalid_non_negative_number',
          'Lab intakeBufferSeconds must be a non-negative finite number.'
        );
      }
      if (!isRecord(lab.hours)) {
        pushError(`${base}.hours`, 'required_object', 'Lab hours must be an object.');
      } else {
        const opensAtMs = isNonEmptyString(lab.hours.opensAt)
          ? parseZonedIsoToUtcMs(lab.hours.opensAt)
          : null;
        const closesAtMs = isNonEmptyString(lab.hours.closesAt)
          ? parseZonedIsoToUtcMs(lab.hours.closesAt)
          : null;
        if (opensAtMs === null) {
          pushError(
            `${base}.hours.opensAt`,
            'invalid_timestamp',
            'Lab hours.opensAt must be a zoned ISO-8601 timestamp.'
          );
        }
        if (closesAtMs === null) {
          pushError(
            `${base}.hours.closesAt`,
            'invalid_timestamp',
            'Lab hours.closesAt must be a zoned ISO-8601 timestamp.'
          );
        }
        if (opensAtMs !== null && closesAtMs !== null) {
          if (opensAtMs >= closesAtMs) {
            pushError(
              `${base}.hours.closesAt`,
              'invalid_interval',
              'Lab hours.closesAt must be strictly after hours.opensAt.'
            );
          } else if (isNonEmptyString(lab.id)) {
            labHoursMap.set(lab.id, { opensAtMs, closesAtMs });
          }
        }
      }
    });
  }

  // Slots
  const slotIds = new Set<string>();
  if (!Array.isArray(input.slots)) {
    pushError('slots', 'required_array', 'Field "slots" must be an array.');
  } else {
    input.slots.forEach((slot, i) => {
      const base = `slots[${i}]`;
      if (!isRecord(slot)) {
        pushError(base, 'invalid_object', 'LabSlot must be an object.');
        return;
      }
      if (!isNonEmptyString(slot.id)) {
        pushError(`${base}.id`, 'required_string', 'LabSlot id must be a non-empty string.');
      } else if (slotIds.has(slot.id)) {
        pushError(`${base}.id`, 'duplicate_id', `Duplicate LabSlot id "${slot.id}".`);
      } else {
        slotIds.add(slot.id);
      }

      if (!isNonEmptyString(slot.labId) || !labIds.has(slot.labId)) {
        pushError(
          `${base}.labId`,
          'orphan_reference',
          `LabSlot references unknown lab ${JSON.stringify(slot.labId)}.`
        );
      }

      const startMs = isNonEmptyString(slot.testStartAt)
        ? parseUtcZIsoToUtcMs(slot.testStartAt)
        : null;
      if (startMs === null) {
        pushError(
          `${base}.testStartAt`,
          'invalid_utc_timestamp',
          'LabSlot testStartAt must be a UTC ISO-8601 timestamp ending in "Z".'
        );
      } else if (isNonEmptyString(slot.labId) && labHoursMap.has(slot.labId)) {
        const hours = labHoursMap.get(slot.labId)!;
        if (startMs < hours.opensAtMs || startMs > hours.closesAtMs) {
          pushError(
            `${base}.testStartAt`,
            'slot_outside_lab_hours',
            `LabSlot "${String(slot.id)}" testStartAt (${String(slot.testStartAt)}) falls outside lab "${slot.labId}" configured hours.`
          );
        }
      }

      if (
        typeof slot.capacity !== 'number' ||
        !Number.isInteger(slot.capacity) ||
        slot.capacity < 1
      ) {
        pushError(
          `${base}.capacity`,
          'invalid_positive_integer',
          'LabSlot capacity must be a positive integer.'
        );
      }
    });
  }

  // Batches
  const batchIds = new Set<string>();
  if (!Array.isArray(input.batches)) {
    pushError('batches', 'required_array', 'Field "batches" must be an array.');
  } else {
    input.batches.forEach((batch, i) => {
      const base = `batches[${i}]`;
      if (!isRecord(batch)) {
        pushError(base, 'invalid_object', 'Batch must be an object.');
        return;
      }
      if (!isNonEmptyString(batch.id)) {
        pushError(`${base}.id`, 'required_string', 'Batch id must be a non-empty string.');
      } else if (batchIds.has(batch.id)) {
        pushError(`${base}.id`, 'duplicate_id', `Duplicate Batch id "${batch.id}".`);
      } else {
        batchIds.add(batch.id);
      }

      if (!isNonEmptyString(batch.label)) {
        pushError(`${base}.label`, 'required_string', 'Batch label must be a non-empty string.');
      }

      if (!isNonEmptyString(batch.pickupNodeId) || !nodeIds.has(batch.pickupNodeId)) {
        pushError(
          `${base}.pickupNodeId`,
          'orphan_reference',
          `Batch references unknown pickupNodeId ${JSON.stringify(batch.pickupNodeId)}.`
        );
      }

      const collectedMs = isNonEmptyString(batch.collectedAt)
        ? parseZonedIsoToUtcMs(batch.collectedAt)
        : null;
      const readyMs = isNonEmptyString(batch.readyAt)
        ? parseZonedIsoToUtcMs(batch.readyAt)
        : null;

      if (collectedMs === null) {
        pushError(
          `${base}.collectedAt`,
          'invalid_timestamp',
          'Batch collectedAt must be a zoned ISO-8601 timestamp.'
        );
      }
      if (readyMs === null) {
        pushError(
          `${base}.readyAt`,
          'invalid_timestamp',
          'Batch readyAt must be a zoned ISO-8601 timestamp.'
        );
      }
      if (collectedMs !== null && readyMs !== null && readyMs < collectedMs) {
        pushError(
          `${base}.readyAt`,
          'ready_before_collection',
          'Batch readyAt must be at or after collectedAt.'
        );
      }

      if (batch.capacityUnits !== 1) {
        pushError(
          `${base}.capacityUnits`,
          'invalid_capacity_units',
          'MVP Batch capacityUnits must equal 1.'
        );
      }

      if (!Array.isArray(batch.allowedLabIds)) {
        pushError(
          `${base}.allowedLabIds`,
          'required_array',
          'Batch allowedLabIds must be an array of lab IDs.'
        );
      } else {
        const seenAllowed = new Set<string>();
        batch.allowedLabIds.forEach((labId, j) => {
          if (!isNonEmptyString(labId) || !labIds.has(labId)) {
            pushError(
              `${base}.allowedLabIds[${j}]`,
              'orphan_reference',
              `Batch references unknown allowedLabId ${JSON.stringify(labId)}.`
            );
          } else if (seenAllowed.has(labId)) {
            pushError(
              `${base}.allowedLabIds[${j}]`,
              'duplicate_reference',
              `Batch lists duplicate allowedLabId "${labId}".`
            );
          } else {
            seenAllowed.add(labId);
          }
        });
      }
    });
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    packet: input as unknown as ScenarioPacketV1,
    errors: [],
  };
}
