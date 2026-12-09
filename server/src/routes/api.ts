import express from 'express';
import multer from 'multer';
import crypto, { randomUUID } from 'node:crypto';
import type { IRepository } from '../repositories/repository.js';
import type { IGeminiService } from '../services/geminiService.js';
import type { StorageService } from '../services/storageService.js';
import {
  DetectiveAgent,
  ForbiddenClaimantError,
  InvalidAgentStateError,
  MatchNotFoundError,
  VerificationLockedError,
} from '../services/detectiveAgent.js';
import { buildCandidateMatches } from '../services/matchingEngine.js';
import {
  toPublicMatchDTO,
  toPublicRecoveryDTO,
  toPublicReportDTO,
  verifyImageToken,
} from '../security/sanitizer.js';
import {
  analyzeItemSchema,
  confirmRecoveryOtpSchema,
  createReportSchema,
  listReportsQuerySchema,
  submitVerificationSchema,
} from '../validation/schemas.js';
import { requireAuth } from '../middleware/auth.js';
import type { ItemReport, ReportScope } from '../types/domain.js';

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_OTP_FAILED_ATTEMPTS = 5;

function hasValidImageMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (mimeType === 'image/png') {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (mimeType === 'image/jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function timingSafeOtpMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIME.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG, PNG, and WebP images are supported'));
    }
  },
});

export interface ApiDeps {
  repo: IRepository;
  gemini: IGeminiService;
  storage: StorageService;
  detective: DetectiveAgent;
  signingSecret: string;
  persistenceBackend: 'sqlite' | 'firestore';
  geminiConfigured: boolean;
  firebaseAuthConfigured: boolean;
}

function getParam(raw: string | string[]): string {
  return Array.isArray(raw) ? raw[0] : raw;
}

function parseJsonArrayField(raw: unknown): string[] | undefined {
  if (Array.isArray(raw)) return raw.map((v) => String(v));
  if (typeof raw === 'string' && raw.trim().length > 0) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map((v) => String(v));
    } catch {
      return raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return undefined;
}

function mergeDistinctStrings(...groups: Array<readonly string[] | undefined>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const group of groups) {
    if (!group) continue;
    for (const item of group) {
      const cleaned = item.trim();
      if (cleaned && !seen.has(cleaned.toLowerCase())) {
        seen.add(cleaned.toLowerCase());
        result.push(cleaned);
      }
    }
  }
  return result;
}

