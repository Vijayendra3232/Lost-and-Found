import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import type { IRepository } from './repository.js';
import type {
  InAppNotification,
  ItemReport,
  MatchRecord,
  RecoveryRecord,
  ReportScope,
  ReportType,
} from '../types/domain.js';

interface ReportRow {
  id: string;
  type: ReportType;
  scope: ReportScope;
  reporter_id: string;
  reporter_name: string;
  title: string;
  description: string;
  public_summary: string;
  category: ItemReport['category'];
  public_tags: string;
  private_traits: string;
  lat: number | null;
  lng: number | null;
  zone_label: string | null;
  occurred_at: string;
  raw_image_ref: string | null;
  image_mime_type: string | null;
  embedding: string | null;
  status: ItemReport['status'];
  created_at: string;
}

interface MatchRow {
  id: string;
  scope: ReportScope;
  lost_report_id: string;
  found_report_id: string;
  score: number;
  score_breakdown: string;
  status: MatchRecord['status'];
  attempt_count: number;
  challenge_questions: string;
  claimant_id: string | null;
  claimant_response: string | null;
  verification_verdict: string | null;
  created_at: string;
  updated_at: string;
}

interface RecoveryRow {
  id: string;
  match_id: string;
  lost_report_id: string;
  found_report_id: string;
  claimant_id: string;
  finder_id: string;
  otp_code: string;
  status: RecoveryRecord['status'];
  confirmed_at: string | null;
  created_at: string;
}

interface NotificationRow {
  id: string;
  user_id: string;
  title: string;
  message: string;
  kind: InAppNotification['kind'];
  related_id: string | null;
  read: number;
  created_at: string;
}

export class SqliteRepository implements IRepository {
  private readonly db: Database.Database;

