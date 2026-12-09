import type { Firestore } from 'firebase-admin/firestore';
import type { IRepository } from './repository.js';
import type {
  InAppNotification,
  ItemReport,
  MatchRecord,
  RecoveryRecord,
  ReportScope,
  ReportType,
} from '../types/domain.js';

export class FirestoreRepository implements IRepository {
  private readonly reportsCol = 'reports';
  private readonly matchesCol = 'matches';
  private readonly recoveriesCol = 'recoveries';
  private readonly notificationsCol = 'notifications';

  constructor(private readonly db: Firestore) {}

  async createReport(report: ItemReport): Promise<ItemReport> {
    await this.db.collection(this.reportsCol).doc(report.id).set(report);
    return report;
  }

  async getReportById(id: string): Promise<ItemReport | null> {
    const snap = await this.db.collection(this.reportsCol).doc(id).get();
    return snap.exists ? (snap.data() as ItemReport) : null;
  }

  async listReports(filter?: {
    type?: ReportType;
    scope?: ReportScope;
    category?: string;
    query?: string;
  }): Promise<ItemReport[]> {
    let ref: FirebaseFirestore.Query = this.db.collection(this.reportsCol);
    if (filter?.type) ref = ref.where('type', '==', filter.type);
    if (filter?.scope) ref = ref.where('scope', '==', filter.scope);
    if (filter?.category) ref = ref.where('category', '==', filter.category);

    const snap = await ref.get();
    let items = snap.docs.map((d) => d.data() as ItemReport);

    if (filter?.query) {
      const q = filter.query.toLowerCase();
      items = items.filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.publicSummary.toLowerCase().includes(q) ||
          item.publicTags.some((t) => t.toLowerCase().includes(q)),
      );
    }

    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async updateReportStatus(id: string, status: ItemReport['status']): Promise<void> {
    await this.db.collection(this.reportsCol).doc(id).update({ status });
  }

  async upsertMatch(match: MatchRecord): Promise<MatchRecord> {
    const existing = await this.getMatchByPair(match.lostReportId, match.foundReportId);
    if (existing) {
      const updated = {
        ...existing,
        score: match.score,
        scoreBreakdown: match.scoreBreakdown,
        updatedAt: match.updatedAt,
      };
      await this.db.collection(this.matchesCol).doc(existing.id).update({
        score: updated.score,
        scoreBreakdown: updated.scoreBreakdown,
        updatedAt: updated.updatedAt,
      });
      return updated;
    }

    await this.db.collection(this.matchesCol).doc(match.id).set(match);
    return match;
  }

  async getMatchById(id: string): Promise<MatchRecord | null> {
    const snap = await this.db.collection(this.matchesCol).doc(id).get();
    return snap.exists ? (snap.data() as MatchRecord) : null;
  }

  async getMatchByPair(lostReportId: string, foundReportId: string): Promise<MatchRecord | null> {
    const snap = await this.db
      .collection(this.matchesCol)
      .where('lostReportId', '==', lostReportId)
      .where('foundReportId', '==', foundReportId)
      .limit(1)
      .get();

    if (snap.empty) return null;
    return snap.docs[0].data() as MatchRecord;
  }

  async listMatches(scope?: ReportScope): Promise<MatchRecord[]> {
    let ref: FirebaseFirestore.Query = this.db.collection(this.matchesCol);
    if (scope) ref = ref.where('scope', '==', scope);
    const snap = await ref.get();
    return snap.docs
      .map((d) => d.data() as MatchRecord)
      .sort((a, b) => b.score - a.score);
  }

  async updateMatch(match: MatchRecord): Promise<MatchRecord> {
    await this.db.collection(this.matchesCol).doc(match.id).set(match);
    return match;
  }

  async createRecovery(recovery: RecoveryRecord): Promise<RecoveryRecord> {
    await this.db.collection(this.recoveriesCol).doc(recovery.id).set(recovery);
    return recovery;
  }

  async getRecoveryById(id: string): Promise<RecoveryRecord | null> {
    const snap = await this.db.collection(this.recoveriesCol).doc(id).get();
    return snap.exists ? (snap.data() as RecoveryRecord) : null;
  }

  async listRecoveriesForUser(userId: string): Promise<RecoveryRecord[]> {
    const [asClaimant, asFinder] = await Promise.all([
      this.db.collection(this.recoveriesCol).where('claimantId', '==', userId).get(),
      this.db.collection(this.recoveriesCol).where('finderId', '==', userId).get(),
    ]);
    const map = new Map<string, RecoveryRecord>();
    for (const doc of [...asClaimant.docs, ...asFinder.docs]) {
      const r = doc.data() as RecoveryRecord;
      map.set(r.id, r);
    }
    return Array.from(map.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async updateRecovery(recovery: RecoveryRecord): Promise<RecoveryRecord> {
    await this.db.collection(this.recoveriesCol).doc(recovery.id).set(recovery);
    return recovery;
  }

  async createNotification(notification: InAppNotification): Promise<InAppNotification> {
    await this.db.collection(this.notificationsCol).doc(notification.id).set(notification);
    return notification;
  }

  async listNotificationsForUser(userId: string): Promise<InAppNotification[]> {
    const snap = await this.db
      .collection(this.notificationsCol)
      .where('userId', '==', userId)
      .get();
    return snap.docs
      .map((d) => d.data() as InAppNotification)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 50);
  }

  async markNotificationRead(id: string, userId: string): Promise<boolean> {
    const docRef = this.db.collection(this.notificationsCol).doc(id);
    const snap = await docRef.get();
    if (!snap.exists) return false;
    const data = snap.data() as InAppNotification;
    if (data.userId !== userId) return false;
    await docRef.update({ read: true });
    return true;
  }

  async close(): Promise<void> {}
}
