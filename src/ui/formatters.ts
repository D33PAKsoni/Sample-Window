import {
  EvidenceResolutionReason,
  parseZonedIsoToUtcMs,
  ResolvedCrossingState,
  UnassignedReasonCode,
} from '../domain';

export function formatTimeInZone(
  isoOrUtcMs: string | number,
  timeZone: string,
  withDate = false
): string {
  const ms =
    typeof isoOrUtcMs === 'number'
      ? isoOrUtcMs
      : parseZonedIsoToUtcMs(isoOrUtcMs);
  if (ms === null) {
    return String(isoOrUtcMs);
  }
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    month: withDate ? 'short' : undefined,
    day: withDate ? '2-digit' : undefined,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZoneName: 'short',
  }).formatToParts(new Date(ms));

  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const hhmm = `${get('hour')}:${get('minute')}`;
  const tz = get('timeZoneName');
  if (withDate) {
    return `${get('month')} ${get('day')}, ${hhmm} ${tz}`.trim();
  }
  return `${hhmm} ${tz}`.trim();
}

export function formatMinutes(seconds: number): string {
  const mins = Math.round(seconds / 60);
  if (mins < 60) {
    return `${mins} min`;
  }
  const h = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem === 0 ? `${h}h` : `${h}h ${rem}m`;
}

export function formatUnassignedReasonLabel(code: UnassignedReasonCode): string {
  switch (code) {
    case 'no_route':
      return 'No modeled path';
    case 'missed_deadline':
      return 'Missed test-start deadline';
    case 'no_eligible_slot':
      return 'Reachable in time, no eligible intake slot';
    case 'slot_capacity':
      return 'Eligible intake slots filled (capacity)';
    case 'not_yet_collected':
      return 'Not yet collected at replay clock';
    case 'no_compatible_lab':
      return 'No compatible lab configured';
  }
}

export function formatCrossingStateBadge(state: ResolvedCrossingState): {
  icon: string;
  text: string;
} {
  switch (state) {
    case 'unknown':
      return { icon: '?', text: 'UNKNOWN (Conservative baseline: Closed)' };
    case 'open':
      return { icon: '✓', text: 'CONFIRMED OPEN' };
    case 'closed':
      return { icon: '✕', text: 'CONFIRMED CLOSED' };
  }
}

export function formatEvidenceReasonLabel(reason: EvidenceResolutionReason): string {
  switch (reason) {
    case 'confirmed_open':
      return 'Active official open status';
    case 'confirmed_closed':
      return 'Active official closed status';
    case 'missing_evidence':
      return 'Missing evidence';
    case 'future_only':
      return 'Published after replay clock';
    case 'unreviewed_only':
      return 'Draft/unreviewed records only';
    case 'expired_evidence':
      return 'Stale / expired prior status';
    case 'not_yet_valid':
      return 'Validity window not yet active';
    case 'imagery_only':
      return 'Aerial imagery only (non-authoritative)';
    case 'incomplete_imagery':
      return 'Incomplete imagery (missing capture time)';
    case 'scheduled_only':
      return 'Scheduled reopening only (unconfirmed)';
    case 'non_authoritative':
      return 'Non-authoritative report';
    case 'conflicting_evidence':
      return 'Conflicting official status records';
  }
}

/**
 * Build an ISO-8601 timestamp on replay day 2024-10-18 (-04:00) from minutes since 00:00 EDT.
 */
export function buildReplayDayIso(minutesFromMidnightEdt: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(minutesFromMidnightEdt)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `2024-10-18T${hh}:${mm}:00-04:00`;
}
