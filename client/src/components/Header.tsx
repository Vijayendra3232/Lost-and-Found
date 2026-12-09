import {
  ShieldCheck,
  Compass,
  FilePlus2,
  GitCompareArrows,
  Bot,
  LogIn,
  LogOut,
  UserCheck,
} from 'lucide-react';
import type { ActiveUser, AppView, DemoAccount } from '../types/api';
import { DEMO_ACCOUNTS, isFirebaseConfigured } from '../services/firebase';

interface HeaderProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  unreadNotificationsCount: number;
  pendingMatchesCount: number;
  user: ActiveUser | null;
  onSelectDemoUser: (account: DemoAccount) => void;
  onGoogleSignIn: () => void;
  onSignOut: () => void;
}

export function Header({
  activeView,
  onSelectView,
  unreadNotificationsCount,
  pendingMatchesCount,
  user,
  onSelectDemoUser,
  onGoogleSignIn,
  onSignOut,
}: HeaderProps) {
  const navItems: Array<{
    id: AppView;
    label: string;
    icon: typeof Compass;
    badge?: number;
  }> = [
    { id: 'explore', label: 'Explore', icon: Compass },
    { id: 'report', label: 'Report Lost / Found', icon: FilePlus2 },
    {
      id: 'matches',
      label: 'Matches & Notifications',
      icon: GitCompareArrows,
      badge: unreadNotificationsCount > 0 ? unreadNotificationsCount : undefined,
    },
    {
      id: 'verification',
      label: 'Detective Verification & Recovery',
      icon: Bot,
      badge: pendingMatchesCount > 0 ? pendingMatchesCount : undefined,
    },
  ];

  return (
    <header className="border-b-2 border-[#0F172A] bg-[#0F172A] text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border-2 border-white bg-white text-[#0F172A]">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white sm:text-xl">
              Lost &amp; Found Detective
            </h1>
            <p className="text-xs font-medium text-slate-200">
              Privacy-first AI matching &amp; 1-attempt ownership verification
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-md border border-slate-600 bg-[#0F172A] px-3 py-2">
          <label htmlFor="demo-user-switcher" className="text-xs font-semibold text-slate-100">
            Active Account:
          </label>
          <select
            id="demo-user-switcher"
            value={user?.authMode === 'demo' ? user.uid : ''}
            onChange={(e) => {
              const picked = DEMO_ACCOUNTS.find((a) => a.uid === e.target.value);
              if (picked) onSelectDemoUser(picked);
            }}
            className="dark-surface-control rounded border border-slate-400 bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A]"
          >
            <option value="">Select Demo Account…</option>
            {DEMO_ACCOUNTS.map((acct) => (
              <option key={acct.uid} value={acct.uid}>
                {acct.name}
              </option>
            ))}
          </select>

          {isFirebaseConfigured && (
            <button
              type="button"
              onClick={onGoogleSignIn}
              className="dark-surface-control inline-flex items-center gap-1.5 rounded border border-white bg-white px-2.5 py-1 text-xs font-bold text-[#0F172A] hover:bg-slate-200"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              Google Sign-In
            </button>
          )}

          {user && (
            <div className="flex items-center gap-2 pl-1">
              <span className="inline-flex items-center gap-1 rounded border border-emerald-400 bg-emerald-900 px-2 py-0.5 text-xs font-bold text-white">
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {user.name}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign out"
                className="dark-surface-control inline-flex items-center gap-1 rounded border border-slate-400 bg-white px-2.5 py-1 text-xs font-bold text-[#0F172A] hover:bg-slate-200"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>

      <nav
        aria-label="Primary application views"
        className="border-t border-slate-700 bg-white text-[#0F172A]"
      >
        <div className="mx-auto flex max-w-7xl flex-wrap gap-2 px-4 py-2.5 sm:px-6">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectView(item.id)}
                className={`inline-flex items-center gap-2 rounded-md border-2 px-3.5 py-2 text-sm font-bold transition-colors ${
                  isActive
                    ? 'border-[#0F172A] bg-[#0F172A] text-white'
                    : 'border-slate-300 bg-white text-[#0F172A] hover:border-[#0F172A] hover:bg-slate-100'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                      isActive
                        ? 'bg-white text-[#0F172A]'
                        : 'bg-amber-800 text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
