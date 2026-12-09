import {
  Bell,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldAlert,
  Sparkles,
  XCircle,
  ArrowRight,
  Activity,
} from 'lucide-react';
import type {
  ActiveUser,
  InAppNotification,
  PublicMatchDTO,
  PublicRecoveryDTO,
  PublicReportDTO,
} from '../types/api';
import { MapPicker } from './MapPicker';

interface MatchesViewProps {
  user: ActiveUser | null;
  matches: PublicMatchDTO[];
  notifications: InAppNotification[];
  recoveries: PublicRecoveryDTO[];
  selectedMatchId: string | null;
  onSelectMatch: (matchId: string) => void;
  onOpenVerification: (match: PublicMatchDTO) => void;
  onMarkNotificationRead: (notificationId: string) => Promise<void>;
}

interface TimelineStep {
  id: string;
  title: string;
  detail: string;
  state: 'done' | 'active' | 'pending' | 'escalated' | 'rejected';
}

function buildAgentTimeline(
  match: PublicMatchDTO,
  recovery: PublicRecoveryDTO | null,
  hasNotification: boolean,
): TimelineStep[] {
  const isTerminal =
    match.status === 'VERIFIED' ||
    match.status === 'REJECTED' ||
    match.status === 'ESCALATE' ||
    match.status === 'NEEDS_MORE_INFO';

  const challengeState: TimelineStep['state'] =
    match.status === 'PENDING'
      ? 'active'
      : match.status === 'CHALLENGE_ISSUED'
        ? 'active'
        : 'done';

  let verdictState: TimelineStep['state'] = 'pending';
  if (match.status === 'VERIFIED') verdictState = 'done';
  else if (match.status === 'ESCALATE' || match.status === 'NEEDS_MORE_INFO')
    verdictState = 'escalated';
  else if (match.status === 'REJECTED') verdictState = 'rejected';
  else if (match.status === 'CHALLENGE_ISSUED') verdictState = 'active';

  const handoverState: TimelineStep['state'] =
    recovery?.status === 'COMPLETED'
      ? 'done'
      : match.status === 'VERIFIED'
        ? 'active'
        : isTerminal
          ? 'rejected'
          : 'pending';

  return [
    {
      id: 'intake',
      title: '1. Gemini Vision & Privacy Redaction',
      detail:
        'Generated public summary & tags; sealed confidential privateTraits and found-item image on server.',
      state: 'done',
    },
    {
      id: 'embedding',
      title: '2. Vector Embedding Computed',
      detail: 'Persisted semantic embedding vector once on report creation.',
      state: 'done',
    },
    {
      id: 'matching',
      title: '3. Scope-Isolated Matching Engine',
      detail: `Matched within ${match.scope} scope (Semantic ${Math.round(match.scoreBreakdown.semantic)}%, Location ${Math.round(match.scoreBreakdown.geo)}%, Time ${Math.round(match.scoreBreakdown.temporal)}%).`,
      state: 'done',
    },
    {
      id: 'notify',
      title: '4. Candidate Match Notification',
      detail: hasNotification
        ? 'In-app match notification delivered to claimant.'
        : 'Match candidate indexed and ready for claimant review.',
      state: hasNotification ? 'done' : 'active',
    },
    {
      id: 'challenge',
      title: '5. Detective Challenge Generation',
      detail:
        match.status === 'PENDING'
          ? 'Ready to generate 2–3 non-leading questions from hidden traits.'
          : `Issued ${match.challengeQuestions.length} non-leading ownership question(s).`,
      state: challengeState,
    },
    {
      id: 'verdict',
      title: '6. AI Verdict & Safe-Zone OTP',
      detail:
        match.status === 'VERIFIED'
          ? recovery?.status === 'COMPLETED'
            ? 'Ownership verified and 6-digit handover OTP confirmed.'
            : 'Ownership verified; 6-digit handover OTP awaiting in-person meetup.'
          : match.status === 'ESCALATE' || match.status === 'NEEDS_MORE_INFO'
            ? `Flagged (${match.status}) for admin review — 1/1 attempt used.`
            : match.status === 'REJECTED'
              ? 'Claim rejected (1/1 attempt used); hidden details remain sealed.'
              : 'Awaiting claimant 1-attempt response.',
      state: verdictState,
    },
    {
      id: 'handover',
      title: '7. Physical Recovery & Case Closure',
      detail:
        recovery?.status === 'COMPLETED'
          ? `Confirmed at ${recovery.confirmedAt ?? 'handover'} — reports marked RESOLVED.`
          : 'Confirm 6-digit OTP at a safe public handover zone to resolve case.',
      state: handoverState,
    },
  ];
}

