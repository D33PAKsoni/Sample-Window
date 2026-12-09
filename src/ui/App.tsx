import React from 'react';
import { getReferenceScenarioPacket } from '../../fixtures';
import {
  BatchEvaluationOutcome,
  compareCrossing,
  CrossingComparison,
  Observation,
  rankCrossings,
  Source,
} from '../domain';
import {
  buildReplayDayIso,
  formatCrossingStateBadge,
  formatEvidenceReasonLabel,
  formatMinutes,
  formatTimeInZone,
  formatUnassignedReasonLabel,
} from './formatters';
import { SchematicMap } from './SchematicMap';

const CLOCK_PRESETS: Array<{ label: string; minutes: number; note: string }> = [
  { label: '09:45', minutes: 9 * 60 + 45, note: 'Early dispatch' },
  { label: '10:00 (Default)', minutes: 10 * 60, note: '+4 / 0 reference check' },
  { label: '10:05', minutes: 10 * 60 + 5, note: 'B3/B4 miss L1 10:40' },
  { label: '10:10', minutes: 10 * 60 + 10, note: 'Tightening window' },
  { label: '10:20 (Late)', minutes: 10 * 60 + 20, note: '0 / 0 cutoff passed' },
];

export const App: React.FC = () => {
  const packet = React.useMemo(() => getReferenceScenarioPacket(), []);

  // Default 10:00 EDT = 600 minutes from midnight on 2024-10-18
  const [clockMinutes, setClockMinutes] = React.useState<number>(10 * 60);
  const [selectedCrossingId, setSelectedCrossingId] =
    React.useState<string>('crossing-A');
  const [copiedRef, setCopiedRef] = React.useState<boolean>(false);

  const replayAt = React.useMemo(
    () => buildReplayDayIso(clockMinutes),
    [clockMinutes]
  );

  const ranking = React.useMemo(
    () => rankCrossings(packet, replayAt),
    [packet, replayAt]
  );

  // Ensure selectedCrossingId remains valid; default to top-ranked uncertain crossing
  const activeCrossingId = React.useMemo(() => {
    if (packet.crossings.some((c) => c.id === selectedCrossingId)) {
      return selectedCrossingId;
    }
    return ranking.rankedCrossings[0]?.crossingId ?? packet.crossings[0]?.id ?? '';
  }, [packet.crossings, ranking.rankedCrossings, selectedCrossingId]);

  const activeComparison: CrossingComparison | null = React.useMemo(() => {
    if (!activeCrossingId) return null;
    const fromRanked = ranking.rankedCrossings.find(
      (r) => r.crossingId === activeCrossingId
    );
    if (fromRanked) return fromRanked;
    return compareCrossing(packet, replayAt, activeCrossingId);
  }, [activeCrossingId, packet, ranking.rankedCrossings, replayAt]);

  const sourceMap = React.useMemo(
    () => new Map<string, Source>(packet.sources.map((s) => [s.id, s])),
    [packet.sources]
  );

  const batchMap = React.useMemo(
    () => new Map(packet.batches.map((b) => [b.id, b])),
    [packet.batches]
  );

  const runReference = React.useMemo(
    () =>
      `sample-window://${packet.scenarioId}@${packet.revision}?clock=${encodeURIComponent(
        replayAt
      )}&crossing=${encodeURIComponent(activeCrossingId)}&engine=${encodeURIComponent(
        ranking.engineVersion
      )}`,
    [activeCrossingId, packet.revision, packet.scenarioId, ranking.engineVersion, replayAt]
  );

  const handleCopyRunRef = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(runReference).then(
        () => {
          setCopiedRef(true);
          window.setTimeout(() => setCopiedRef(false), 2000);
        },
        () => {
          setCopiedRef(false);
        }
      );
    }
  };

  const selectedCrossingObj = packet.crossings.find(
    (c) => c.id === activeCrossingId
  );

  const selectedObservations: Observation[] = React.useMemo(
    () => packet.observations.filter((o) => o.crossingId === activeCrossingId),
    [activeCrossingId, packet.observations]
  );

  const topRecommendation = ranking.rankedCrossings[0];

  const renderOutcomeSummaryCell = (outcome: BatchEvaluationOutcome) => {
    if (outcome.status === 'assigned') {
      return (
        <div className="outcome-cell assigned">
          <div className="outcome-primary">
            <span className="status-pill pill-assigned">✓ Assigned</span>{' '}
            <strong>{outcome.assignedLabId}</strong> @{' '}
            <strong>{formatTimeInZone(outcome.slotStartAt, packet.timeZone)}</strong>
          </div>
          <div className="outcome-meta">
            Route: <code>{outcome.routeNodeIds.join(' → ')}</code> (
            {formatMinutes(outcome.travelSeconds)}) · Ready{' '}
            {formatTimeInZone(outcome.earliestTestStartAt, packet.timeZone)} ·
            Deadline slack: <strong>{formatMinutes(outcome.deadlineSlackSeconds)}</strong>
          </div>
        </div>
      );
    }

    return (
      <div className="outcome-cell unassigned">
        <div className="outcome-primary">
          <span className="status-pill pill-unassigned">✕ Unassigned</span>{' '}
          <span>{formatUnassignedReasonLabel(outcome.reason)}</span>{' '}
          <code className="reason-code">{outcome.reason}</code>
        </div>
        {outcome.bestReachableLab ? (
          <div className="outcome-meta">
            Fastest road path reaches <strong>{outcome.bestReachableLab.labId}</strong>{' '}
            via <code>{outcome.bestReachableLab.routeNodeIds.join(' → ')}</code> (
            {formatMinutes(outcome.bestReachableLab.travelSeconds)}), test-ready at{' '}
            <strong>
              {formatTimeInZone(
                outcome.bestReachableLab.earliestTestStartAt,
                packet.timeZone
              )}
            </strong>
          </div>
        ) : (
          <div className="outcome-meta">No traversable path to any allowed lab.</div>
        )}
      </div>
    );
  };

  return (
    <div className="app-shell">
      {/* Exercise safety boundary banner */}
      <div className="exercise-banner" role="note">
        <strong>EXERCISE MODE · LOCAL BUNDLED REPLAY</strong> — Synthetic sample
        batches, lab schedules, and road what-if branches for tabletop coordination
        only. Runs 100% offline with zero AWS or live-feed calls. Not for real road
        safety or drinking-water advice.
      </div>

      {/* Header (F1 & F7) */}
      <header className="app-header">
        <div>
          <div className="eyebrow">
            Scenario <code>{packet.scenarioId}</code> · Revision{' '}
            <code>{packet.revision}</code> · Engine{' '}
            <code>{ranking.engineVersion}</code>
          </div>
          <h1>Sample Window — Crossing Verification Priority</h1>
          <p className="subtitle">{packet.name}</p>
        </div>
        <div className="header-meta-card">
          <div className="meta-row">
            <span className="meta-label">Packet data timestamp:</span>
            <span>{formatTimeInZone(packet.dataTimestamp, packet.timeZone, true)}</span>
          </div>
          <div className="meta-row">
            <span className="meta-label">Holding window rule:</span>
            <span>
              {Math.round(packet.rules.maxHoldingSeconds / 3600)}h test-start limit
            </span>
          </div>
          <div className="meta-row">
            <span className="meta-label">Conservative baseline:</span>
            <span>
              <strong>{ranking.baselineResult.counts.assignedBatches}</strong> of{' '}
              <strong>{ranking.baselineResult.counts.totalBatches}</strong> batches
              on time
            </span>
          </div>
        </div>
      </header>

      {/* Exercise Clock Bar (F5) */}
      <section className="panel clock-panel" aria-labelledby="clock-heading">
        <div className="clock-top-row">
          <div>
            <h2 id="clock-heading">Exercise Clock</h2>
            <p className="muted-sm">
              Advance the replay time to test how dispatch delay interacts with road
              detours, lab intake buffers (5 min), and fixed slot times.
            </p>
          </div>
          <div className="clock-readout" aria-live="polite">
            <span className="clock-readout-label">Current Replay Time</span>
            <span className="clock-readout-value">
              {formatTimeInZone(replayAt, packet.timeZone, true)}
            </span>
          </div>
        </div>

        <div className="clock-controls">
          <label htmlFor="clock-slider" className="sr-only">
            Exercise clock time slider (minutes from midnight EDT)
          </label>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setClockMinutes((m) => Math.max(9 * 60 + 30, m - 5))}
          >
            −5 min
          </button>
          <input
            id="clock-slider"
            type="range"
            min={9 * 60 + 30}
            max={10 * 60 + 45}
            step={1}
            value={clockMinutes}
            onChange={(e) => setClockMinutes(Number(e.target.value))}
            className="clock-slider"
          />
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setClockMinutes((m) => Math.min(10 * 60 + 45, m + 5))}
          >
            +5 min
          </button>
        </div>

        <div className="clock-presets" role="group" aria-label="Preset exercise times">
          {CLOCK_PRESETS.map((preset) => (
            <button
              key={preset.minutes}
              type="button"
              className={`preset-btn ${clockMinutes === preset.minutes ? 'active' : ''}`}
              aria-pressed={clockMinutes === preset.minutes}
              onClick={() => setClockMinutes(preset.minutes)}
            >
              <strong>{preset.label}</strong>
              <span>{preset.note}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Main Two-Column Decision Workspace: Ranked Crossings + Schematic Map */}
      <main className="workspace-grid">
        {/* Ranked Calls (F2) */}
        <section className="panel ranking-panel" aria-labelledby="ranking-heading">
          <div className="section-header">
            <h2 id="ranking-heading">1. Ranked Verification Calls</h2>
            <span className="badge-neutral">
              {ranking.rankedCrossings.length} uncertain crossings
            </span>
          </div>
          <p className="muted-sm">
            Sorted by <code>assignedWhenAvailable − assignedWhenUnavailable</code>.
            All other uncertain crossings are held unavailable in both branches.
          </p>

          {ranking.allZeroImpact ? (
            <div className="alert-box alert-zero" role="status">
              <strong>Zero single-crossing impact at this clock (0 batch delta).</strong>{' '}
              Confirming any single uncertain crossing alone cannot change on-time
              batch assignments at{' '}
              {formatTimeInZone(replayAt, packet.timeZone)}. Note: the MVP holds all
              other uncertain crossings unavailable during single-crossing evaluation.
            </div>
          ) : (
            topRecommendation && (
              <div className="alert-box alert-priority" role="status">
                <strong>Recommended first call:</strong>{' '}
                {topRecommendation.crossingLabel} (up to{' '}
                <strong>+{topRecommendation.delta}</strong> additional on-time
                batches: {topRecommendation.assignedWhenAvailable} if open vs.{' '}
                {topRecommendation.assignedWhenUnavailable} if closed).
              </div>
            )
          )}

          <div className="crossing-list" role="list">
            {ranking.rankedCrossings.map((item) => {
              const isSelected = item.crossingId === activeCrossingId;
              const stateBadge = formatCrossingStateBadge(
                item.evidenceResolution.resolvedState
              );
              const deltaLabel =
                item.delta > 0 ? `+${item.delta}` : `${item.delta}`;

              return (
                <button
                  key={item.crossingId}
                  type="button"
                  role="listitem"
                  className={`crossing-card ${isSelected ? 'selected' : ''}`}
                  aria-pressed={isSelected}
                  onClick={() => setSelectedCrossingId(item.crossingId)}
                >
                  <div className="crossing-card-top">
                    <span className="rank-badge">Priority #{item.rank}</span>
                    <span
                      className={`delta-badge ${
                        item.delta > 0 ? 'delta-positive' : 'delta-zero'
                      }`}
                    >
                      {deltaLabel} batches
                    </span>
                  </div>
                  <div className="crossing-card-title">{item.crossingLabel}</div>
                  <div className="crossing-card-counts">
                    <span>
                      If Open: <strong>{item.assignedWhenAvailable}/5</strong> on time
                    </span>
                    <span className="sep">vs.</span>
                    <span>
                      If Closed: <strong>{item.assignedWhenUnavailable}/5</strong> on
                      time
                    </span>
                  </div>
                  <div className="crossing-card-status">
                    <span className="uncertainty-tag">
                      [{stateBadge.icon}] { formatEvidenceReasonLabel(item.evidenceResolution.reason) }
                    </span>
                  </div>
                  <div className="crossing-card-diff">
                    {item.batchDiff.gainedBatchIds.length > 0 ? (
                      <span>
                        Gained if open:{' '}
                        <strong>{item.batchDiff.gainedBatchIds.join(', ')}</strong>
                      </span>
                    ) : (
                      <span className="muted-sm">No batch outcomes change</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Schematic Corridor Map */}
        <section className="panel map-panel" aria-label="Corridor schematic">
          <SchematicMap
            packet={packet}
            rankedCrossings={ranking.rankedCrossings}
            selectedCrossingId={activeCrossingId}
            onSelectCrossing={setSelectedCrossingId}
          />
        </section>
      </main>

      {/* Side-by-side Open vs Closed Comparison & Dated Evidence (F3 & F4) */}
      {activeComparison && selectedCrossingObj && (
        <section
          className="panel comparison-panel"
          aria-labelledby="comparison-heading"
        >
          <div className="section-header">
            <div>
              <h2 id="comparison-heading">
                2. Side-by-Side Comparison — {activeComparison.crossingLabel}
              </h2>
              <p className="muted-sm">
                Linked directed arcs:{' '}
                {selectedCrossingObj.edgeIds.map((eid) => (
                  <code key={eid} className="inline-chip">
                    {eid}
                  </code>
                ))}{' '}
                {selectedCrossingObj.corridor
                  ? `· ${selectedCrossingObj.corridor}`
                  : ''}
              </p>
            </div>
            <div className="delta-callout">
              Impact Score:{' '}
              <strong>
                {activeComparison.delta > 0
                  ? `+${activeComparison.delta}`
                  : activeComparison.delta}
              </strong>{' '}
              ({activeComparison.assignedWhenAvailable} vs.{' '}
              {activeComparison.assignedWhenUnavailable})
            </div>
          </div>

          {/* Gained / Lost / Unchanged summary strip */}
          <div className="diff-summary-grid">
            <div className="diff-box diff-gained">
              <span className="diff-label">Gained when Available</span>
              <strong className="diff-value">
                {activeComparison.batchDiff.gainedBatchIds.length > 0
                  ? activeComparison.batchDiff.gainedBatchIds.join(', ')
                  : 'None'}
              </strong>
            </div>
            <div className="diff-box diff-lost">
              <span className="diff-label">Lost when Available</span>
              <strong className="diff-value">
                {activeComparison.batchDiff.lostBatchIds.length > 0
                  ? activeComparison.batchDiff.lostBatchIds.join(', ')
                  : 'None'}
              </strong>
            </div>
            <div className="diff-box diff-unchanged">
              <span className="diff-label">Unchanged Assigned</span>
              <strong className="diff-value">
                {activeComparison.batchDiff.unchangedAssignedBatchIds.length > 0
                  ? activeComparison.batchDiff.unchangedAssignedBatchIds.join(', ')
                  : 'None'}
              </strong>
            </div>
            <div className="diff-box diff-unchanged">
              <span className="diff-label">Unchanged Unassigned</span>
              <strong className="diff-value">
                {activeComparison.batchDiff.unchangedUnassignedBatchIds.length > 0
                  ? activeComparison.batchDiff.unchangedUnassignedBatchIds.join(', ')
                  : 'None'}
              </strong>
            </div>
          </div>

          {/* Two-world summary cards */}
          <div className="worlds-grid">
            <div className="world-card world-open">
              <div className="world-header">
                <h3>World A · If {selectedCrossingObj.id} is AVAILABLE (Open)</h3>
                <span className="world-count">
                  {activeComparison.assignedWhenAvailable} /{' '}
                  {activeComparison.availableResult.counts.totalBatches} assigned
                </span>
              </div>
              <ul className="world-list">
                {activeComparison.availableResult.batchOutcomes.map((b) => (
                  <li key={b.batchId}>
                    <strong>{b.batchId}</strong> ({b.pickupNodeId}):{' '}
                    {b.status === 'assigned' ? (
                      <span>
                        ✓ <strong>{b.assignedLabId}</strong> slot{' '}
                        <strong>
                          {formatTimeInZone(b.slotStartAt, packet.timeZone)}
                        </strong>{' '}
                        via <code>{b.routeNodeIds.join('→')}</code> (
                        {formatMinutes(b.travelSeconds)})
                      </span>
                    ) : (
                      <span>
                        ✕ {formatUnassignedReasonLabel(b.reason)} (
                        <code>{b.reason}</code>)
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            <div className="world-card world-closed">
              <div className="world-header">
                <h3>
                  World B · If {selectedCrossingObj.id} is UNAVAILABLE (Closed /
                  Baseline)
                </h3>
                <span className="world-count">
                  {activeComparison.assignedWhenUnavailable} /{' '}
                  {activeComparison.unavailableResult.counts.totalBatches} assigned
                </span>
              </div>
              <ul className="world-list">
                {activeComparison.unavailableResult.batchOutcomes.map((b) => (
                  <li key={b.batchId}>
                    <strong>{b.batchId}</strong> ({b.pickupNodeId}):{' '}
                    {b.status === 'assigned' ? (
                      <span>
                        ✓ <strong>{b.assignedLabId}</strong> slot{' '}
                        <strong>
                          {formatTimeInZone(b.slotStartAt, packet.timeZone)}
                        </strong>{' '}
                        via <code>{b.routeNodeIds.join('→')}</code> (
                        {formatMinutes(b.travelSeconds)})
                      </span>
                    ) : (
                      <span>
                        ✕ {formatUnassignedReasonLabel(b.reason)} (
                        <code>{b.reason}</code>)
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Evidence inspection cards (F4) */}
          <div className="evidence-section">
            <div className="evidence-header">
              <h3>
                3. Dated Evidence for {selectedCrossingObj.label} — Resolved State:{' '}
                <span className="state-inline-tag">
                  [
                  {
                    formatCrossingStateBadge(
                      activeComparison.evidenceResolution.resolvedState
                    ).icon
                  }
                  ]{' '}
                  {activeComparison.evidenceResolution.resolvedState.toUpperCase()}
                </span>
              </h3>
              <p className="muted-sm">
                {activeComparison.evidenceResolution.explanation}
              </p>
            </div>

            <div className="evidence-cards-grid">
              {selectedObservations.map((obs) => {
                const src = sourceMap.get(obs.sourceId);
                const evalStatus =
                  activeComparison.evidenceResolution.observationStatuses.find(
                    (s) => s.observationId === obs.id
                  );

                return (
                  <article key={obs.id} className="source-card">
                    <div className="source-card-top">
                      <span className="obs-type-chip">{obs.type}</span>
                      <span className="obs-assertion-chip">
                        asserts: <strong>{obs.assertion}</strong>
                      </span>
                      <span className="obs-review-chip">{obs.reviewState}</span>
                    </div>
                    <h4>{src ? src.title : obs.sourceId}</h4>
                    <p className="obs-summary">{obs.summary}</p>
                    <dl className="obs-meta-grid">
                      <div>
                        <dt>Organization</dt>
                        <dd>{src?.organization ?? 'Unknown'}</dd>
                      </div>
                      <div>
                        <dt>Matched Road Edges</dt>
                        <dd>
                          {obs.matchedEdgeIds.map((id) => (
                            <code key={id} className="inline-chip">
                              {id}
                            </code>
                          ))}
                        </dd>
                      </div>
                      <div>
                        <dt>Observed At</dt>
                        <dd>
                          {obs.observedAt
                            ? formatTimeInZone(obs.observedAt, packet.timeZone, true)
                            : 'Missing capture time (incomplete)'}
                        </dd>
                      </div>
                      <div>
                        <dt>Available / Published</dt>
                        <dd>
                          {formatTimeInZone(obs.availableFrom, packet.timeZone, true)}
                        </dd>
                      </div>
                      <div>
                        <dt>Validity Window</dt>
                        <dd>
                          {obs.validFrom || obs.validUntil
                            ? `${
                                obs.validFrom
                                  ? formatTimeInZone(
                                      obs.validFrom,
                                      packet.timeZone,
                                      true
                                    )
                                  : '…'
                              } → ${
                                obs.validUntil
                                  ? formatTimeInZone(
                                      obs.validUntil,
                                      packet.timeZone,
                                      true
                                    )
                                  : 'open-ended'
                              }`
                            : 'No explicit expiration'}
                        </dd>
                      </div>
                      <div>
                        <dt>Rights &amp; Origin</dt>
                        <dd>
                          {src ? (
                            <>
                              <a
                                href={src.url}
                                target="_blank"
                                rel="noreferrer"
                                className="source-link"
                              >
                                Source reference ↗
                              </a>{' '}
                              <span className="muted-xs">({src.dataRights})</span>
                            </>
                          ) : (
                            'Bundled record'
                          )}
                        </dd>
                      </div>
                    </dl>
                    {evalStatus?.exclusionNote && (
                      <div className="obs-exclusion-note">
                        <strong>Why non-confirming at replay clock:</strong>{' '}
                        {evalStatus.exclusionNote}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Batch Outcome Table (F6) */}
      {activeComparison && (
        <section className="panel table-panel" aria-labelledby="batch-table-heading">
          <div className="section-header">
            <div>
              <h2 id="batch-table-heading">
                4. Batch Outcome Table (Comparing {activeComparison.crossingId} Open
                vs. Closed)
              </h2>
              <p className="muted-sm">
                Deadlines equal collection time + 30 hours. Earliest test start equals
                dispatch (<code>max(clock, readyAt)</code>) + shortest-path travel +
                5-minute lab intake buffer.
              </p>
            </div>
          </div>

          <div className="table-scroll">
            <table className="batch-table">
              <thead>
                <tr>
                  <th scope="col">Batch</th>
                  <th scope="col">Hub</th>
                  <th scope="col">Collected / 30h Deadline</th>
                  <th scope="col">Change</th>
                  <th scope="col">Outcome if {activeComparison.crossingId} Open</th>
                  <th scope="col">
                    Outcome if {activeComparison.crossingId} Closed (Baseline)
                  </th>
                </tr>
              </thead>
              <tbody>
                {activeComparison.batchDiff.perBatchChanges.map((row) => {
                  const batchInfo = batchMap.get(row.batchId);
                  return (
                    <tr key={row.batchId} className={`row-change-${row.change}`}>
                      <td>
                        <strong>{row.batchId}</strong>
                        <div className="muted-xs">{batchInfo?.label}</div>
                      </td>
                      <td>
                        <code>{row.whenAvailable.pickupNodeId}</code>
                      </td>
                      <td>
                        <div>
                          Collected:{' '}
                          {formatTimeInZone(
                            row.whenAvailable.collectedAt,
                            packet.timeZone,
                            true
                          )}
                        </div>
                        <div>
                          <strong>
                            Deadline:{' '}
                            {formatTimeInZone(
                              row.whenAvailable.deadlineAt,
                              packet.timeZone,
                              true
                            )}
                          </strong>
                        </div>
                      </td>
                      <td>
                        <span className={`change-badge change-${row.change}`}>
                          {row.change === 'gained'
                            ? '+ Gained'
                            : row.change === 'lost'
                              ? '− Lost'
                              : row.change === 'reassigned'
                                ? '⇄ Slot swapped'
                                : row.change === 'unchanged_assigned'
                                  ? '= Assigned in both'
                                  : '= Unassigned in both'}
                        </span>
                      </td>
                      <td>{renderOutcomeSummaryCell(row.whenAvailable)}</td>
                      <td>{renderOutcomeSummaryCell(row.whenUnavailable)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Reproducible Run Reference Footer (F7) */}
      <footer className="panel footer-panel">
        <div className="repro-bar">
          <div>
            <strong>Reproducible Run Reference:</strong>{' '}
            <code className="repro-code">{runReference}</code>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={handleCopyRunRef}
          >
            {copiedRef ? '✓ Copied' : 'Copy run reference'}
          </button>
        </div>
      </footer>
    </div>
  );
};
