import crypto from 'node:crypto';
import type {
  ApproximateZone,
  ItemReport,
  LocationPoint,
  MatchRecord,
  PublicMatchDTO,
  PublicRecoveryDTO,
  PublicReportDTO,
  RecoveryRecord,
} from '../types/domain.js';

export function toApproximateZone(location: LocationPoint | null): ApproximateZone | null {
  if (!location) return null;
  const step = 0.004;
  return {
    lat: Number((Math.round(location.lat / step) * step).toFixed(4)),
    lng: Number((Math.round(location.lng / step) * step).toFixed(4)),
    zoneLabel: location.zoneLabel,
    radiusMeters: 450,
  };
}

export function signImageToken(
  reportId: string,
  purpose: 'lost_preview' | 'verified_found',
  secret: string,
  expiresInSeconds = 900,
): string {
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const payload = `${reportId}.${purpose}.${exp}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyImageToken(
  token: string,
  expectedReportId: string,
  secret: string,
): { valid: boolean; purpose?: 'lost_preview' | 'verified_found' } {
  const parts = token.split('.');
  if (parts.length !== 4) return { valid: false };
  const [reportId, purpose, expStr, providedSig] = parts;
  if (reportId !== expectedReportId) return { valid: false };
  if (purpose !== 'lost_preview' && purpose !== 'verified_found') return { valid: false };

  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Math.floor(Date.now() / 1000) > exp) {
    return { valid: false };
  }

  const payload = `${reportId}.${purpose}.${expStr}`;
  const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  const providedBuf = Buffer.from(providedSig);
  const expectedBuf = Buffer.from(expectedSig);
  if (providedBuf.length !== expectedBuf.length) return { valid: false };
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return { valid: false };

  return { valid: true, purpose };
}

/**
 * Converts an internal ItemReport to a strictly sanitized PublicReportDTO.
 * NEVER exposes privateTraits, embedding, or raw found-item images.
 */
export function toPublicReportDTO(report: ItemReport, signingSecret: string): PublicReportDTO {
  const hasImage = Boolean(report.rawImageRef);
  let previewStatus: PublicReportDTO['previewStatus'] = 'none';
  let imagePreviewUrl: string | null = null;

  if (hasImage) {
    if (report.type === 'found') {
      previewStatus = 'hidden_until_verified';
      imagePreviewUrl = null;
    } else {
      previewStatus = 'public_lost_reference';
      const token = signImageToken(report.id, 'lost_preview', signingSecret);
      imagePreviewUrl = `/api/v1/reports/${encodeURIComponent(report.id)}/image?token=${encodeURIComponent(token)}`;
    }
  }

  return {
    id: report.id,
    type: report.type,
    scope: report.scope,
    reporterId: report.reporterId,
    reporterName: report.reporterName,
    title: report.title,
    description: report.description,
    publicSummary: report.publicSummary,
    category: report.category,
    publicTags: [...report.publicTags],
    approximateLocation: toApproximateZone(report.location),
    occurredAt: report.occurredAt,
    hasImage,
    previewStatus,
    imagePreviewUrl,
    status: report.status,
    createdAt: report.createdAt,
  };
}

export function toPublicMatchDTO(
  match: MatchRecord,
  lostReport: ItemReport | null,
  foundReport: ItemReport | null,
  viewerUserId: string | null,
  signingSecret: string,
): PublicMatchDTO {
  const canSeeVerifiedImage =
    match.status === 'VERIFIED' &&
    Boolean(foundReport?.rawImageRef) &&
    Boolean(
      viewerUserId &&
        (viewerUserId === match.claimantId ||
          viewerUserId === lostReport?.reporterId ||
          viewerUserId === foundReport?.reporterId),
    );

  let verifiedFoundImageUrl: string | null = null;
  if (canSeeVerifiedImage && foundReport) {
    const token = signImageToken(foundReport.id, 'verified_found', signingSecret);
    verifiedFoundImageUrl = `/api/v1/reports/${encodeURIComponent(foundReport.id)}/image?token=${encodeURIComponent(token)}`;
  }

  return {
    id: match.id,
    scope: match.scope,
    lostReportId: match.lostReportId,
    foundReportId: match.foundReportId,
    score: match.score,
    scoreBreakdown: {
      semantic: match.scoreBreakdown.semantic,
      geo: match.scoreBreakdown.geo,
      temporal: match.scoreBreakdown.temporal,
      weightsUsed: { ...match.scoreBreakdown.weightsUsed },
    },
    status: match.status,
    attemptCount: match.attemptCount,
    maxAttempts: 1,
    attemptsRemaining: Math.max(0, 1 - match.attemptCount),
    challengeQuestions: [...match.challengeQuestions],
    claimantId: match.claimantId,
    verificationVerdict: match.verificationVerdict ? { ...match.verificationVerdict } : null,
    verifiedFoundImageUrl,
    lostReport: lostReport ? toPublicReportDTO(lostReport, signingSecret) : null,
    foundReport: foundReport ? toPublicReportDTO(foundReport, signingSecret) : null,
    createdAt: match.createdAt,
    updatedAt: match.updatedAt,
  };
}

export function toPublicRecoveryDTO(
  recovery: RecoveryRecord,
  viewerUserId: string,
): PublicRecoveryDTO {
  return {
    id: recovery.id,
    matchId: recovery.matchId,
    lostReportId: recovery.lostReportId,
    foundReportId: recovery.foundReportId,
    claimantId: recovery.claimantId,
    finderId: recovery.finderId,
    otpCode: viewerUserId === recovery.claimantId ? recovery.otpCode : null,
    status: recovery.status,
    confirmedAt: recovery.confirmedAt,
    createdAt: recovery.createdAt,
  };
}

/**
 * Wraps untrusted user input with cryptographic nonce delimiters and neutralizes
 * colliding XML-like tags so prompt injection cannot break out of the data block.
 */
export function wrapUntrustedInput(label: string, rawText: string): string {
  const nonce = crypto.randomBytes(6).toString('hex');
  const safeLabel = label.replace(/[^a-zA-Z0-9_-]/g, '_');
  const sanitized = rawText
    .replace(/<\/?[a-zA-Z0-9_-]+>/g, (tag) => tag.replace('<', '[').replace('>', ']'))
    .trim();

  return `<untrusted_${safeLabel}_${nonce}>\n${sanitized}\n</untrusted_${safeLabel}_${nonce}>`;
}
