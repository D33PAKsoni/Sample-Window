import {
  Crossing,
  CrossingEvidenceResolution,
  EvaluatedObservationStatus,
  Observation,
  parseZonedIsoToUtcMs,
  ScenarioPacketV1,
} from './contracts';

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function resolveCrossingEvidence(
  packet: ScenarioPacketV1,
  crossing: Crossing,
  replayAtUtcMs: number
): CrossingEvidenceResolution {
  const linkedObservations: Observation[] = packet.observations
    .filter((obs) => obs.crossingId === crossing.id)
    .slice()
    .sort((a, b) => compareStrings(a.id, b.id));

  if (linkedObservations.length === 0) {
    return {
      crossingId: crossing.id,
      resolvedState: 'unknown',
      reason: 'missing_evidence',
      explanation: 'No observations are recorded for this crossing; status stays unknown.',
      activeAuthoritativeObservationIds: [],
      visibleObservationIds: [],
      observationStatuses: [],
    };
  }

  const observationStatuses: EvaluatedObservationStatus[] = [];
  const activeAuthoritative: Observation[] = [];
  const visibleReviewed: Observation[] = [];
  const expiredReviewedOfficial: Observation[] = [];
  const notYetValidReviewedOfficial: Observation[] = [];

  for (const obs of linkedObservations) {
    const availableFromMs = parseZonedIsoToUtcMs(obs.availableFrom);
    const availableAtReplay = availableFromMs !== null && availableFromMs <= replayAtUtcMs;

    const validFromMs =
      obs.validFrom !== undefined ? parseZonedIsoToUtcMs(obs.validFrom) : null;
    const validUntilMs =
      obs.validUntil !== undefined ? parseZonedIsoToUtcMs(obs.validUntil) : null;

    const beforeValidFrom = validFromMs !== null && replayAtUtcMs < validFromMs;
    const afterValidUntil = validUntilMs !== null && replayAtUtcMs > validUntilMs;
    const withinValidityWindow = !beforeValidFrom && !afterValidUntil;

    const isIncompleteImagery = obs.type === 'aerial_imagery' && obs.observedAt === null;

    let exclusionNote: string | null = null;
    if (!availableAtReplay) {
      exclusionNote = 'Unavailable at replay time (published later).';
    } else if (obs.reviewState !== 'reviewed') {
      exclusionNote = `Excluded from public confirmation (reviewState="${obs.reviewState}").`;
    } else if (afterValidUntil) {
      exclusionNote = 'Validity interval expired before replay time.';
    } else if (beforeValidFrom) {
      exclusionNote = 'Validity interval has not started at replay time.';
    } else if (isIncompleteImagery) {
      exclusionNote = 'Aerial imagery crop is missing capture time (incomplete evidence).';
    } else if (obs.type === 'aerial_imagery') {
      exclusionNote = 'Aerial imagery alone cannot confirm passability.';
    } else if (obs.type === 'scheduled_notice' || obs.assertion === 'scheduled_open') {
      exclusionNote = 'Scheduled reopening remains unconfirmed until an official status declaration.';
    } else if (obs.type !== 'official_status') {
      exclusionNote = 'Field report is non-authoritative without official status confirmation.';
    } else if (obs.assertion !== 'open' && obs.assertion !== 'closed') {
      exclusionNote = `Official record assertion "${obs.assertion}" does not establish open or closed state.`;
    }

    const isAuthoritativeStatus =
      availableAtReplay &&
      obs.reviewState === 'reviewed' &&
      withinValidityWindow &&
      obs.type === 'official_status' &&
      (obs.assertion === 'open' || obs.assertion === 'closed');

    if (availableAtReplay && obs.reviewState === 'reviewed') {
      visibleReviewed.push(obs);
      if (obs.type === 'official_status') {
        if (afterValidUntil) {
          expiredReviewedOfficial.push(obs);
        } else if (beforeValidFrom) {
          notYetValidReviewedOfficial.push(obs);
        }
      }
    }

    if (isAuthoritativeStatus) {
      activeAuthoritative.push(obs);
    }

    observationStatuses.push({
      observationId: obs.id,
      sourceId: obs.sourceId,
      availableAtReplay,
      withinValidityWindow,
      isIncompleteImagery,
      isAuthoritativeStatus,
      exclusionNote,
    });
  }

  const visibleObservationIds = visibleReviewed.map((o) => o.id);

  if (activeAuthoritative.length > 0) {
    const hasOpen = activeAuthoritative.some((o) => o.assertion === 'open');
    const hasClosed = activeAuthoritative.some((o) => o.assertion === 'closed');

    if (hasOpen && hasClosed) {
      return {
        crossingId: crossing.id,
        resolvedState: 'unknown',
        reason: 'conflicting_evidence',
        explanation:
          'Conflicting active official status records assert both open and closed; treated as unknown.',
        activeAuthoritativeObservationIds: activeAuthoritative.map((o) => o.id),
        visibleObservationIds,
        observationStatuses,
      };
    }

    if (hasOpen) {
      return {
        crossingId: crossing.id,
        resolvedState: 'open',
        reason: 'confirmed_open',
        explanation: 'Confirmed open by current reviewed official status.',
        activeAuthoritativeObservationIds: activeAuthoritative.map((o) => o.id),
        visibleObservationIds,
        observationStatuses,
      };
    }

    return {
      crossingId: crossing.id,
      resolvedState: 'closed',
      reason: 'confirmed_closed',
      explanation: 'Confirmed closed by current reviewed official status.',
      activeAuthoritativeObservationIds: activeAuthoritative.map((o) => o.id),
      visibleObservationIds,
      observationStatuses,
    };
  }

  const anyAvailable = observationStatuses.some((s) => s.availableAtReplay);
  if (!anyAvailable) {
    return {
      crossingId: crossing.id,
      resolvedState: 'unknown',
      reason: 'future_only',
      explanation:
        'All linked observations were published after the current exercise clock and are ignored.',
      activeAuthoritativeObservationIds: [],
      visibleObservationIds,
      observationStatuses,
    };
  }

  if (visibleReviewed.length === 0) {
    return {
      crossingId: crossing.id,
      resolvedState: 'unknown',
      reason: 'unreviewed_only',
      explanation: 'No reviewed public observations are available as of the exercise clock.',
      activeAuthoritativeObservationIds: [],
      visibleObservationIds,
      observationStatuses,
    };
  }

  if (expiredReviewedOfficial.length > 0) {
    return {
      crossingId: crossing.id,
      resolvedState: 'unknown',
      reason: 'expired_evidence',
      explanation:
        'Prior official status expired before the exercise clock with no current confirmation.',
      activeAuthoritativeObservationIds: [],
      visibleObservationIds,
      observationStatuses,
    };
  }

  if (notYetValidReviewedOfficial.length > 0) {
    return {
      crossingId: crossing.id,
      resolvedState: 'unknown',
      reason: 'not_yet_valid',
      explanation: 'Official status validity window has not started at the exercise clock.',
      activeAuthoritativeObservationIds: [],
      visibleObservationIds,
      observationStatuses,
    };
  }

  const hasScheduled = visibleReviewed.some(
    (o) => o.type === 'scheduled_notice' || o.assertion === 'scheduled_open'
  );
  const hasImagery = visibleReviewed.some((o) => o.type === 'aerial_imagery');
  const hasIncompleteImagery = visibleReviewed.some(
    (o) => o.type === 'aerial_imagery' && o.observedAt === null
  );

  if (hasIncompleteImagery && visibleReviewed.every((o) => o.type === 'aerial_imagery')) {
    return {
      crossingId: crossing.id,
      resolvedState: 'unknown',
      reason: 'incomplete_imagery',
      explanation:
        'Aerial imagery is missing capture timestamp (incomplete evidence) and cannot confirm passability.',
      activeAuthoritativeObservationIds: [],
      visibleObservationIds,
      observationStatuses,
    };
  }

  if (hasScheduled) {
    const suffix = hasImagery
      ? ' Aerial imagery is also present, which cannot confirm road passability.'
      : '';
    return {
      crossingId: crossing.id,
      resolvedState: 'unknown',
      reason: 'scheduled_only',
      explanation: `Only a scheduled reopening notice is available without official confirmation.${suffix}`,
      activeAuthoritativeObservationIds: [],
      visibleObservationIds,
      observationStatuses,
    };
  }

  if (visibleReviewed.every((o) => o.type === 'aerial_imagery')) {
    return {
      crossingId: crossing.id,
      resolvedState: 'unknown',
      reason: 'imagery_only',
      explanation:
        'Only aerial imagery is available; visual condition alone cannot confirm an open road.',
      activeAuthoritativeObservationIds: [],
      visibleObservationIds,
      observationStatuses,
    };
  }

  if (hasIncompleteImagery) {
    return {
      crossingId: crossing.id,
      resolvedState: 'unknown',
      reason: 'incomplete_imagery',
      explanation:
        'Available observations include incomplete imagery without an authoritative official status.',
      activeAuthoritativeObservationIds: [],
      visibleObservationIds,
      observationStatuses,
    };
  }

  return {
    crossingId: crossing.id,
    resolvedState: 'unknown',
    reason: 'non_authoritative',
    explanation:
      'Available observations are ambiguous or non-authoritative; status remains unknown.',
    activeAuthoritativeObservationIds: [],
    visibleObservationIds,
    observationStatuses,
  };
}

export function resolveAllCrossings(
  packet: ScenarioPacketV1,
  replayAtUtcMs: number
): Map<string, CrossingEvidenceResolution> {
  const resolutions = new Map<string, CrossingEvidenceResolution>();
  const sortedCrossings = packet.crossings
    .slice()
    .sort((a, b) => compareStrings(a.id, b.id));

  for (const crossing of sortedCrossings) {
    resolutions.set(
      crossing.id,
      resolveCrossingEvidence(packet, crossing, replayAtUtcMs)
    );
  }
  return resolutions;
}
