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
  const [invalidTarget, setInvalidTarget] = useState<'answer' | 'otp' | null>(null);

  useEffect(() => {
    setAnswerText('');
    setOtpInput('');
    setError(null);
    setInvalidTarget(null);
  }, [match?.id]);

  if (!match) {
    return (
      <section aria-labelledby="verification-heading" className="surface-card rounded-lg p-6">
        <h2 id="verification-heading" className="text-xl font-bold text-[#0F172A]">
          Verify Ownership &amp; Recover Item
        </h2>
        <p className="mt-2 text-base text-[#334155]">
          No potential matches are available yet. Open Matches or submit a report first to verify
          ownership.
        </p>
        <button
          type="button"
          onClick={onGoToMatches}
          className="mt-4 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF]"
        >
          Go to Matches
        </button>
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
    'Public Security or Transit Information Desk';

  const step1Done = isTerminal;
  const step2Done = match.status === 'VERIFIED';
  const step3Done = recovery?.status === 'COMPLETED';

  const handleStartChallenge = async () => {
    if (!user) {
      setError('Select an account in the header before starting verification.');
      return;
    }
    setBusy(true);
    setError(null);
    setInvalidTarget(null);
    try {
      const updated = await startDetectiveChallenge(user, match.id);
      onUpdated(updated, recovery);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start verification questions');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    setInvalidTarget(null);
    if (!user) {
      setError('Select an account in the header before submitting your answers.');
      return;
    }
    const trimmed = answerText.trim();
    if (trimmed.length < 5) {
      setInvalidTarget('answer');
      setError('Please enter at least 5 characters describing the secret details of your item.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const res = await submitDetectiveAnswer(user, match.id, trimmed);
      setSubmittedByMatch((prev) => ({ ...prev, [match.id]: trimmed }));
      setAnswerText('');
      onUpdated(res.match, res.recovery);
    } catch (err) {
      setInvalidTarget('answer');
      setError(err instanceof Error ? err.message : 'Verification submission failed');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setInvalidTarget(null);
    if (!user || !recovery) return;
    if (otpInput.trim().length !== 6) {
      setInvalidTarget('otp');
      setError('Enter the exact 6-digit handover OTP code.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const updatedRec = await confirmRecoveryOtp(user, recovery.id, otpInput.trim());
      setOtpInput('');
      onUpdated(match, updatedRec);
    } catch (err) {
      setInvalidTarget('otp');
      setError(err instanceof Error ? err.message : '6-digit OTP confirmation failed');
    } finally {
      setBusy(false);
    }
  };

  const localClaimantMessage = submittedByMatch[match.id];

  return (
    <section aria-labelledby="verification-heading" className="space-y-6">
      {/* 3-Step Visual Progress Tracker */}
      <section aria-label="Verification progress" className="surface-card rounded-lg p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#CBD5E1] pb-4">
          <div>
            <h2
              id="verification-heading"
              className="flex items-center gap-2 text-xl font-bold text-[#0F172A]"
            >
              <Bot className="h-6 w-6 text-[#1D4ED8]" aria-hidden="true" />
              Verify Ownership &amp; Recover Item
            </h2>
            <p className="mt-1 text-base text-[#334155]">
              {match.lostReport?.title || 'Lost Item'} ↔ {match.foundReport?.title || 'Found Item'}{' '}
              ({Math.round(match.score)}% Match)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {matches.length > 1 && (
              <div>
                <label
                  htmlFor="verification-match-select"
                  className="mr-2 text-sm font-semibold text-[#0F172A]"
                >
                  Choose Match:
                </label>
                <select
                  id="verification-match-select"
                  value={match.id}
                  onChange={(e) => onSelectMatch(e.target.value)}
                  className="rounded-lg border border-[#64748B] bg-white px-3 py-2 text-sm font-semibold text-[#0F172A]"
                >
                  {matches.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.lostReport?.title || 'Lost'} ({Math.round(m.score)}%) — {m.status}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <span className="rounded-md bg-[#0F172A] px-3 py-1.5 text-xs font-bold text-white">
              Tries Left: {match.attemptsRemaining} / {match.maxAttempts}
            </span>
          </div>
        </div>

        <ol className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          <li
            className={`rounded-lg border p-4 ${
              step1Done ? 'border-[#047857] bg-[#F8FAFC]' : 'border-[#1D4ED8] bg-[#F8FAFC]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#0F172A]">Step 1: Answer Questions</span>
              <span
                className={`rounded px-2 py-0.5 text-xs font-bold text-white ${
                  step1Done ? 'bg-[#047857]' : 'bg-[#1D4ED8]'
                }`}
              >
                {step1Done ? 'Done' : 'Active'}
              </span>
            </div>
            <p className="mt-1 text-sm text-[#334155]">
              Answer the AI Detective&apos;s questions in one try.
            </p>
          </li>

          <li
            className={`rounded-lg border p-4 ${
              step2Done
                ? 'border-[#047857] bg-[#F8FAFC]'
                : isTerminal
                  ? 'border-[#92400E] bg-[#F8FAFC]'
                  : 'border-[#CBD5E1] bg-white'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#0F172A]">Step 2: AI Ownership Check</span>
              <span
                className={`rounded px-2 py-0.5 text-xs font-bold text-white ${
                  step2Done
                    ? 'bg-[#047857]'
                    : match.status === 'REJECTED'
                      ? 'bg-[#B91C1C]'
                      : isTerminal
                        ? 'bg-[#92400E]'
                        : 'bg-[#0F172A]'
                }`}
              >
                {step2Done
                  ? 'Verified'
                  : match.status === 'REJECTED'
                    ? 'Rejected'
                    : isTerminal
                      ? 'Needs Review'
                      : 'Waiting'}
              </span>
            </div>
            <p className="mt-1 text-sm text-[#334155]">
              AI compares your answers against hidden item details.
            </p>
          </li>

          <li
            className={`rounded-lg border p-4 ${
              step3Done
                ? 'border-[#047857] bg-[#F8FAFC]'
                : step2Done
                  ? 'border-[#1D4ED8] bg-[#F8FAFC]'
                  : 'border-[#CBD5E1] bg-white'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#0F172A]">Step 3: Safe Handover OTP</span>
              <span
                className={`rounded px-2 py-0.5 text-xs font-bold text-white ${
                  step3Done ? 'bg-[#047857]' : step2Done ? 'bg-[#1D4ED8]' : 'bg-[#0F172A]'
                }`}
              >
                {step3Done ? 'Recovered' : step2Done ? 'Ready' : 'Locked'}
              </span>
            </div>
            <p className="mt-1 text-sm text-[#334155]">
              Confirm the 6-digit OTP when meeting in person.
            </p>
          </li>
        </ol>

        {needsAdminEscalation && (
          <div
            role="status"
            className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-[#92400E] bg-[#F8FAFC] p-4"
          >
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#92400E] px-3 py-1 text-xs font-bold uppercase text-white">
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              Admin Review Needed
            </span>
            <p className="text-sm font-medium text-[#0F172A]">
              The AI check was uncertain ({match.status}). A human coordinator must review this
              claim before releasing the item or generating a handover code.
            </p>
          </div>
        )}
      </section>

      {error && (
        <div
          id="verification-error-alert"
          role="alert"
          className="rounded-lg border border-[#B91C1C] bg-white px-4 py-3 text-base font-semibold text-[#B91C1C] shadow-[0_1px_2px_#0F172A14]"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Detective Agent Chat Box */}
        <section
          aria-labelledby="detective-chat-heading"
          className="surface-card flex flex-col justify-between rounded-lg p-6 lg:col-span-7"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#CBD5E1] pb-3">
              <h3
                id="detective-chat-heading"
                className="flex items-center gap-2 text-lg font-bold text-[#0F172A]"
              >
                <Bot className="h-5 w-5 text-[#1D4ED8]" aria-hidden="true" />
                Detective Agent Chat
              </h3>
              <span className="rounded-md bg-[#0F172A] px-2.5 py-1 text-xs font-bold text-white">
                {match.status}
              </span>
            </div>

            <div
              role="log"
              aria-live="polite"
              aria-label="Detective Agent conversation"
              className="space-y-4"
            >
              <article className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-4">
                <div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase text-[#0F172A]">
                  <Bot className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
                  Detective Agent
                </div>
                <p className="text-base text-[#334155]">
                  To protect the finder&apos;s item, hidden details stay sealed. You get{' '}
                  <strong className="text-[#0F172A]">1 attempt</strong> to answer questions about
                  this item.
                </p>
              </article>

              {match.challengeQuestions.length > 0 && (
                <article className="rounded-lg border border-[#1D4ED8] bg-white p-4">
                  <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase text-[#1D4ED8]">
                    <Bot className="h-4 w-4" aria-hidden="true" />
                    Questions to Answer
                  </div>
                  <ol className="list-decimal space-y-2 pl-5 text-base font-medium text-[#0F172A]">
                    {match.challengeQuestions.map((q, idx) => (
                      <li key={idx}>{q}</li>
                    ))}
                  </ol>
                </article>
              )}

              {(localClaimantMessage || isTerminal) && (
                <article className="ml-6 rounded-lg bg-[#0F172A] p-4 text-white">
                  <div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase text-slate-200">
                    <UserCheck className="h-4 w-4" aria-hidden="true" />
                    Your Submitted Answer (1/1 Try)
                  </div>
                  <p className="text-base text-white">
                    {localClaimantMessage ||
                      'Ownership proof submitted and locked (1/1 attempt used).'}
                  </p>
                </article>
              )}

              {isTerminal && match.verificationVerdict && (
                <article
                  className={`rounded-lg border p-4 ${
                    match.status === 'VERIFIED'
                      ? 'border-[#047857] bg-[#F8FAFC]'
                      : match.status === 'REJECTED'
                        ? 'border-[#B91C1C] bg-[#F8FAFC]'
                        : 'border-[#92400E] bg-[#F8FAFC]'
                  }`}
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold uppercase text-white ${
                        match.status === 'VERIFIED'
                          ? 'bg-[#047857]'
                          : match.status === 'REJECTED'
                            ? 'bg-[#B91C1C]'
                            : 'bg-[#92400E]'
                      }`}
                    >
                      {match.status === 'VERIFIED' ? (
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      ) : match.status === 'REJECTED' ? (
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                      )}
                      Result: {match.status}
                    </span>
                    <span className="rounded bg-[#0F172A] px-2.5 py-1 text-xs font-bold text-white">
                      Confidence {Math.round(match.verificationVerdict.confidence)}%
                    </span>
                  </div>
                  <p className="text-base text-[#0F172A]">{match.verificationVerdict.summary}</p>
                </article>
              )}
            </div>
          </div>

          <div className="mt-6 border-t border-[#CBD5E1] pt-4">
            {match.status === 'PENDING' && (
              <button
                type="button"
                disabled={busy}
                onClick={handleStartChallenge}
                className="w-full rounded-lg bg-[#1D4ED8] px-4 py-3 text-base font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60"
              >
                {busy ? 'Loading Questions…' : 'Start 1-Attempt Ownership Check'}
              </button>
            )}

            {match.status === 'CHALLENGE_ISSUED' && (
              <form onSubmit={handleSubmitAnswer} className="space-y-3">
                <div>
                  <label
                    htmlFor="detective-chat-input"
                    className="mb-1 block text-sm font-bold text-[#0F172A]"
                  >
                    Your Answer (1 attempt only — include all secret details)
                  </label>
                  <textarea
                    id="detective-chat-input"
                    required
                    minLength={5}
                    maxLength={2000}
                    rows={3}
                    value={answerText}
                    aria-invalid={invalidTarget === 'answer'}
                    aria-describedby="detective-chat-help"
                    onChange={(e) => setAnswerText(e.target.value)}
                    placeholder="Describe engravings, stickers, cards inside, or unique scratches…"
                    className="w-full rounded-lg border border-[#64748B] bg-white px-3 py-2 text-base text-[#0F172A]"
                  />
                  <p id="detective-chat-help" className="mt-1 text-sm text-[#334155]">
                    Make sure to answer every question above before submitting.
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {busy ? 'Checking Your Answer…' : 'Submit Final Answer'}
                </button>
              </form>
            )}

            {isTerminal && (
              <p className="text-sm font-semibold text-[#334155]">
                Verification locked ({match.attemptCount}/{match.maxAttempts} attempt used).
              </p>
            )}
          </div>
        </section>

        {/* Safe-Zone Handover Card & 6-Digit OTP Confirmation */}
        <section
          aria-labelledby="handover-heading"
          className="surface-card space-y-5 rounded-lg p-6 lg:col-span-5"
        >
          <div className="flex items-center justify-between border-b border-[#CBD5E1] pb-3">
            <h3
              id="handover-heading"
              className="flex items-center gap-2 text-lg font-bold text-[#0F172A]"
            >
              <ShieldCheck className="h-5 w-5 text-[#047857]" aria-hidden="true" />
              Safe Handover &amp; OTP
            </h3>
            <span
              className={`rounded-md px-2.5 py-1 text-xs font-bold text-white ${
                recovery?.status === 'COMPLETED'
                  ? 'bg-[#047857]'
                  : match.status === 'VERIFIED'
                    ? 'bg-[#1D4ED8]'
                    : 'bg-[#0F172A]'
              }`}
            >
              {recovery ? (recovery.status === 'COMPLETED' ? 'Recovered' : 'Ready for Pickup') : 'Locked'}
            </span>
          </div>

          <article className="space-y-2 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-[#0F172A]">
              <MapPin className="h-4 w-4 shrink-0 text-[#1D4ED8]" aria-hidden="true" />
              Suggested Safe Meeting Spot
            </div>
            <p className="text-base font-bold text-[#0F172A]">
              {safeZoneLabel} (
              {match.scope === 'COLLEGE' ? 'Campus Safe Desk' : 'Public Transit / Civic Spot'})
            </p>
            <p className="text-sm text-[#334155]">
              Meet in a well-lit, public place within the ~450m area and confirm the 6-digit OTP
              when handing over the item.
            </p>
          </article>

          {match.status !== 'VERIFIED' && (
            <p className="rounded-lg border border-[#CBD5E1] bg-white p-4 text-sm font-medium text-[#334155]">
              {match.status === 'REJECTED' ||
              match.status === 'ESCALATE' ||
              match.status === 'NEEDS_MORE_INFO'
                ? 'Handover OTP stays locked because ownership was not automatically verified.'
                : 'Pass the Detective Agent verification check to unlock the 6-digit handover OTP.'}
            </p>
          )}

          {match.status === 'VERIFIED' && match.verifiedFoundImageUrl && (
            <div className="space-y-2">
              <p className="text-sm font-bold text-[#0F172A]">Unlocked Found-Item Photo</p>
              <img
                src={match.verifiedFoundImageUrl}
                alt={`Verified photo of found item: ${match.foundReport?.title || 'matched item'}`}
                className="max-h-52 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] object-contain"
              />
            </div>
          )}

          {match.status === 'VERIFIED' && recovery && (
            <div className="space-y-4 rounded-lg border border-[#047857] bg-[#F8FAFC] p-4">
              <div className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-[#047857]" aria-hidden="true" />
                <h4 className="text-base font-bold text-[#0F172A]">6-Digit Handover OTP</h4>
              </div>

              {recovery.otpCode ? (
                <div className="rounded-lg border border-[#CBD5E1] bg-white p-4 text-[#0F172A]">
                  <p className="text-xs font-bold uppercase text-[#334155]">Your Handover Code</p>
                  <p className="mt-1 font-mono text-2xl font-bold tracking-widest text-[#0F172A]">
                    {recovery.otpCode}
                  </p>
                  <p className="mt-1 text-sm text-[#334155]">
                    Read this 6-digit code to the finder in person when collecting your item.
                  </p>
                </div>
              ) : (
                <p className="text-sm font-medium text-[#0F172A]">
                  Ask the verified owner for their 6-digit code and enter it below to complete the
                  handover.
                </p>
              )}

              {recovery.status === 'AWAITING_HANDOVER' && (
                <form onSubmit={handleConfirmOtp} className="space-y-3">
                  <div>
                    <label
                      htmlFor="recovery-otp-input"
                      className="mb-1 block text-sm font-bold text-[#0F172A]"
                    >
                      Enter 6-Digit Handover Code
                    </label>
                    <input
                      id="recovery-otp-input"
                      type="text"
                      inputMode="numeric"
                      required
                      pattern="\d{6}"
                      maxLength={6}
                      value={otpInput}
                      aria-invalid={invalidTarget === 'otp'}
                      aria-describedby="recovery-otp-help"
                      onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="123456"
                      className="w-full rounded-lg border border-[#64748B] bg-white px-3 py-2 font-mono text-lg font-bold tracking-widest text-[#0F172A]"
                    />
                    <p id="recovery-otp-help" className="mt-1 text-sm text-[#334155]">
                      6 numeric digits shown to the verified owner.
                    </p>
                  </div>
                  <button
                    type="submit"
                    disabled={busy || otpInput.length !== 6}
                    className="w-full rounded-lg bg-[#047857] px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                  >
                    {busy ? 'Confirming Handover…' : 'Confirm 6-Digit OTP & Close Case'}
                  </button>
                </form>
              )}

              {recovery.status === 'COMPLETED' && (
                <div className="rounded-lg border border-[#047857] bg-white p-3 text-sm font-semibold text-[#047857]">
                  Handover confirmed at{' '}
                  {recovery.confirmedAt
                    ? new Date(recovery.confirmedAt).toLocaleString()
                    : 'handover'}
                  . Item recovery is complete!
                </div>
              )}
            </div>
          )}

          {match.status === 'VERIFIED' && !recovery && (
            <p className="rounded-lg border border-[#92400E] bg-[#F8FAFC] p-3 text-sm font-semibold text-[#92400E]">
              Sign in as the verified owner or finder to view or confirm the 6-digit handover code.
            </p>
          )}
        </section>
      </div>
    </section>
  );
}
