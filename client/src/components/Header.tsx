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
import type { ActiveUser, AppView } from '../types/api';

interface HeaderProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  unreadNotificationsCount: number;
  pendingMatchesCount: number;
  user: ActiveUser | null;
  onGoogleSignIn: () => void;
  onSignOut: () => void;
}

export function Header({
  activeView,
  onSelectView,
  unreadNotificationsCount,
  pendingMatchesCount,
  user,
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
    { id: 'report', label: 'Report Item', icon: FilePlus2 },
    {
      id: 'matches',
      label: 'Matches',
      icon: GitCompareArrows,
      badge: unreadNotificationsCount > 0 ? unreadNotificationsCount : undefined,
    },
    {
      id: 'verification',
      label: 'Verify & Recover',
      icon: Bot,
      badge: pendingMatchesCount > 0 ? pendingMatchesCount : undefined,
    },
  ];

  return (
    <header className="bg-[#0F172A] text-white shadow-[0_1px_2px_#0F172A14]">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
        {/* App Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#1D4ED8] text-white">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-bold tracking-tight text-white sm:text-xl">
            Lost &amp; Found Detective
          </h1>
        </div>

        {/* Main Navigation */}
        <nav aria-label="Main navigation" className="flex flex-wrap items-center gap-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectView(item.id)}
                className={`dark-surface-control inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                  isActive
                    ? 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
                    : 'border border-slate-600 bg-[#0F172A] text-white hover:bg-slate-800'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span className="rounded-full bg-[#92400E] px-2 py-0.5 text-xs font-bold text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Account Control */}
        <div className="flex flex-wrap items-center gap-2">
          {user ? (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#047857] px-3 py-1.5 text-sm font-semibold text-white">
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                {user.name}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign out"
                className="dark-surface-control inline-flex items-center gap-1.5 rounded-lg border border-slate-500 bg-[#0F172A] px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-800"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign out
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onGoogleSignIn}
              className="dark-surface-control inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF]"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              Sign in with Google
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
