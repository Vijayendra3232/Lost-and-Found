import crypto from 'node:crypto';
import type { IRepository } from '../repositories/repository.js';
import type { IGeminiService } from './geminiService.js';
import type {
  DetectiveEvaluationResult,
  MatchRecord,
  RecoveryRecord,
} from '../types/domain.js';

export class MatchNotFoundError extends Error {
  readonly statusCode = 404;
}

export class VerificationLockedError extends Error {
  readonly statusCode = 409;
}

export class InvalidAgentStateError extends Error {
  readonly statusCode = 400;
}

export class ForbiddenClaimantError extends Error {
  readonly statusCode = 403;
}

/**
 * DetectiveAgent manages challenge generation, isolated answer evaluation,
 * strict 1-attempt-per-match enforcement, notifications, and 6-digit handover OTP creation.
 */
export class DetectiveAgent {
  constructor(
    private readonly repo: IRepository,
    private readonly gemini: IGeminiService,
  ) {}

  async generateQuestions(privateTraits: string[]): Promise<string[]> {
    return this.gemini.generateRawQuestions(privateTraits);
  }

  async evaluateAnswers(
    questions: string[],
    privateTraits: string[],
    claimantAnswers: string,
  ): Promise<DetectiveEvaluationResult> {
    return this.gemini.evaluateRawAnswers(questions, privateTraits, claimantAnswers);
  }

  async startChallenge(matchId: string, claimantId: string): Promise<MatchRecord> {
    const match = await this.repo.getMatchById(matchId);
    if (!match) {
      throw new MatchNotFoundError('Match not found');
    }

    if (match.attemptCount >= 1 || match.status !== 'PENDING' && match.status !== 'CHALLENGE_ISSUED') {
      throw new VerificationLockedError(
        'Verification attempt already exhausted for this match (1 attempt limit).',
      );
    }

    if (match.status === 'CHALLENGE_ISSUED') {
      if (match.claimantId && match.claimantId !== claimantId) {
        throw new ForbiddenClaimantError('Another claimant already initiated verification on this match.');
      }
      return match;
    }

    const foundReport = await this.repo.getReportById(match.foundReportId);
    if (!foundReport) {
      throw new MatchNotFoundError('Found report missing');
    }

    const questions = await this.generateQuestions(foundReport.privateTraits);
    const updated: MatchRecord = {
      ...match,
      status: 'CHALLENGE_ISSUED',
      claimantId,
      challengeQuestions: questions,
      updatedAt: new Date().toISOString(),
    };

    return this.repo.updateMatch(updated);
  }

  async submitAttempt(
    matchId: string,
    claimantId: string,
    claimantAnswers: string,
  ): Promise<{ match: MatchRecord; recovery: RecoveryRecord | null }> {
    const match = await this.repo.getMatchById(matchId);
    if (!match) {
      throw new MatchNotFoundError('Match not found');
    }

    // Strict 1-attempt-per-match cap
    if (
      match.attemptCount >= 1 ||
      match.status === 'VERIFIED' ||
      match.status === 'REJECTED' ||
      match.status === 'NEEDS_MORE_INFO' ||
      match.status === 'ESCALATE'
    ) {
      throw new VerificationLockedError(
        'Verification attempt limit reached (1 attempt per match). This match is locked.',
      );
    }

    if (match.status !== 'CHALLENGE_ISSUED') {
      throw new InvalidAgentStateError(
        'Detective verification challenge has not been started for this match yet.',
      );
    }

    if (match.claimantId && match.claimantId !== claimantId) {
      throw new ForbiddenClaimantError('Only the claimant who started the challenge can submit answers.');
    }

    const foundReport = await this.repo.getReportById(match.foundReportId);
    if (!foundReport) {
      throw new MatchNotFoundError('Found report missing');
    }

    const evalResult = await this.evaluateAnswers(
      match.challengeQuestions,
      foundReport.privateTraits,
      claimantAnswers,
    );

    const now = new Date().toISOString();
    const updated: MatchRecord = {
      ...match,
      status: evalResult.verdict,
      attemptCount: match.attemptCount + 1,
      claimantId,
      claimantResponse: claimantAnswers,
      verificationVerdict: {
        ...evalResult,
        evaluatedAt: now,
      },
      updatedAt: now,
    };

    const savedMatch = await this.repo.updateMatch(updated);
    let createdRecovery: RecoveryRecord | null = null;

    if (evalResult.verdict === 'VERIFIED') {
      const otpCode = String(crypto.randomInt(100000, 1000000));
      createdRecovery = await this.repo.createRecovery({
        id: crypto.randomUUID(),
        matchId: savedMatch.id,
        lostReportId: savedMatch.lostReportId,
        foundReportId: savedMatch.foundReportId,
        claimantId,
        finderId: foundReport.reporterId,
        otpCode,
        status: 'AWAITING_HANDOVER',
        confirmedAt: null,
        createdAt: now,
      });

      await Promise.all([
        this.repo.updateReportStatus(savedMatch.lostReportId, 'MATCHED'),
        this.repo.updateReportStatus(savedMatch.foundReportId, 'MATCHED'),
        this.repo.createNotification({
          id: crypto.randomUUID(),
          userId: claimantId,
          title: 'Ownership Verified — Handover OTP Ready',
          message: `Share your 6-digit handover OTP (${otpCode}) with the finder when collecting "${foundReport.title}".`,
          kind: 'HANDOVER_OTP',
          relatedId: createdRecovery.id,
          read: false,
          createdAt: now,
        }),
        this.repo.createNotification({
          id: crypto.randomUUID(),
          userId: foundReport.reporterId,
          title: 'Claimant Verified for Your Found Item',
          message: `The claimant passed verification for "${foundReport.title}". Ask them for the 6-digit OTP to confirm handover.`,
          kind: 'VERIFICATION_UPDATE',
          relatedId: createdRecovery.id,
          read: false,
          createdAt: now,
        }),
      ]);
    } else {
      await this.repo.createNotification({
        id: crypto.randomUUID(),
        userId: claimantId,
        title: `Verification Verdict: ${evalResult.verdict}`,
        message: evalResult.summary,
        kind: 'VERIFICATION_UPDATE',
        relatedId: savedMatch.id,
        read: false,
        createdAt: now,
      });
    }

    return { match: savedMatch, recovery: createdRecovery };
  }
}