function ScoreBar({
  label,
  value,
  weight,
  barColorClass,
}: {
  label: string;
  value: number;
  weight: number;
  barColorClass: string;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  const weightPct = Math.round(weight * 100);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs font-bold text-[#0F172A]">
        <span>
          {label} <span className="font-medium text-slate-700">(weight {weightPct}%)</span>
        </span>
        <span>{pct}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={`${label} score`}
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-3 w-full overflow-hidden rounded border border-slate-400 bg-slate-200"
      >
        <div className={`h-full ${barColorClass}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function MatchesView({
  user,
  matches,
  notifications,
  recoveries,
  selectedMatchId,
  onSelectMatch,
  onOpenVerification,
  onMarkNotificationRead,
}: MatchesViewProps) {
  const selectedMatch =
    matches.find((m) => m.id === selectedMatchId) ?? matches[0] ?? null;

  const selectedRecovery = selectedMatch
    ? recoveries.find((r) => r.matchId === selectedMatch.id) ?? null
    : null;

  const mapReports: PublicReportDTO[] = selectedMatch
    ? [selectedMatch.lostReport, selectedMatch.foundReport].filter(
        (r): r is PublicReportDTO => r !== null,
      )
    : [];

  const timelineSteps = selectedMatch
    ? buildAgentTimeline(
        selectedMatch,
        selectedRecovery,
        notifications.some((n) => n.relatedId === selectedMatch.id),
      )
    : [];

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <section aria-labelledby="matches-heading" className="space-y-6">
      {/* Notifications Panel */}
      <section
        aria-labelledby="notifications-heading"
        className="rounded-lg border-2 border-[#0F172A] bg-white p-5"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-3">
          <h2
            id="notifications-heading"
            className="flex items-center gap-2 text-lg font-bold text-[#0F172A]"
          >
            <Bell className="h-5 w-5 text-[#0F172A]" aria-hidden="true" />
            In-App Notifications
          </h2>
          <span
            className={`rounded px-2.5 py-0.5 text-xs font-bold ${
              unreadCount > 0 ? 'bg-amber-800 text-white' : 'bg-slate-200 text-[#0F172A]'
            }`}
          >
            {unreadCount} unread
          </span>
        </div>

        {!user ? (
          <p className="text-sm text-slate-700">
            Select an Active Account in the header to view your match and handover notifications.
          </p>
        ) : notifications.length === 0 ? (
          <p className="text-sm text-slate-700">
            No notifications yet. Notifications appear automatically when matches or handover OTPs
            are generated.
          </p>
        ) : (
          <ul className="space-y-2">
            {notifications.slice(0, 6).map((n) => (
              <li
                key={n.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-md border-2 px-3.5 py-2.5 text-sm ${
                  n.read
                    ? 'border-slate-300 bg-slate-50 text-slate-700'
                    : 'border-[#0F172A] bg-white text-[#0F172A]'
                }`}
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {!n.read && (
                      <span className="rounded bg-amber-800 px-2 py-0.5 text-[11px] font-bold uppercase text-white">
                        New
                      </span>
                    )}
                    <span className="font-bold text-[#0F172A]">{n.title}</span>
                  </div>
                  <p className="text-xs text-slate-700">{n.message}</p>
                </div>

                {!n.read && (
                  <button
                    type="button"
                    onClick={() => {
                      void onMarkNotificationRead(n.id);
                    }}
                    className="rounded border-2 border-[#0F172A] bg-white px-3 py-1 text-xs font-bold text-[#0F172A] hover:bg-slate-100"
                  >
                    Mark read
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Candidate Matches + Map Zone + Live Agent Timeline */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-lg border-2 border-[#0F172A] bg-white p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-3">
              <h2
                id="matches-heading"
                className="flex items-center gap-2 text-lg font-bold text-[#0F172A]"
              >
                <Sparkles className="h-5 w-5 text-[#0F172A]" aria-hidden="true" />
                Candidate Matches ({matches.length})
              </h2>
              <span className="rounded bg-[#0F172A] px-2.5 py-1 text-xs font-bold text-white">
                Strict 1-Attempt Cap
              </span>
            </div>

            {matches.length === 0 ? (
              <p className="rounded-md border border-slate-300 bg-slate-50 p-4 text-sm text-slate-700">
                No candidate matches above threshold yet. Submit a Lost or Found report to run
                scope-isolated matching.
              </p>
            ) : (
              <div className="space-y-4">
                {matches.map((match) => {
                  const isSelected = selectedMatch?.id === match.id;
                  return (
                    <article
                      key={match.id}
                      className={`rounded-lg border-2 p-4 ${
                        isSelected
                          ? 'border-[#0F172A] bg-slate-50'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-[#0F172A] px-2.5 py-0.5 text-xs font-bold text-white">
                              Match Score {Math.round(match.score)} / 100
                            </span>
                            <span className="rounded border border-slate-500 bg-white px-2 py-0.5 text-xs font-bold text-[#0F172A]">
                              {match.scope}
                            </span>

                            {match.status === 'VERIFIED' && (
                              <span className="inline-flex items-center gap-1 rounded bg-emerald-800 px-2.5 py-0.5 text-xs font-bold text-white">
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                VERIFIED
                              </span>
                            )}
                            {(match.status === 'ESCALATE' ||
                              match.status === 'NEEDS_MORE_INFO') && (
                              <span className="inline-flex items-center gap-1 rounded bg-amber-800 px-2.5 py-0.5 text-xs font-bold text-white">
                                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                                {match.status}
                              </span>
                            )}
                            {match.status === 'REJECTED' && (
                              <span className="inline-flex items-center gap-1 rounded bg-red-800 px-2.5 py-0.5 text-xs font-bold text-white">
                                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                REJECTED
                              </span>
                            )}
                            {(match.status === 'PENDING' ||
                              match.status === 'CHALLENGE_ISSUED') && (
                              <span className="inline-flex items-center gap-1 rounded border border-[#0F172A] bg-slate-200 px-2.5 py-0.5 text-xs font-bold text-[#0F172A]">
                                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                                {match.status} ({match.attemptsRemaining}/1 attempt left)
                              </span>
                            )}
                          </div>

                          <h3 className="text-base font-bold text-[#0F172A]">
                            {match.lostReport?.title || 'Lost Item'} ↔{' '}
                            {match.foundReport?.title || 'Found Item'}
                          </h3>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectMatch(match.id)}
                            aria-pressed={isSelected}
                            className={`rounded-md border-2 px-3 py-1.5 text-xs font-bold ${
                              isSelected
                                ? 'border-[#0F172A] bg-[#0F172A] text-white'
                                : 'border-slate-400 bg-white text-[#0F172A] hover:bg-slate-100'
                            }`}
                          >
                            {isSelected ? 'Inspecting' : 'Inspect Match'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenVerification(match)}
                            className="inline-flex items-center gap-1.5 rounded-md border-2 border-[#0F172A] bg-[#0F172A] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                          >
                            {match.status === 'PENDING' || match.status === 'CHALLENGE_ISSUED'
                              ? 'Open Verification'
                              : 'View Recovery / OTP'}
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {/* Score Breakdown Bars */}
                      <div className="mt-4 space-y-2.5 rounded-md border border-slate-300 bg-white p-3">
                        <ScoreBar
                          label="Semantic Similarity"
                          value={match.scoreBreakdown.semantic}
                          weight={match.scoreBreakdown.weightsUsed.semantic}
                          barColorClass="bg-[#0F172A]"
                        />
                        <ScoreBar
                          label="Location Proximity"
                          value={match.scoreBreakdown.geo}
                          weight={match.scoreBreakdown.weightsUsed.geo}
                          barColorClass="bg-emerald-800"
                        />
                        <ScoreBar
                          label="Time Plausibility"
                          value={match.scoreBreakdown.temporal}
                          weight={match.scoreBreakdown.weightsUsed.temporal}
                          barColorClass="bg-amber-800"
                        />
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Approximate Map Zone + Live Agent Activity Timeline */}
        <div className="space-y-6 lg:col-span-5">
          <section
            aria-labelledby="approx-zone-heading"
            className="rounded-lg border-2 border-[#0F172A] bg-white p-5"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2
                id="approx-zone-heading"
                className="flex items-center gap-2 text-base font-bold text-[#0F172A]"
              >
                <MapPin className="h-4 w-4" aria-hidden="true" />
                Approximate Map Zone
              </h2>
              <span className="rounded bg-[#0F172A] px-2 py-0.5 text-xs font-bold text-white">
                ~450m Privacy Grid
              </span>
            </div>

            <MapPicker mode="zones" lat={37.82} lng={-122.34} reports={mapReports} />

            {selectedMatch && (
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded border border-slate-300 bg-slate-50 p-2.5 text-xs">
                  <p className="font-bold uppercase text-red-800">Lost Zone</p>
                  <p className="font-semibold text-[#0F172A]">
                    {selectedMatch.lostReport?.approximateLocation?.zoneLabel || 'Location omitted'}
                  </p>
                </div>
                <div className="rounded border border-slate-300 bg-slate-50 p-2.5 text-xs">
                  <p className="font-bold uppercase text-emerald-800">Found Zone</p>
                  <p className="font-semibold text-[#0F172A]">
                    {selectedMatch.foundReport?.approximateLocation?.zoneLabel || 'Location omitted'}
                  </p>
                </div>
              </div>
            )}
          </section>

          <section
            aria-labelledby="agent-timeline-heading"
            className="rounded-lg border-2 border-[#0F172A] bg-white p-5"
          >
            <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-300 pb-3">
              <h2
                id="agent-timeline-heading"
                className="flex items-center gap-2 text-base font-bold text-[#0F172A]"
              >
                <Activity className="h-4 w-4" aria-hidden="true" />
                Live Agent Activity Timeline
              </h2>
              {selectedMatch && (
                <span className="rounded border border-slate-400 bg-slate-100 px-2 py-0.5 text-xs font-bold text-[#0F172A]">
                  {selectedMatch.status}
                </span>
              )}
            </div>

            {!selectedMatch ? (
              <p className="text-sm text-slate-700">
                Select or generate a match to inspect each autonomous Detective step.
              </p>
            ) : (
              <ol aria-live="polite" className="space-y-3">
                {timelineSteps.map((step) => {
                  const badgeStyle =
                    step.state === 'done'
                      ? 'bg-emerald-800 text-white'
                      : step.state === 'active'
                        ? 'bg-[#0F172A] text-white'
                        : step.state === 'escalated'
                          ? 'bg-amber-800 text-white'
                          : step.state === 'rejected'
                            ? 'bg-red-800 text-white'
                            : 'bg-slate-200 text-[#0F172A]';
                  const badgeText =
                    step.state === 'done'
                      ? 'Done'
                      : step.state === 'active'
                        ? 'Active'
                        : step.state === 'escalated'
                          ? 'Escalated'
                          : step.state === 'rejected'
                            ? 'Closed'
                            : 'Queued';

                  return (
                    <li
                      key={step.id}
                      className="rounded-md border border-slate-300 bg-slate-50 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-[#0F172A]">{step.title}</p>
                        <span className={`rounded px-2 py-0.5 text-[11px] font-bold ${badgeStyle}`}>
                          {badgeText}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-700">{step.detail}</p>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      </div>
    </section>
  );
}