export function createApiV1Router(deps: ApiDeps): express.Router {
  const router = express.Router();
  const otpFailedAttempts = new Map<string, number>();

  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      apiVersion: 'v1',
      persistence: deps.persistenceBackend,
      geminiConfigured: deps.geminiConfigured,
      firebaseAuthConfigured: deps.firebaseAuthConfigured,
    });
  });

  // ---------------------------------------------------------------------------
  // /api/v1/reports
  // ---------------------------------------------------------------------------
  router.get('/reports', async (req, res, next) => {
    try {
      const parsed = listReportsQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid query parameters', details: parsed.error.flatten() });
        return;
      }

      const reports = await deps.repo.listReports({
        type: parsed.data.type,
        scope: parsed.data.scope,
        category: parsed.data.category,
        query: parsed.data.q,
      });

      res.json({
        reports: reports.map((r) => toPublicReportDTO(r, deps.signingSecret)),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/reports/:id', async (req, res, next) => {
    try {
      const report = await deps.repo.getReportById(getParam(req.params.id));
      if (!report) {
        res.status(404).json({ error: 'Report not found' });
        return;
      }
      res.json({
        report: toPublicReportDTO(report, deps.signingSecret),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/reports/analyze',
    requireAuth,
    upload.single('image'),
    async (req, res, next) => {
      try {
        const parsed = analyzeItemSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
          return;
        }
        if (req.file && !hasValidImageMagicBytes(req.file.buffer, req.file.mimetype)) {
          res.status(400).json({ error: 'Uploaded file signature does not match declared image type' });
          return;
        }

        const rawDescription = parsed.data.description ?? '';
        if (!req.file && rawDescription.length < 3) {
          res.status(400).json({
            error: 'Provide an item photo or a brief description to auto-fill with Gemini.',
          });
          return;
        }

        const analysisInput =
          rawDescription ||
          `Uploaded item photo (${req.file?.originalname || 'item-image'})`;
        const analysis = await deps.gemini.analyzeItem(
          req.file?.buffer,
          req.file?.mimetype,
          analysisInput,
        );

        res.json({ analysis });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/reports',
    requireAuth,
    upload.single('image'),
    async (req, res, next) => {
      try {
        const rawBody = {
          ...req.body,
          publicTags: parseJsonArrayField(req.body?.publicTags),
          privateTraits: parseJsonArrayField(req.body?.privateTraits),
        };

        const parsed = createReportSchema.safeParse(rawBody);
        if (!parsed.success) {
          res.status(400).json({
            error: 'Validation failed',
            details: parsed.error.flatten(),
          });
          return;
        }
        if (req.file && !hasValidImageMagicBytes(req.file.buffer, req.file.mimetype)) {
          res.status(400).json({
            error: 'Uploaded file signature does not match declared image type',
          });
          return;
        }

        const data = parsed.data;
        const reportId = randomUUID();
        const now = new Date().toISOString();

        // 1. Single structured-JSON Gemini call returning title, category, publicSummary, publicTags, privateTraits[]
        const analysis = await deps.gemini.analyzeItem(
          req.file?.buffer,
          req.file?.mimetype,
          data.description,
        );

        const resolvedTitle = data.title?.trim() || analysis.title;
        const resolvedCategory = data.category ?? analysis.category;
        const resolvedTags = mergeDistinctStrings(data.publicTags, analysis.publicTags).slice(0, 10);
        const resolvedPrivateTraits =
          !deps.geminiConfigured && data.privateTraits && data.privateTraits.length > 0
            ? mergeDistinctStrings(data.privateTraits).slice(0, 8)
            : mergeDistinctStrings(data.privateTraits, analysis.privateTraits).slice(0, 8);

        // 2. Call Gemini embedding model ONCE on report creation
        const embeddingInput = [
          `${resolvedCategory}: ${resolvedTitle}`,
          analysis.publicSummary,
          data.description,
          `tags: ${resolvedTags.join(', ')}`,
        ].join(' | ');
        const embedding = await deps.gemini.generateEmbedding(embeddingInput);

        // 3. Persist optional image securely
        let rawImageRef: string | null = null;
        let imageMimeType: string | null = null;
        if (req.file) {
          const stored = await deps.storage.saveImage(req.file.buffer, req.file.mimetype, reportId);
          rawImageRef = stored.ref;
          imageMimeType = stored.mimeType;
        }

        const hasLocation =
          typeof data.lat === 'number' && typeof data.lng === 'number';

        const report: ItemReport = {
          id: reportId,
          type: data.type,
          scope: data.scope,
          reporterId: req.user!.uid,
          reporterName: req.user!.name,
          title: resolvedTitle,
          description: data.description,
          publicSummary: analysis.publicSummary,
          category: resolvedCategory,
          publicTags: resolvedTags,
          privateTraits: resolvedPrivateTraits,
          location: hasLocation
            ? {
                lat: data.lat!,
                lng: data.lng!,
                zoneLabel: data.zoneLabel?.trim() || 'Approximate Zone',
              }
            : null,
          occurredAt: data.occurredAt ?? now,
          rawImageRef,
          imageMimeType,
          embedding,
          status: 'OPEN',
          createdAt: now,
        };

        await deps.repo.createReport(report);

        // 4. Match against opposite-type OPEN reports in the same scope
        const oppositeType = data.type === 'lost' ? 'found' : 'lost';
        const candidates = await deps.repo.listReports({
          type: oppositeType,
          scope: data.scope,
        });
        const candidateMatches = buildCandidateMatches(report, candidates);

        const savedMatches = [];
        for (const m of candidateMatches) {
          const persisted = await deps.repo.upsertMatch(m);
          const lostR =
            persisted.lostReportId === report.id
              ? report
              : await deps.repo.getReportById(persisted.lostReportId);
          const foundR =
            persisted.foundReportId === report.id
              ? report
              : await deps.repo.getReportById(persisted.foundReportId);

          if (lostR && foundR) {
            await deps.repo.createNotification({
              id: randomUUID(),
              userId: lostR.reporterId,
              title: `New ${Math.round(persisted.score)}% Match Candidate`,
              message: `Your lost report "${lostR.title}" matched "${foundR.title}" in ${persisted.scope} scope.`,
              kind: 'MATCH_FOUND',
              relatedId: persisted.id,
              read: false,
              createdAt: now,
            });
          }

          savedMatches.push(
            toPublicMatchDTO(persisted, lostR, foundR, req.user!.uid, deps.signingSecret),
          );
        }

        res.status(201).json({
          report: toPublicReportDTO(report, deps.signingSecret),
          matches: savedMatches,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/reports/:id/image', async (req, res, next) => {
    try {
      const reportId = getParam(req.params.id);
      const token = typeof req.query.token === 'string' ? req.query.token : '';
      const verification = verifyImageToken(token, reportId, deps.signingSecret);
      if (!verification.valid) {
        res.status(403).json({ error: 'Valid signed preview token required' });
        return;
      }

      const report = await deps.repo.getReportById(reportId);
      if (!report || !report.rawImageRef) {
        res.status(404).json({ error: 'Image not found' });
        return;
      }

      if (report.type === 'found') {
        if (verification.purpose !== 'verified_found') {
          res.status(403).json({ error: 'Found item images are hidden until verification succeeds' });
          return;
        }
        const allMatches = await deps.repo.listMatches();
        const isVerified = allMatches.some(
          (m) => m.foundReportId === report.id && m.status === 'VERIFIED',
        );
        if (!isVerified) {
          res.status(403).json({ error: 'Match verification has not passed yet' });
          return;
        }
      }

      const buffer = await deps.storage.readImage(report.rawImageRef);
      if (!buffer) {
        res.status(404).json({ error: 'Stored image bytes unavailable' });
        return;
      }

      res.setHeader('Content-Type', report.imageMimeType || 'image/jpeg');
      res.setHeader('Content-Security-Policy', "default-src 'none'");
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(buffer);
    } catch (err) {
      next(err);
    }
  });

  // ---------------------------------------------------------------------------
  // /api/v1/matches
  // ---------------------------------------------------------------------------
  router.get('/matches', async (req, res, next) => {
    try {
      const scopeParam =
        req.query.scope === 'COLLEGE' || req.query.scope === 'PUBLIC'
          ? (req.query.scope as ReportScope)
          : undefined;
      const [matches, reports] = await Promise.all([
        deps.repo.listMatches(scopeParam),
        deps.repo.listReports(),
      ]);
      const reportMap = new Map(reports.map((r) => [r.id, r]));
      const viewerId = req.user?.uid ?? null;

      res.json({
        matches: matches.map((m) =>
          toPublicMatchDTO(
            m,
            reportMap.get(m.lostReportId) ?? null,
            reportMap.get(m.foundReportId) ?? null,
            viewerId,
            deps.signingSecret,
          ),
        ),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/matches/:id', async (req, res, next) => {
    try {
      const match = await deps.repo.getMatchById(getParam(req.params.id));
      if (!match) {
        res.status(404).json({ error: 'Match not found' });
        return;
      }
      const [lostR, foundR] = await Promise.all([
        deps.repo.getReportById(match.lostReportId),
        deps.repo.getReportById(match.foundReportId),
      ]);
      res.json({
        match: toPublicMatchDTO(
          match,
          lostR,
          foundR,
          req.user?.uid ?? null,
          deps.signingSecret,
        ),
      });
    } catch (err) {
      next(err);
    }
  });

  // ---------------------------------------------------------------------------
  // /api/v1/verification
  // ---------------------------------------------------------------------------
  router.post('/verification/:matchId/start', requireAuth, async (req, res, next) => {
    try {
      const matchId = getParam(req.params.matchId);
      const match = await deps.detective.startChallenge(matchId, req.user!.uid);
      const [lostR, foundR] = await Promise.all([
        deps.repo.getReportById(match.lostReportId),
        deps.repo.getReportById(match.foundReportId),
      ]);

      res.json({
        match: toPublicMatchDTO(match, lostR, foundR, req.user!.uid, deps.signingSecret),
      });
    } catch (err) {
      if (
        err instanceof MatchNotFoundError ||
        err instanceof VerificationLockedError ||
        err instanceof InvalidAgentStateError ||
        err instanceof ForbiddenClaimantError
      ) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      next(err);
    }
  });

  router.post('/verification/:matchId/submit', requireAuth, async (req, res, next) => {
    try {
      const parsed = submitVerificationSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }

      const matchId = getParam(req.params.matchId);
      const { match, recovery } = await deps.detective.submitAttempt(
        matchId,
        req.user!.uid,
        parsed.data.claimantAnswers,
      );

      const [lostR, foundR] = await Promise.all([
        deps.repo.getReportById(match.lostReportId),
        deps.repo.getReportById(match.foundReportId),
      ]);

      res.json({
        match: toPublicMatchDTO(match, lostR, foundR, req.user!.uid, deps.signingSecret),
        recovery: recovery ? toPublicRecoveryDTO(recovery, req.user!.uid) : null,
      });
    } catch (err) {
      if (
        err instanceof MatchNotFoundError ||
        err instanceof VerificationLockedError ||
        err instanceof InvalidAgentStateError ||
        err instanceof ForbiddenClaimantError
      ) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      next(err);
    }
  });

  // ---------------------------------------------------------------------------
  // /api/v1/recoveries
  // ---------------------------------------------------------------------------
  router.get('/recoveries', requireAuth, async (req, res, next) => {
    try {
      const list = await deps.repo.listRecoveriesForUser(req.user!.uid);
      res.json({
        recoveries: list.map((r) => toPublicRecoveryDTO(r, req.user!.uid)),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/recoveries/:id/confirm', requireAuth, async (req, res, next) => {
    try {
      const parsed = confirmRecoveryOtpSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid 6-digit OTP', details: parsed.error.flatten() });
        return;
      }

      const recoveryId = getParam(req.params.id);
      const recovery = await deps.repo.getRecoveryById(recoveryId);
      if (!recovery) {
        res.status(404).json({ error: 'Recovery record not found' });
        return;
      }

      if (req.user!.uid !== recovery.finderId && req.user!.uid !== recovery.claimantId) {
        res.status(403).json({ error: 'Only the finder or verified claimant can confirm handover' });
        return;
      }

      if (recovery.status === 'COMPLETED') {
        res.status(409).json({ error: 'Handover already confirmed' });
        return;
      }

      const priorFailures = otpFailedAttempts.get(recoveryId) ?? 0;
      if (priorFailures >= MAX_OTP_FAILED_ATTEMPTS) {
        res.status(429).json({
          error: 'Too many failed OTP attempts for this recovery. Handover verification locked.',
        });
        return;
      }

      if (!timingSafeOtpMatch(parsed.data.otpCode, recovery.otpCode)) {
        otpFailedAttempts.set(recoveryId, priorFailures + 1);
        res.status(400).json({ error: 'Incorrect 6-digit OTP code' });
        return;
      }
      otpFailedAttempts.delete(recoveryId);

      const now = new Date().toISOString();
      const updated = await deps.repo.updateRecovery({
        ...recovery,
        status: 'COMPLETED',
        confirmedAt: now,
      });

      await Promise.all([
        deps.repo.updateReportStatus(recovery.lostReportId, 'RESOLVED'),
        deps.repo.updateReportStatus(recovery.foundReportId, 'RESOLVED'),
        deps.repo.createNotification({
          id: randomUUID(),
          userId: recovery.claimantId,
          title: 'Item Handover Confirmed',
          message: 'Your item recovery has been confirmed via 6-digit OTP and marked RESOLVED.',
          kind: 'RECOVERY_COMPLETE',
          relatedId: updated.id,
          read: false,
          createdAt: now,
        }),
        deps.repo.createNotification({
          id: randomUUID(),
          userId: recovery.finderId,
          title: 'Item Handover Completed',
          message: 'Thank you! Handover OTP verified and case marked RESOLVED.',
          kind: 'RECOVERY_COMPLETE',
          relatedId: updated.id,
          read: false,
          createdAt: now,
        }),
      ]);

      res.json({
        recovery: toPublicRecoveryDTO(updated, req.user!.uid),
      });
    } catch (err) {
      next(err);
    }
  });

  // ---------------------------------------------------------------------------
  // /api/v1/notifications
  // ---------------------------------------------------------------------------
  router.get('/notifications', requireAuth, async (req, res, next) => {
    try {
      const notifications = await deps.repo.listNotificationsForUser(req.user!.uid);
      res.json({ notifications });
    } catch (err) {
      next(err);
    }
  });

  router.post('/notifications/:id/read', requireAuth, async (req, res, next) => {
    try {
      const ok = await deps.repo.markNotificationRead(getParam(req.params.id), req.user!.uid);
      if (!ok) {
        res.status(404).json({ error: 'Notification not found' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
