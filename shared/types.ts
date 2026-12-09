export type ReportType = 'lost' | 'found';
export type ReportScope = 'COLLEGE' | 'PUBLIC';
export type ReportStatus = 'OPEN' | 'MATCHED' | 'RESOLVED';

export const REPORT_SCOPES = ['COLLEGE', 'PUBLIC'] as const;

export const ITEM_CATEGORIES = [
  'electronics',
  'keys',
  'wallet',
  'bag',
  'jewelry',
  'documents',
  'clothing',
  'pets',
  'other',
] as const;

export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export interface LocationPoint {
  lat: number;
  lng: number;
  zoneLabel: string;
}

export interface ApproximateZone {
  lat: number;
  lng: number;
  zoneLabel: string;
  radiusMeters: number;
}

export interface AnalyzedItemResult {
  title: string;
  category: ItemCategory;
  publicSummary: string;
  publicTags: string[];
  privateTraits: string[];
}

export interface ItemReport {
  id: string;
  type: ReportType;
  scope: ReportScope;
  reporterId: string;
  reporterName: string;
  title: string;
  description: string;
  publicSummary: string;
  category: ItemCategory;
  publicTags: string[];
  /** Strictly confidential: NEVER include in public API responses */
  privateTraits: string[];
  location: LocationPoint | null;
  occurredAt: string;
  /** Strictly confidential for found items until verification passes */
  rawImageRef: string | null;
  imageMimeType: string | null;
  /** Computed once on creation and persisted; null if missing */
  embedding: number[] | null;
  status: ReportStatus;
  createdAt: string;
}

export interface PublicReportDTO {
  id: string;
  type: ReportType;
  scope: ReportScope;
  reporterId: string;
  reporterName: string;
  title: string;
  description: string;
  publicSummary: string;
  category: ItemCategory;
  publicTags: string[];
  approximateLocation: ApproximateZone | null;
  occurredAt: string;
  hasImage: boolean;
  previewStatus: 'hidden_until_verified' | 'public_lost_reference' | 'none';
  imagePreviewUrl: string | null;
  status: ReportStatus;
  createdAt: string;
}

export type DetectiveVerdictCode = 'VERIFIED' | 'NEEDS_MORE_INFO' | 'ESCALATE' | 'REJECTED';
export type MatchStatus =
  | 'PENDING'
  | 'CHALLENGE_ISSUED'
  | 'VERIFIED'
  | 'NEEDS_MORE_INFO'
  | 'ESCALATE'
  | 'REJECTED';

export interface ScoreBreakdown {
  semantic: number; // 0-100
  geo: number; // 0-100
  temporal: number; // 0-100
  weightsUsed: {
    semantic: number;
    geo: number;
    temporal: number;
  };
}

export interface DetectiveEvaluationResult {
  verdict: DetectiveVerdictCode;
  confidence: number; // 0-100
  summary: string;
}

export interface VerificationVerdict extends DetectiveEvaluationResult {
  evaluatedAt: string;
}

export interface MatchRecord {
  id: string;
  scope: ReportScope;
  lostReportId: string;
  foundReportId: string;
  /** Score on 0-100 scale */
  score: number;
  scoreBreakdown: ScoreBreakdown;
  status: MatchStatus;
  attemptCount: number;
  challengeQuestions: string[];
  claimantId: string | null;
  claimantResponse: string | null;
  verificationVerdict: VerificationVerdict | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicMatchDTO {
  id: string;
  scope: ReportScope;
  lostReportId: string;
  foundReportId: string;
  score: number;
  scoreBreakdown: ScoreBreakdown;
  status: MatchStatus;
  attemptCount: number;
  maxAttempts: 1;
  attemptsRemaining: number;
  challengeQuestions: string[];
  claimantId: string | null;
  verificationVerdict: VerificationVerdict | null;
  /** Only populated once status === 'VERIFIED' for authorized party */
  verifiedFoundImageUrl: string | null;
  lostReport: PublicReportDTO | null;
  foundReport: PublicReportDTO | null;
  createdAt: string;
  updatedAt: string;
}

export type RecoveryStatus = 'AWAITING_HANDOVER' | 'COMPLETED';

export interface RecoveryRecord {
  id: string;
  matchId: string;
  lostReportId: string;
  foundReportId: string;
  claimantId: string;
  finderId: string;
  /** 6-digit OTP for physical handover confirmation */
  otpCode: string;
  status: RecoveryStatus;
  confirmedAt: string | null;
  createdAt: string;
}

export interface PublicRecoveryDTO {
  id: string;
  matchId: string;
  lostReportId: string;
  foundReportId: string;
  claimantId: string;
  finderId: string;
  /** Only exposed to the verified claimant so they can share it at handover */
  otpCode: string | null;
  status: RecoveryStatus;
  confirmedAt: string | null;
  createdAt: string;
}

export interface InAppNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  kind: 'MATCH_FOUND' | 'VERIFICATION_UPDATE' | 'HANDOVER_OTP' | 'RECOVERY_COMPLETE';
  relatedId: string | null;
  read: boolean;
  createdAt: string;
}

export interface AuthUser {
  uid: string;
  name: string;
  email: string;
  authMode: 'firebase' | 'demo';
}