  constructor(databasePath: string) {
    if (databasePath !== ':memory:') {
      fs.mkdirSync(path.dirname(databasePath), { recursive: true });
    }
    this.db = new Database(databasePath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS reports (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL CHECK(type IN ('lost', 'found')),
        scope TEXT NOT NULL CHECK(scope IN ('COLLEGE', 'PUBLIC')),
        reporter_id TEXT NOT NULL,
        reporter_name TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        public_summary TEXT NOT NULL,
        category TEXT NOT NULL,
        public_tags TEXT NOT NULL,
        private_traits TEXT NOT NULL,
        lat REAL,
        lng REAL,
        zone_label TEXT,
        occurred_at TEXT NOT NULL,
        raw_image_ref TEXT,
        image_mime_type TEXT,
        embedding TEXT,
        status TEXT NOT NULL DEFAULT 'OPEN',
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_reports_type_scope ON reports(type, scope);
      CREATE INDEX IF NOT EXISTS idx_reports_category ON reports(category);

      CREATE TABLE IF NOT EXISTS matches (
        id TEXT PRIMARY KEY,
        scope TEXT NOT NULL CHECK(scope IN ('COLLEGE', 'PUBLIC')),
        lost_report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
        found_report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
        score REAL NOT NULL,
        score_breakdown TEXT NOT NULL,
        status TEXT NOT NULL,
        attempt_count INTEGER NOT NULL DEFAULT 0,
        challenge_questions TEXT NOT NULL,
        claimant_id TEXT,
        claimant_response TEXT,
        verification_verdict TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(lost_report_id, found_report_id)
      );

      CREATE INDEX IF NOT EXISTS idx_matches_score ON matches(score DESC);

      CREATE TABLE IF NOT EXISTS recoveries (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL UNIQUE REFERENCES matches(id) ON DELETE CASCADE,
        lost_report_id TEXT NOT NULL,
        found_report_id TEXT NOT NULL,
        claimant_id TEXT NOT NULL,
        finder_id TEXT NOT NULL,
        otp_code TEXT NOT NULL,
        status TEXT NOT NULL,
        confirmed_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        kind TEXT NOT NULL,
        related_id TEXT,
        read INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at DESC);
    `);
  }

  private mapReportRow(row: ReportRow): ItemReport {
    return {
      id: row.id,
      type: row.type,
      scope: row.scope,
      reporterId: row.reporter_id,
      reporterName: row.reporter_name,
      title: row.title,
      description: row.description,
      publicSummary: row.public_summary,
      category: row.category,
      publicTags: JSON.parse(row.public_tags) as string[],
      privateTraits: JSON.parse(row.private_traits) as string[],
      location:
        row.lat !== null && row.lng !== null && row.zone_label !== null
          ? { lat: row.lat, lng: row.lng, zoneLabel: row.zone_label }
          : null,
      occurredAt: row.occurred_at,
      rawImageRef: row.raw_image_ref,
      imageMimeType: row.image_mime_type,
      embedding: row.embedding ? (JSON.parse(row.embedding) as number[]) : null,
      status: row.status,
      createdAt: row.created_at,
    };
  }

  private mapMatchRow(row: MatchRow): MatchRecord {
    return {
      id: row.id,
      scope: row.scope,
      lostReportId: row.lost_report_id,
      foundReportId: row.found_report_id,
      score: row.score,
      scoreBreakdown: JSON.parse(row.score_breakdown),
      status: row.status,
      attemptCount: row.attempt_count,
      challengeQuestions: JSON.parse(row.challenge_questions) as string[],
      claimantId: row.claimant_id,
      claimantResponse: row.claimant_response,
      verificationVerdict: row.verification_verdict ? JSON.parse(row.verification_verdict) : null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private mapRecoveryRow(row: RecoveryRow): RecoveryRecord {
    return {
      id: row.id,
      matchId: row.match_id,
      lostReportId: row.lost_report_id,
      foundReportId: row.found_report_id,
      claimantId: row.claimant_id,
      finderId: row.finder_id,
      otpCode: row.otp_code,
      status: row.status,
      confirmedAt: row.confirmed_at,
      createdAt: row.created_at,
    };
  }

  private mapNotificationRow(row: NotificationRow): InAppNotification {
    return {
      id: row.id,
      userId: row.user_id,
      title: row.title,
      message: row.message,
      kind: row.kind,
      relatedId: row.related_id,
      read: row.read === 1,
      createdAt: row.created_at,
    };
  }

  async createReport(report: ItemReport): Promise<ItemReport> {
    this.db
      .prepare(`
        INSERT INTO reports (
          id, type, scope, reporter_id, reporter_name, title, description, public_summary,
          category, public_tags, private_traits, lat, lng, zone_label, occurred_at,
          raw_image_ref, image_mime_type, embedding, status, created_at
        ) VALUES (
          @id, @type, @scope, @reporter_id, @reporter_name, @title, @description, @public_summary,
          @category, @public_tags, @private_traits, @lat, @lng, @zone_label, @occurred_at,
          @raw_image_ref, @image_mime_type, @embedding, @status, @created_at
        )
      `)
      .run({
        id: report.id,
        type: report.type,
        scope: report.scope,
        reporter_id: report.reporterId,
        reporter_name: report.reporterName,
        title: report.title,
        description: report.description,
        public_summary: report.publicSummary,
        category: report.category,
        public_tags: JSON.stringify(report.publicTags),
        private_traits: JSON.stringify(report.privateTraits),
        lat: report.location?.lat ?? null,
        lng: report.location?.lng ?? null,
        zone_label: report.location?.zoneLabel ?? null,
        occurred_at: report.occurredAt,
        raw_image_ref: report.rawImageRef,
        image_mime_type: report.imageMimeType,
        embedding: report.embedding ? JSON.stringify(report.embedding) : null,
        status: report.status,
        created_at: report.createdAt,
      });
    return report;
  }

  async getReportById(id: string): Promise<ItemReport | null> {
    const row = this.db.prepare('SELECT * FROM reports WHERE id = ?').get(id) as
      | ReportRow
      | undefined;
    return row ? this.mapReportRow(row) : null;
  }

  async listReports(filter?: {
    type?: ReportType;
    scope?: ReportScope;
    category?: string;
    query?: string;
  }): Promise<ItemReport[]> {
    const clauses: string[] = [];
    const params: Record<string, string> = {};

    if (filter?.type) {
      clauses.push('type = @type');
      params.type = filter.type;
    }
    if (filter?.scope) {
      clauses.push('scope = @scope');
      params.scope = filter.scope;
    }
    if (filter?.category) {
      clauses.push('category = @category');
      params.category = filter.category;
    }
    if (filter?.query) {
      clauses.push(
        '(LOWER(title) LIKE @q OR LOWER(description) LIKE @q OR LOWER(public_summary) LIKE @q OR LOWER(public_tags) LIKE @q)',
      );
      params.q = `%${filter.query.toLowerCase()}%`;
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`SELECT * FROM reports ${where} ORDER BY created_at DESC`)
      .all(params) as ReportRow[];
    return rows.map((row) => this.mapReportRow(row));
  }

  async updateReportStatus(id: string, status: ItemReport['status']): Promise<void> {
    this.db.prepare('UPDATE reports SET status = ? WHERE id = ?').run(status, id);
  }

  async upsertMatch(match: MatchRecord): Promise<MatchRecord> {
    const existing = await this.getMatchByPair(match.lostReportId, match.foundReportId);
    if (existing) {
      this.db
        .prepare('UPDATE matches SET score = ?, score_breakdown = ?, updated_at = ? WHERE id = ?')
        .run(match.score, JSON.stringify(match.scoreBreakdown), match.updatedAt, existing.id);
      return {
        ...existing,
        score: match.score,
        scoreBreakdown: match.scoreBreakdown,
        updatedAt: match.updatedAt,
      };
    }

    this.db
      .prepare(`
        INSERT INTO matches (
          id, scope, lost_report_id, found_report_id, score, score_breakdown, status,
          attempt_count, challenge_questions, claimant_id, claimant_response,
          verification_verdict, created_at, updated_at
        ) VALUES (
          @id, @scope, @lost_report_id, @found_report_id, @score, @score_breakdown, @status,
          @attempt_count, @challenge_questions, @claimant_id, @claimant_response,
          @verification_verdict, @created_at, @updated_at
        )
      `)
      .run({
        id: match.id,
        scope: match.scope,
        lost_report_id: match.lostReportId,
        found_report_id: match.foundReportId,
        score: match.score,
        score_breakdown: JSON.stringify(match.scoreBreakdown),
        status: match.status,
        attempt_count: match.attemptCount,
        challenge_questions: JSON.stringify(match.challengeQuestions),
        claimant_id: match.claimantId,
        claimant_response: match.claimantResponse,
        verification_verdict: match.verificationVerdict
          ? JSON.stringify(match.verificationVerdict)
          : null,
        created_at: match.createdAt,
        updated_at: match.updatedAt,
      });

    return match;
  }

  async getMatchById(id: string): Promise<MatchRecord | null> {
    const row = this.db.prepare('SELECT * FROM matches WHERE id = ?').get(id) as MatchRow | undefined;
    return row ? this.mapMatchRow(row) : null;
  }

  async getMatchByPair(lostReportId: string, foundReportId: string): Promise<MatchRecord | null> {
    const row = this.db
      .prepare('SELECT * FROM matches WHERE lost_report_id = ? AND found_report_id = ?')
      .get(lostReportId, foundReportId) as MatchRow | undefined;
    return row ? this.mapMatchRow(row) : null;
  }

  async listMatches(scope?: ReportScope): Promise<MatchRecord[]> {
    const rows = scope
      ? (this.db
          .prepare('SELECT * FROM matches WHERE scope = ? ORDER BY score DESC, updated_at DESC')
          .all(scope) as MatchRow[])
      : (this.db
          .prepare('SELECT * FROM matches ORDER BY score DESC, updated_at DESC')
          .all() as MatchRow[]);
    return rows.map((row) => this.mapMatchRow(row));
  }

  async updateMatch(match: MatchRecord): Promise<MatchRecord> {
    this.db
      .prepare(`
        UPDATE matches SET
          score = @score,
          score_breakdown = @score_breakdown,
          status = @status,
          attempt_count = @attempt_count,
          challenge_questions = @challenge_questions,
          claimant_id = @claimant_id,
          claimant_response = @claimant_response,
          verification_verdict = @verification_verdict,
          updated_at = @updated_at
        WHERE id = @id
      `)
      .run({
        id: match.id,
        score: match.score,
        score_breakdown: JSON.stringify(match.scoreBreakdown),
        status: match.status,
        attempt_count: match.attemptCount,
        challenge_questions: JSON.stringify(match.challengeQuestions),
        claimant_id: match.claimantId,
        claimant_response: match.claimantResponse,
        verification_verdict: match.verificationVerdict
          ? JSON.stringify(match.verificationVerdict)
          : null,
        updated_at: match.updatedAt,
      });
    return match;
  }

  async createRecovery(recovery: RecoveryRecord): Promise<RecoveryRecord> {
    this.db
      .prepare(`
        INSERT INTO recoveries (
          id, match_id, lost_report_id, found_report_id, claimant_id, finder_id,
          otp_code, status, confirmed_at, created_at
        ) VALUES (
          @id, @match_id, @lost_report_id, @found_report_id, @claimant_id, @finder_id,
          @otp_code, @status, @confirmed_at, @created_at
        )
      `)
      .run({
        id: recovery.id,
        match_id: recovery.matchId,
        lost_report_id: recovery.lostReportId,
        found_report_id: recovery.foundReportId,
        claimant_id: recovery.claimantId,
        finder_id: recovery.finderId,
        otp_code: recovery.otpCode,
        status: recovery.status,
        confirmed_at: recovery.confirmedAt,
        created_at: recovery.createdAt,
      });
    return recovery;
  }

  async getRecoveryById(id: string): Promise<RecoveryRecord | null> {
    const row = this.db.prepare('SELECT * FROM recoveries WHERE id = ?').get(id) as
      | RecoveryRow
      | undefined;
    return row ? this.mapRecoveryRow(row) : null;
  }

  async listRecoveriesForUser(userId: string): Promise<RecoveryRecord[]> {
    const rows = this.db
      .prepare(
        'SELECT * FROM recoveries WHERE claimant_id = ? OR finder_id = ? ORDER BY created_at DESC',
      )
      .all(userId, userId) as RecoveryRow[];
    return rows.map((row) => this.mapRecoveryRow(row));
  }

  async updateRecovery(recovery: RecoveryRecord): Promise<RecoveryRecord> {
    this.db
      .prepare('UPDATE recoveries SET status = ?, confirmed_at = ? WHERE id = ?')
      .run(recovery.status, recovery.confirmedAt, recovery.id);
    return recovery;
  }

  async createNotification(notification: InAppNotification): Promise<InAppNotification> {
    this.db
      .prepare(`
        INSERT INTO notifications (
          id, user_id, title, message, kind, related_id, read, created_at
        ) VALUES (
          @id, @user_id, @title, @message, @kind, @related_id, @read, @created_at
        )
      `)
      .run({
        id: notification.id,
        user_id: notification.userId,
        title: notification.title,
        message: notification.message,
        kind: notification.kind,
        related_id: notification.relatedId,
        read: notification.read ? 1 : 0,
        created_at: notification.createdAt,
      });
    return notification;
  }

  async listNotificationsForUser(userId: string): Promise<InAppNotification[]> {
    const rows = this.db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
      .all(userId) as NotificationRow[];
    return rows.map((row) => this.mapNotificationRow(row));
  }

  async markNotificationRead(id: string, userId: string): Promise<boolean> {
    const info = this.db
      .prepare('UPDATE notifications SET read = 1 WHERE id = ? AND user_id = ?')
      .run(id, userId);
    return info.changes > 0;
  }

  async close(): Promise<void> {
    this.db.close();
  }
}
