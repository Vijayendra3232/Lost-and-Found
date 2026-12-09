import { useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  KeyRound,
  MapPin,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type { ActiveUser, PublicMatchDTO, PublicRecoveryDTO } from '../types/api';
import {
  confirmRecoveryOtp,
  startDetectiveChallenge,
  submitDetectiveAnswer,
} from '../services/apiClient';

interface VerificationViewProps {
  user: ActiveUser | null;
  matches: PublicMatchDTO[];
  recoveries: PublicRecoveryDTO[];
  selectedMatchId: string | null;
  onSelectMatch: (matchId: string) => void;
  onUpdated: (updated: PublicMatchDTO, recovery: PublicRecoveryDTO | null) => void;
  onGoToMatches: () => void;
}

export function VerificationView({
  user,
  matches,
  recoveries,
  selectedMatchId,
  onSelectMatch,
  onUpdated,
  onGoToMatches,
}: VerificationViewProps) {
  const match = matches.find((m) => m.id === selectedMatchId) ?? matches[0] ?? null;
  const recovery = match ? recoveries.find((r) => r.matchId === match.id) ?? null : null;

  const [answerText, setAnswerText] = useState('');
  const [submittedByMatch, setSubmittedByMatch] = useState<Record<string, string>>({});
  const [otpInput, setOtpInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setAnswerText('');
    setOtpInput('');
    setError(null);
  }, [match?.id]);

  if (!match) {
    return (
      <section aria-labelledby="verification-heading" className="space-y-4">
        <div className="rounded-lg border-2 border-[#0F172A] bg-white p-6">
          <h2 id="verification-heading" className="text-xl font-bold text-[#0F172A]">
            Detective Verification &amp; Recovery
          </h2>
          <p className="mt-2 text-sm text-slate-700">
            No candidate matches are available yet. Open Matches &amp; Notifications or submit a
            report to initiate AI ownership verification.
          </p>
          <button
            type="button"
            onClick={onGoToMatches}
            className="mt-4 rounded-md border-2 border-[#0F172A] bg-[#0F172A] px-4 py-2 text-sm font-bold text-white hover:bg-slate-800"
          >
            Go to Matches &amp; Notifications
          </button>
        </div>
      </section>
    );
  }

  const isTerminal =
    match.status === 'VERIFIED' ||
    match.status === 'REJECTED' ||
    match.status === 'NEEDS_MORE_INFO' ||
    match.status === 'ESCALATE';

  const needsAdminEscalation =
    match.status === 'ESCALATE' ||
    match.status === 'NEEDS_MORE_INFO' ||
    (match.verificationVerdict !== null &&
      match.status !== 'VERIFIED' &&
      match.verificationVerdict.confidence < 75 &&
      match.verificationVerdict.confidence >= 20);

  const safeZoneLabel =
    match.foundReport?.approximateLocation?.zoneLabel ||
    match.lostReport?.approximateLocation?.zoneLabel ||
    'Public Security / Transit Information Desk';

  const handleStartChallenge = async () => {
    if (!user) {
      setError('Select an Active Account in the header before starting verification.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const updated = await startDetectiveChallenge(user, match.id);
      onUpdated(updated, recovery);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start verification challenge');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setError('Select an Active Account in the header before submitting proof.');
      return;
    }
    const trimmed = answerText.trim();
    setBusy(true);
    setError(null);
    try {
      const res = await submitDetectiveAnswer(user, match.id, trimmed);
      setSubmittedByMatch((prev) => ({ ...prev, [match.id]: trimmed }));
      setAnswerText('');
      onUpdated(res.match, res.recovery);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification submission failed');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !recovery) return;
    setBusy(true);
    setError(null);
    try {
      const updatedRec = await confirmRecoveryOtp(user, recovery.id, otpInput.trim());
      setOtpInput('');
      onUpdated(match, updatedRec);
    } catch (err) {
      setError(err instanceof Error ? err.message : '6-digit OTP verification failed');
    } finally {
      setBusy(false);
    }
  };

  const localClaimantMessage = submittedByMatch[match.id];

  return (
    <section aria-labelledby="verification-heading" className="space-y-6">
      {/* Header + Match Switcher */}
      <div className="rounded-lg border-2 border-[#0F172A] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2
              id="verification-heading"
              className="flex items-center gap-2 text-xl font-bold text-[#0F172A]"
            >
              <Bot className="h-6 w-6" aria-hidden="true" />
              Detective Verification &amp; Recovery
            </h2>
            <p className="mt-1 text-sm text-slate-700">
              {match.lostReport?.title || 'Lost Item'} ↔ {match.foundReport?.title || 'Found Item'} •{' '}
              Scope: <strong>{match.scope}</strong> • Match Score:{' '}
              <strong>{Math.round(match.score)}/100</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {matches.length > 1 && (
              <div>
                <label
                  htmlFor="verification-match-select"
                  className="mr-2 text-xs font-bold text-[#0F172A]"
                >
                  Select Case:
                </label>
                <select
                  id="verification-match-select"
                  value={match.id}
                  onChange={(e) => onSelectMatch(e.target.value)}
                  className="rounded-md border-2 border-slate-400 bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A]"
                >
                  {matches.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.lostReport?.title || 'Lost'} ({Math.round(m.score)}%) — {m.status}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <span className="inline-flex items-center gap-1.5 rounded bg-[#0F172A] px-3 py-1.5 text-xs font-bold text-white">
              Attempts Left: {match.attemptsRemaining} / {match.maxAttempts}
            </span>
          </div>
        </div>

        {/* Admin Escalation Badge if uncertain */}
        {needsAdminEscalation && (
          <div
            role="status"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border-2 border-amber-800 bg-amber-100 px-4 py-3 text-amber-950"
          >
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="h-5 w-5 shrink-0 text-amber-900" aria-hidden="true" />
              <div>
                <span className="inline-block rounded bg-amber-900 px-2 py-0.5 text-xs font-bold uppercase text-white">
                  Admin Escalation Required
                </span>
                <p className="mt-1 text-xs font-bold">
                  AI confidence is uncertain ({match.status}). A human coordinator/admin review is
                  required before releasing item details or generating a handover OTP.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border-2 border-red-800 bg-red-50 px-4 py-3 text-sm font-bold text-red-950"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* aria-live="polite" Chat Interface */}
        <section
          aria-labelledby="detective-chat-heading"
          className="flex flex-col justify-between rounded-lg border-2 border-[#0F172A] bg-white p-5 lg:col-span-7"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-300 pb-3">
              <h3
                id="detective-chat-heading"
                className="flex items-center gap-2 text-base font-bold text-[#0F172A]"
              >
                <Bot className="h-5 w-5" aria-hidden="true" />
                Detective Agent Chat (1-Attempt Protocol)
              </h3>
              <span className="rounded border border-slate-400 bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-[#0F172A]">
                {match.status}
              </span>
            </div>

            <div
              role="log"
              aria-live="polite"
              aria-label="Detective verification dialogue"
              className="space-y-3"
            >
              {/* Agent Greeting */}
              <article className="rounded-lg border-2 border-[#0F172A] bg-slate-50 p-4">
                <div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase text-[#0F172A]">
                  <Bot className="h-4 w-4" aria-hidden="true" />
                  Detective Agent
                </div>
                <p className="text-sm text-[#0F172A]">
                  I am verifying ownership for{' '}
                  <strong>{match.foundReport?.title || 'the found item'}</strong> against{' '}
                  <strong>{match.lostReport?.title || 'your lost report'}</strong>. Confidential
                  traits remain hidden. You have strictly <strong>1 verification attempt</strong>.
                </p>
              </article>

              {/* Challenge Questions */}
              {match.challengeQuestions.length > 0 && (
                <article className="rounded-lg border-2 border-[#0F172A] bg-white p-4">
                  <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase text-[#0F172A]">
                    <Bot className="h-4 w-4" aria-hidden="true" />
                    Detective Agent — Verification Questions
                  </div>
                  <ol className="list-decimal space-y-2 pl-5 text-sm font-medium text-[#0F172A]">
                    {match.challengeQuestions.map((q, idx) => (
                      <li key={idx}>{q}</li>
                    ))}
                  </ol>
                </article>
              )}

              {/* Claimant Submitted Response */}
              {(localClaimantMessage || isTerminal) && (
                <article className="ml-6 rounded-lg border-2 border-[#0F172A] bg-[#0F172A] p-4 text-white">
                  <div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase text-slate-200">
                    <UserCheck className="h-4 w-4" aria-hidden="true" />
                    Claimant Response (1/1 Attempt)
                  </div>
                  <p className="text-sm text-white">
                    {localClaimantMessage ||
                      'Ownership proof response submitted and locked (1/1 attempt used).'}
                  </p>
                </article>
              )}

              {/* Agent Verdict */}
              {isTerminal && match.verificationVerdict && (
                <article
                  className={`rounded-lg border-2 p-4 ${
                    match.status === 'VERIFIED'
                      ? 'border-emerald-800 bg-emerald-50 text-emerald-950'
                      : match.status === 'REJECTED'
                        ? 'border-red-800 bg-red-50 text-red-950'
                        : 'border-amber-800 bg-amber-100 text-amber-950'
                  }`}
                >
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold uppercase">
                      {match.status === 'VERIFIED' ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                      ) : match.status === 'REJECTED' ? (
                        <XCircle className="h-4 w-4 text-red-800" aria-hidden="true" />
                      ) : (
                        <ShieldAlert className="h-4 w-4 text-amber-900" aria-hidden="true" />
                      )}
                      Verdict: {match.status}
                    </span>
                    <span className="rounded bg-[#0F172A] px-2 py-0.5 text-xs font-bold text-white">
                      Confidence {Math.round(match.verificationVerdict.confidence)}%
                    </span>
                  </div>
                  <p className="text-sm font-medium">{match.verificationVerdict.summary}</p>
                </article>
              )}
            </div>
          </div>

          {/* Chat Controls */}
          <div className="mt-5 border-t border-slate-300 pt-4">
            {match.status === 'PENDING' && (
              <button
                type="button"
                disabled={busy}
                onClick={handleStartChallenge}
                className="w-full rounded-md border-2 border-[#0F172A] bg-[#0F172A] px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {busy
                  ? 'Generating Non-Leading Questions…'
                  : 'Start 1-Attempt Verification Challenge'}
              </button>
            )}

            {match.status === 'CHALLENGE_ISSUED' && (
              <form onSubmit={handleSubmitAnswer} className="space-y-3">
                <div>
                  <label
                    htmlFor="detective-chat-input"
                    className="mb-1 block text-sm font-bold text-[#0F172A]"
                  >
                    Reply to Detective Agent (1 attempt only — include all specific details)
                  </label>
                  <textarea
                    id="detective-chat-input"
                    required
                    minLength={5}
                    maxLength={2000}
                    rows={3}
                    value={answerText}
                    onChange={(e) => setAnswerText(e.target.value)}
                    placeholder="Describe engravings, stickers, interior cards, or wear marks..."
                    className="w-full rounded-md border-2 border-slate-400 bg-white px-3 py-2 text-sm text-[#0F172A]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-md border-2 border-[#0F172A] bg-[#0F172A] px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {busy ? 'Evaluating Proof…' : 'Send Final Verification Answer'}
                </button>
              </form>
            )}

            {isTerminal && (
              <p className="text-xs font-bold text-slate-700">
                Verification locked ({match.attemptCount}/{match.maxAttempts} attempt used).
              </p>
            )}
          </div>
        </section>

        {/* Safe-Zone Handover Card & 6-Digit OTP Verification Input */}
        <section
          aria-labelledby="handover-heading"
          className="space-y-4 rounded-lg border-2 border-[#0F172A] bg-white p-5 lg:col-span-5"
        >
          <div className="flex items-center justify-between border-b border-slate-300 pb-3">
            <h3
              id="handover-heading"
              className="flex items-center gap-2 text-base font-bold text-[#0F172A]"
            >
              <ShieldCheck className="h-5 w-5 text-emerald-800" aria-hidden="true" />
              Safe-Zone Handover &amp; OTP
            </h3>
            <span
              className={`rounded px-2.5 py-0.5 text-xs font-bold ${
                recovery?.status === 'COMPLETED'
                  ? 'bg-emerald-800 text-white'
                  : match.status === 'VERIFIED'
                    ? 'bg-[#0F172A] text-white'
                    : 'bg-slate-200 text-[#0F172A]'
              }`}
            >
              {recovery ? recovery.status : 'LOCKED'}
            </span>
          </div>

          {/* Safe-Zone Handover Card */}
          <article className="space-y-2 rounded-md border-2 border-slate-300 bg-slate-50 p-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-[#0F172A]">
              <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
              Recommended Safe-Zone Meetup
            </div>
            <p className="text-sm font-bold text-[#0F172A]">
              {safeZoneLabel} ({match.scope === 'COLLEGE' ? 'Campus Safe Desk' : 'Public Transit / Civic Safe Zone'})
            </p>
            <p className="text-xs text-slate-700">
              Meet in a well-lit, staffed public area within the ~450m zone. Exchange the 6-digit
              handover OTP in person before closing recovery.
            </p>
          </article>

          {match.status !== 'VERIFIED' && (
            <p className="rounded-md border border-slate-300 bg-slate-50 p-3 text-xs font-semibold text-slate-700">
              {match.status === 'REJECTED' ||
              match.status === 'ESCALATE' ||
              match.status === 'NEEDS_MORE_INFO'
                ? 'Handover OTP is withheld because automated verification did not pass.'
                : 'Complete the Detective Agent verification challenge to unlock the 6-digit handover OTP and verified item photo.'}
            </p>
          )}

          {match.status === 'VERIFIED' && match.verifiedFoundImageUrl && (
            <div className="space-y-1.5">
              <p className="text-xs font-bold uppercase text-[#0F172A]">
                Unlocked Found-Item Photo
              </p>
              <img
                src={match.verifiedFoundImageUrl}
                alt={`Verified found item photo for ${match.foundReport?.title || 'matched item'}`}
                className="max-h-52 w-full rounded-md border-2 border-[#0F172A] object-contain bg-slate-50"
              />
            </div>
          )}

          {match.status === 'VERIFIED' && recovery && (
            <div className="space-y-4 rounded-md border-2 border-emerald-800 bg-emerald-50 p-4">
              <div className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-emerald-900" aria-hidden="true" />
                <h4 className="text-sm font-bold text-emerald-950">6-Digit Handover OTP</h4>
              </div>

              {recovery.otpCode ? (
                <div className="rounded border-2 border-[#0F172A] bg-white p-3 text-[#0F172A]">
                  <p className="text-xs font-bold uppercase text-slate-700">
                    Your Claimant Handover Code
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold tracking-widest text-[#0F172A]">
                    {recovery.otpCode}
                  </p>
                  <p className="mt-1 text-xs text-slate-700">
                    Share this 6-digit code with the finder in person during handover.
                  </p>
                </div>
              ) : (
                <p className="text-xs font-semibold text-emerald-950">
                  Ask the verified claimant for their 6-digit handover OTP and enter it below to
                  complete recovery.
                </p>
              )}

              {recovery.status === 'AWAITING_HANDOVER' && (
                <form onSubmit={handleConfirmOtp} className="space-y-3">
                  <div>
                    <label
                      htmlFor="recovery-otp-input"
                      className="mb-1 block text-xs font-bold uppercase text-[#0F172A]"
                    >
                      Enter 6-Digit OTP to Confirm Handover
                    </label>
                    <input
                      id="recovery-otp-input"
                      type="text"
                      inputMode="numeric"
                      required
                      pattern="\d{6}"
                      maxLength={6}
                      value={otpInput}
                      onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="123456"
                      className="w-full rounded-md border-2 border-[#0F172A] bg-white px-3 py-2 font-mono text-lg font-bold tracking-widest text-[#0F172A]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy || otpInput.length !== 6}
                    className="w-full rounded-md border-2 border-emerald-900 bg-emerald-800 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-900 disabled:opacity-60"
                  >
                    {busy ? 'Confirming Handover…' : 'Verify 6-Digit OTP & Resolve Case'}
                  </button>
                </form>
              )}

              {recovery.status === 'COMPLETED' && (
                <div className="rounded border-2 border-emerald-800 bg-white p-3 text-xs font-bold text-emerald-950">
                  Handover confirmed and verified at{' '}
                  {recovery.confirmedAt
                    ? new Date(recovery.confirmedAt).toLocaleString()
                    : 'handover'}. Both reports are marked RESOLVED.
                </div>
              )}
            </div>
          )}

          {match.status === 'VERIFIED' && !recovery && (
            <p className="rounded border border-amber-800 bg-amber-100 p-3 text-xs font-bold text-amber-950">
              Switch to the verified claimant or finder account in the header to view or confirm the
              6-digit handover OTP.
            </p>
          )}
        </section>
      </div>
    </section>
  );
}
