import { useCallback, useEffect, useState } from 'react';
import type {
  ActiveUser,
  AppView,
  DemoAccount,
  InAppNotification,
  ItemCategory,
  PublicMatchDTO,
  PublicRecoveryDTO,
  PublicReportDTO,
  ReportScope,
  ReportType,
} from './types/api';
import {
  DEMO_ACCOUNTS,
  signInWithGoogleFirebase,
  signOutFirebase,
} from './services/firebase';
import {
  fetchMatches,
  fetchNotifications,
  fetchRecoveries,
  fetchReports,
  markNotificationRead,
} from './services/apiClient';
import { Header } from './components/Header';
import { ExploreView } from './components/ExploreView';
import { ReportView } from './components/ReportView';
import { MatchesView } from './components/MatchesView';
import { VerificationView } from './components/VerificationView';

export function App() {
  const [user, setUser] = useState<ActiveUser | null>({
    uid: DEMO_ACCOUNTS[0].uid,
    name: DEMO_ACCOUNTS[0].name,
    email: DEMO_ACCOUNTS[0].email,
    authMode: 'demo',
  });

  const [activeView, setActiveView] = useState<AppView>('explore');
  const [reportInitialType, setReportInitialType] = useState<ReportType>('lost');
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);

  const [reports, setReports] = useState<PublicReportDTO[]>([]);
  const [matches, setMatches] = useState<PublicMatchDTO[]>([]);
  const [recoveries, setRecoveries] = useState<PublicRecoveryDTO[]>([]);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);

  const [filterScope, setFilterScope] = useState<ReportScope | 'all'>('all');
  const [filterType, setFilterType] = useState<ReportType | 'all'>('all');
  const [filterCategory, setFilterCategory] = useState<ItemCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [loading, setLoading] = useState(true);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const loadBoard = useCallback(async () => {
    setLoading(true);
    setErrorNotice(null);
    try {
      const scopeFilter = filterScope === 'all' ? undefined : filterScope;
      const [repList, matchList, recList, notifList] = await Promise.all([
        fetchReports({
          scope: scopeFilter,
          type: filterType === 'all' ? undefined : filterType,
          category: filterCategory === 'all' ? undefined : filterCategory,
          q: searchQuery.trim() || undefined,
        }),
        fetchMatches(user, scopeFilter),
        user ? fetchRecoveries(user) : Promise.resolve([]),
        user ? fetchNotifications(user) : Promise.resolve([]),
      ]);
      setReports(repList);
      setMatches(matchList);
      setRecoveries(recList);
      setNotifications(notifList);
      setSelectedMatchId((prev) =>
        prev && matchList.some((m) => m.id === prev) ? prev : (matchList[0]?.id ?? null),
      );
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Unable to load workspace data');
    } finally {
      setLoading(false);
    }
  }, [filterScope, filterType, filterCategory, searchQuery, user]);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  const handleSelectDemoUser = (acct: DemoAccount) => {
    setUser({
      uid: acct.uid,
      name: acct.name,
      email: acct.email,
      authMode: 'demo',
    });
    setStatusNotice(`Switched active account to ${acct.name}.`);
  };

  const handleGoogleSignIn = async () => {
    try {
      const signedIn = await signInWithGoogleFirebase();
      setUser(signedIn);
      setStatusNotice(`Signed in with Google as ${signedIn.name}.`);
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Google Sign-In failed');
    }
  };

  const handleSignOut = async () => {
    await signOutFirebase();
    setUser(null);
    setRecoveries([]);
    setNotifications([]);
    setStatusNotice('Signed out. Select a Demo Account or sign in to submit or verify items.');
  };

  const handleReportCreated = (report: PublicReportDTO, newMatches: PublicMatchDTO[]) => {
    setStatusNotice(
      newMatches.length > 0
        ? `Submitted "${report.title}" (${report.scope}). Matching engine found ${newMatches.length} candidate(s).`
        : `Submitted "${report.title}" (${report.scope}). Semantic embedding generated once.`,
    );
    if (newMatches.length > 0) {
      setSelectedMatchId(newMatches[0].id);
    }
    void loadBoard();
  };

  const handleMatchUpdated = (
    updated: PublicMatchDTO,
    recovery: PublicRecoveryDTO | null,
  ) => {
    setSelectedMatchId(updated.id);
    setMatches((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    if (recovery) {
      setRecoveries((prev) => {
        const exists = prev.some((r) => r.id === recovery.id);
        return exists ? prev.map((r) => (r.id === recovery.id ? recovery : r)) : [recovery, ...prev];
      });
    }

    if (recovery?.status === 'COMPLETED') {
      setStatusNotice('6-digit handover OTP confirmed. Case marked RESOLVED.');
      void loadBoard();
    } else if (updated.status === 'VERIFIED') {
      setStatusNotice('Ownership verified! 6-digit handover OTP generated for safe-zone meetup.');
      void loadBoard();
    } else if (updated.status !== 'CHALLENGE_ISSUED' && updated.status !== 'PENDING') {
      setStatusNotice(`Verification ended with status ${updated.status} (1/1 attempt used).`);
      void loadBoard();
    }
  };

  const handleMarkNotificationRead = async (notificationId: string) => {
    if (!user) return;
    await markNotificationRead(user, notificationId);
    setNotifications((prev) =>
      prev.map((item) => (item.id === notificationId ? { ...item, read: true } : item)),
    );
  };

  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;
  const pendingMatchesCount = matches.filter(
    (m) => m.status === 'PENDING' || m.status === 'CHALLENGE_ISSUED',
  ).length;

  return (
    <div className="min-h-screen bg-white text-[#0F172A]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:border-2 focus:border-white focus:bg-[#0F172A] focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white"
      >
        Skip to main content
      </a>

      <Header
        activeView={activeView}
        onSelectView={setActiveView}
        unreadNotificationsCount={unreadNotificationsCount}
        pendingMatchesCount={pendingMatchesCount}
        user={user}
        onSelectDemoUser={handleSelectDemoUser}
        onGoogleSignIn={handleGoogleSignIn}
        onSignOut={handleSignOut}
      />

      <main id="main-content" className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        <div aria-live="polite" className="space-y-2">
          {statusNotice && (
            <div className="rounded-md border-2 border-[#0F172A] bg-slate-100 px-4 py-2.5 text-sm font-bold text-[#0F172A]">
              {statusNotice}
            </div>
          )}
          {errorNotice && (
            <div
              role="alert"
              className="rounded-md border-2 border-red-800 bg-red-50 px-4 py-2.5 text-sm font-bold text-red-950"
            >
              {errorNotice}
            </div>
          )}
        </div>

        {activeView === 'explore' && (
          <ExploreView
            reports={reports}
            loading={loading}
            filterScope={filterScope}
            onChangeScope={setFilterScope}
            filterType={filterType}
            onChangeType={setFilterType}
            filterCategory={filterCategory}
            onChangeCategory={setFilterCategory}
            searchQuery={searchQuery}
            onChangeSearchQuery={setSearchQuery}
            onRefresh={() => {
              void loadBoard();
            }}
            onGoToReport={(type) => {
              setReportInitialType(type);
              setActiveView('report');
            }}
          />
        )}

        {activeView === 'report' && (
          <ReportView
            initialType={reportInitialType}
            user={user}
            onCreated={handleReportCreated}
            onOpenMatches={() => setActiveView('matches')}
          />
        )}

        {activeView === 'matches' && (
          <MatchesView
            user={user}
            matches={matches}
            notifications={notifications}
            recoveries={recoveries}
            selectedMatchId={selectedMatchId}
            onSelectMatch={setSelectedMatchId}
            onOpenVerification={(match) => {
              setSelectedMatchId(match.id);
              setActiveView('verification');
            }}
            onMarkNotificationRead={handleMarkNotificationRead}
          />
        )}

        {activeView === 'verification' && (
          <VerificationView
            user={user}
            matches={matches}
            recoveries={recoveries}
            selectedMatchId={selectedMatchId}
            onSelectMatch={setSelectedMatchId}
            onUpdated={handleMatchUpdated}
            onGoToMatches={() => setActiveView('matches')}
          />
        )}
      </main>

      <footer className="mt-12 border-t-2 border-[#0F172A] bg-white py-5 text-center text-xs font-semibold text-slate-700">
        Lost &amp; Found Detective • Privacy-Safe Matching &amp; Verified Recovery
      </footer>
    </div>
  );
}

export default App;
