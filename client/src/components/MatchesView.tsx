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
    match.status === 'PENDING' || match.status === 'CHALLENGE_ISSUED' ? 'active' : 'done';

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
      title: '1. Item Analyzed & Private Details Sealed',
      detail: 'Public summary created while hidden traits and found-item photos stay locked.',
      state: 'done',
    },
    {
      id: 'matching',
      title: '2. AI Matched Reports',
      detail: `Matched within ${match.scope === 'COLLEGE' ? 'My College' : 'Public City'} (${Math.round(match.score)}% Match).`,
      state: 'done',
    },
    {
      id: 'notify',
      title: '3. Alert Sent',
      detail: hasNotification
        ? 'Notification delivered to the item owner.'
        : 'Match is ready for ownership verification.',
      state: hasNotification ? 'done' : 'active',
    },
    {
      id: 'challenge',
      title: '4. Ownership Questions',
      detail:
        match.status === 'PENDING'
          ? 'Ready to ask non-leading questions based on hidden details.'
          : `Asked ${match.challengeQuestions.length} verification question(s).`,
      state: challengeState,
    },
    {
      id: 'verdict',
      title: '5. AI Ownership Check',
      detail:
        match.status === 'VERIFIED'
          ? 'Ownership verified! 6-digit handover OTP created.'
          : match.status === 'ESCALATE' || match.status === 'NEEDS_MORE_INFO'
            ? 'Flagged for admin review (1/1 attempt used).'
            : match.status === 'REJECTED'
              ? 'Answers did not match; hidden details stay locked.'
              : 'Waiting for your 1-attempt verification answer.',
      state: verdictState,
    },
    {
      id: 'handover',
      title: '6. Safe Handover with OTP',
      detail:
        recovery?.status === 'COMPLETED'
          ? '6-digit OTP confirmed and item returned.'
          : 'Meet at a safe public spot and confirm the 6-digit OTP.',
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
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-sm font-semibold text-[#0F172A]">
        <span>
          {label} <span className="font-normal text-[#334155]">({weightPct}% weight)</span>
        </span>
        <span>{pct}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-3 w-full overflow-hidden rounded-full border border-[#CBD5E1] bg-[#F8FAFC]"
      >
        <div className={`h-full ${barColorClass}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function renderMatchStatusBadge(match: PublicMatchDTO) {
  if (match.status === 'VERIFIED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-[#047857] px-2.5 py-1 text-xs font-bold text-white">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        Verified
      </span>
    );
  }
  if (match.status === 'REJECTED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-[#B91C1C] px-2.5 py-1 text-xs font-bold text-white">
        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
        Rejected
      </span>
    );
  }
  if (match.status === 'ESCALATE' || match.status === 'NEEDS_MORE_INFO') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-[#92400E] px-2.5 py-1 text-xs font-bold text-white">
        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
        Needs Review
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-[#92400E] px-2.5 py-1 text-xs font-bold text-white">
      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
      Pending ({match.attemptsRemaining}/1 try left)
    </span>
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
      {/* Unread & Recent Notifications */}
      <section aria-labelledby="notifications-heading" className="surface-card rounded-lg p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#CBD5E1] pb-3">
          <h2
            id="notifications-heading"
            className="flex items-center gap-2 text-xl font-bold text-[#0F172A]"
          >
            <Bell className="h-5 w-5 text-[#1D4ED8]" aria-hidden="true" />
            Notifications
          </h2>
          <span
            className={`rounded-md px-3 py-1 text-xs font-bold text-white ${
              unreadCount > 0 ? 'bg-[#92400E]' : 'bg-[#0F172A]'
            }`}
          >
            {unreadCount} unread
          </span>
        </div>

        <div aria-live="polite">
          {!user ? (
            <p className="text-base text-[#334155]">
              Sign in or select an account in the header to view your match and handover alerts.
            </p>
          ) : notifications.length === 0 ? (
            <p className="text-base text-[#334155]">
              No notifications yet. Alerts appear here when a matching item or handover code is
              ready.
            </p>
          ) : (
            <ul className="space-y-3">
              {notifications.slice(0, 6).map((n) => (
                <li
                  key={n.id}
                  className={`flex flex-wrap items-center justify-between gap-4 rounded-lg border p-4 ${
                    n.read
                      ? 'border-[#CBD5E1] bg-[#F8FAFC] text-[#334155]'
                      : 'border-[#1D4ED8] bg-white text-[#0F172A]'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {!n.read && (
                        <span className="rounded bg-[#92400E] px-2 py-0.5 text-xs font-bold uppercase text-white">
                          Unread
                        </span>
                      )}
                      <span className="text-base font-bold text-[#0F172A]">{n.title}</span>
                    </div>
                    <p className="text-sm text-[#334155]">{n.message}</p>
                  </div>

                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => {
                        void onMarkNotificationRead(n.id);
                      }}
                      className="rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF]"
                    >
                      Mark as Read
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Candidate Matches + Approximate Zone + Activity Timeline */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <div className="surface-card rounded-lg p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#CBD5E1] pb-3">
              <h2
                id="matches-heading"
                className="flex items-center gap-2 text-xl font-bold text-[#0F172A]"
              >
                <Sparkles className="h-5 w-5 text-[#1D4ED8]" aria-hidden="true" />
                Possible Matches ({matches.length})
              </h2>
              <span className="rounded-md bg-[#0F172A] px-3 py-1 text-xs font-bold text-white">
                1 Attempt Per Match
              </span>
            </div>

            {matches.length === 0 ? (
              <p className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-4 text-base text-[#334155]">
                No matches found yet. Submit a Lost or Found report to compare against existing
                items.
              </p>
            ) : (
              <div className="space-y-4">
                {matches.map((match) => {
                  const isSelected = selectedMatch?.id === match.id;
                  return (
                    <article
                      key={match.id}
                      className={`rounded-lg border p-6 ${
                        isSelected
                          ? 'border-[#1D4ED8] bg-[#F8FAFC]'
                          : 'border-[#CBD5E1] bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-[#1D4ED8] px-3 py-1 text-sm font-bold text-white">
                              {Math.round(match.score)}% Match
                            </span>
                            <span className="rounded-md bg-[#0F172A] px-2.5 py-1 text-xs font-bold text-white">
                              {match.scope === 'COLLEGE' ? 'My College' : 'Public City'}
                            </span>
                            {renderMatchStatusBadge(match)}
                          </div>

                          <h3 className="text-lg font-bold text-[#0F172A]">
                            {match.lostReport?.title || 'Lost Item'} ↔{' '}
                            {match.foundReport?.title || 'Found Item'}
                          </h3>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectMatch(match.id)}
                            aria-pressed={isSelected}
                            className={`rounded-lg px-3.5 py-2 text-sm font-semibold ${
                              isSelected
                                ? 'bg-[#0F172A] text-white'
                                : 'border border-[#64748B] bg-white text-[#0F172A] hover:bg-slate-100'
                            }`}
                          >
                            {isSelected ? 'Viewing Details' : 'Select Match'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenVerification(match)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF]"
                          >
                            {match.status === 'PENDING' || match.status === 'CHALLENGE_ISSUED'
                              ? 'Verify Ownership'
                              : 'View Result / OTP'}
                            <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-5 space-y-3 rounded-lg border border-[#CBD5E1] bg-white p-4">
                        <ScoreBar
                          label="Photo & Description Match"
                          value={match.scoreBreakdown.semantic}
                          weight={match.scoreBreakdown.weightsUsed.semantic}
                          barColorClass="bg-[#1D4ED8]"
                        />
                        <ScoreBar
                          label="Location Closeness"
                          value={match.scoreBreakdown.geo}
                          weight={match.scoreBreakdown.weightsUsed.geo}
                          barColorClass="bg-[#047857]"
                        />
                        <ScoreBar
                          label="Time Match"
                          value={match.scoreBreakdown.temporal}
                          weight={match.scoreBreakdown.weightsUsed.temporal}
                          barColorClass="bg-[#92400E]"
                        />
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Approximate Zone + Agent Activity Timeline */}
        <div className="space-y-6 lg:col-span-5">
          <section aria-labelledby="approx-zone-heading" className="surface-card rounded-lg p-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2
                id="approx-zone-heading"
                className="flex items-center gap-2 text-lg font-bold text-[#0F172A]"
              >
                <MapPin className="h-5 w-5 text-[#1D4ED8]" aria-hidden="true" />
                Approximate Map Zone
              </h2>
              <span className="rounded-md bg-[#0F172A] px-2.5 py-1 text-xs font-bold text-white">
                ~450m Area
              </span>
            </div>

            <MapPicker mode="zones" lat={37.82} lng={-122.34} reports={mapReports} />

            {selectedMatch && (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-sm">
                  <p className="text-xs font-bold uppercase text-[#B91C1C]">Lost Area</p>
                  <p className="mt-0.5 font-semibold text-[#0F172A]">
                    {selectedMatch.lostReport?.approximateLocation?.zoneLabel || 'Area omitted'}
                  </p>
                </div>
                <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-sm">
                  <p className="text-xs font-bold uppercase text-[#047857]">Found Area</p>
                  <p className="mt-0.5 font-semibold text-[#0F172A]">
                    {selectedMatch.foundReport?.approximateLocation?.zoneLabel || 'Area omitted'}
                  </p>
                </div>
              </div>
            )}
          </section>

          <section aria-labelledby="agent-timeline-heading" className="surface-card rounded-lg p-6">
            <div className="mb-4 flex items-center justify-between gap-2 border-b border-[#CBD5E1] pb-3">
              <h2
                id="agent-timeline-heading"
                className="flex items-center gap-2 text-lg font-bold text-[#0F172A]"
              >
                <Activity className="h-5 w-5 text-[#1D4ED8]" aria-hidden="true" />
                Agent Activity Timeline
              </h2>
              {selectedMatch && renderMatchStatusBadge(selectedMatch)}
            </div>

            {!selectedMatch ? (
              <p className="text-base text-[#334155]">
                Select a match to see the step-by-step verification timeline.
              </p>
            ) : (
              <ol aria-live="polite" className="space-y-3">
                {timelineSteps.map((step) => {
                  const badgeStyle =
                    step.state === 'done'
                      ? 'bg-[#047857] text-white'
                      : step.state === 'active'
                        ? 'bg-[#1D4ED8] text-white'
                        : step.state === 'escalated'
                          ? 'bg-[#92400E] text-white'
                          : step.state === 'rejected'
                            ? 'bg-[#B91C1C] text-white'
                            : 'bg-[#0F172A] text-white';
                  const badgeText =
                    step.state === 'done'
                      ? 'Complete'
                      : step.state === 'active'
                        ? 'Current Step'
                        : step.state === 'escalated'
                          ? 'Needs Review'
                          : step.state === 'rejected'
                            ? 'Closed'
                            : 'Upcoming';

                  return (
                    <li
                      key={step.id}
                      className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-[#0F172A]">{step.title}</p>
                        <span className={`rounded px-2 py-0.5 text-xs font-bold ${badgeStyle}`}>
                          {badgeText}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-[#334155]">{step.detail}</p>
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
