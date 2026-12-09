import type {
  InAppNotification,
  ItemReport,
  MatchRecord,
  RecoveryRecord,
  ReportScope,
  ReportType,
} from '../types/domain.js';

export interface IRepository {
  createReport(report: ItemReport): Promise<ItemReport>;
  getReportById(id: string): Promise<ItemReport | null>;
  listReports(filter?: {
    type?: ReportType;
    scope?: ReportScope;
    category?: string;
    query?: string;
  }): Promise<ItemReport[]>;
  updateReportStatus(id: string, status: ItemReport['status']): Promise<void>;

  upsertMatch(match: MatchRecord): Promise<MatchRecord>;
  getMatchById(id: string): Promise<MatchRecord | null>;
  getMatchByPair(lostReportId: string, foundReportId: string): Promise<MatchRecord | null>;
  listMatches(scope?: ReportScope): Promise<MatchRecord[]>;
  updateMatch(match: MatchRecord): Promise<MatchRecord>;

  createRecovery(recovery: RecoveryRecord): Promise<RecoveryRecord>;
  getRecoveryById(id: string): Promise<RecoveryRecord | null>;
  listRecoveriesForUser(userId: string): Promise<RecoveryRecord[]>;
  updateRecovery(recovery: RecoveryRecord): Promise<RecoveryRecord>;

  createNotification(notification: InAppNotification): Promise<InAppNotification>;
  listNotificationsForUser(userId: string): Promise<InAppNotification[]>;
  markNotificationRead(id: string, userId: string): Promise<boolean>;

  close(): Promise<void>;
}
