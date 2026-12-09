import { useEffect, useState } from 'react';
import { Search, MapPin, Lock, Clock, X } from 'lucide-react';
import {
  ITEM_CATEGORIES,
  type ItemCategory,
  type PublicReportDTO,
  type ReportScope,
  type ReportType,
} from '../types/api';

interface ExploreViewProps {
  reports: PublicReportDTO[];
  loading: boolean;
  filterScope: ReportScope | 'all';
  onChangeScope: (scope: ReportScope | 'all') => void;
  filterType: ReportType | 'all';
  onChangeType: (type: ReportType | 'all') => void;
  filterCategory: ItemCategory | 'all';
  onChangeCategory: (category: ItemCategory | 'all') => void;
  searchQuery: string;
  onChangeSearchQuery: (query: string) => void;
  onRefresh: () => void;
  onGoToReport: (type: ReportType) => void;
  onGoToMatches: () => void;
}

function formatShortDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatScopeLabel(scope: ReportScope): string {
  return scope === 'COLLEGE' ? 'My College' : 'Public City';
}

export function ExploreView({
  reports,
  loading,
  filterScope,
  onChangeScope,
  filterType,
  onChangeType,
  filterCategory,
  onChangeCategory,
  searchQuery,
  onChangeSearchQuery,
  onRefresh,
  onGoToReport,
  onGoToMatches,
}: ExploreViewProps) {
  const [selectedReport, setSelectedReport] = useState<PublicReportDTO | null>(null);

  useEffect(() => {
    if (!selectedReport) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedReport(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedReport]);

  const scopeOptions: Array<{ value: ReportScope | 'all'; label: string }> = [
    { value: 'all', label: 'Everything' },
    { value: 'COLLEGE', label: 'My College' },
    { value: 'PUBLIC', label: 'Public City' },
  ];

  return (
    <section aria-labelledby="explore-heading" className="space-y-6">
      {/* Compact 3-Step How It Works Strip */}
      <section aria-label="How it works" className="surface-card rounded-lg p-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] text-sm font-bold text-white">
              1
            </span>
            <p className="text-base font-semibold text-[#0F172A]">
              1. Report Lost or Found Item
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] text-sm font-bold text-white">
              2
            </span>
            <p className="text-base font-semibold text-[#0F172A]">
              2. AI Finds Matching Reports
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] text-sm font-bold text-white">
              3
            </span>
            <p className="text-base font-semibold text-[#0F172A]">
              3. Answer Questions &amp; Recover with OTP
            </p>
          </div>
        </div>
      </section>

      {/* Search & Filters Card */}
      <div className="surface-card space-y-6 rounded-lg p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#CBD5E1] pb-4">
          <div>
            <h2 id="explore-heading" className="text-xl font-bold text-[#0F172A]">
              Browse Lost &amp; Found Items
            </h2>
            <p className="mt-1 text-base text-[#334155]">
              Private item details and found-item photos stay locked until ownership is verified.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onGoToReport('lost')}
              className="rounded-lg bg-[#B91C1C] px-4 py-2 text-sm font-semibold text-white hover:bg-red-800"
            >
              Report Lost Item
            </button>
            <button
              type="button"
              onClick={() => onGoToReport('found')}
              className="rounded-lg bg-[#047857] px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Report Found Item
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <span
              id="where-to-search-label"
              className="mb-2 block text-sm font-bold text-[#0F172A]"
            >
              Where to Search:
            </span>
            <div
              role="group"
              aria-label="Where to search"
              className="inline-flex flex-wrap gap-2"
            >
              {scopeOptions.map((opt) => {
                const isSelected = filterScope === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onChangeScope(opt.value)}
                    className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                      isSelected
                        ? 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
                        : 'border border-[#64748B] bg-white text-[#0F172A] hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onRefresh();
            }}
            className="flex flex-wrap items-end gap-4"
          >
            <div>
              <label htmlFor="explore-type" className="mb-1 block text-sm font-semibold text-[#0F172A]">
                Item Status
              </label>
              <select
                id="explore-type"
                value={filterType}
                onChange={(e) => onChangeType(e.target.value as ReportType | 'all')}
                className="rounded-lg border border-[#64748B] bg-white px-3 py-2 text-base text-[#0F172A]"
              >
                <option value="all">Lost &amp; Found</option>
                <option value="lost">Lost Only</option>
                <option value="found">Found Only</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="explore-category"
                className="mb-1 block text-sm font-semibold text-[#0F172A]"
              >
                Category
              </label>
              <select
                id="explore-category"
                value={filterCategory}
                onChange={(e) => onChangeCategory(e.target.value as ItemCategory | 'all')}
                className="rounded-lg border border-[#64748B] bg-white px-3 py-2 text-base text-[#0F172A]"
              >
                <option value="all">All Categories</option>
                {ITEM_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat.charAt(0).toUpperCase() + cat.slice(1)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="explore-search"
                className="mb-1 block text-sm font-semibold text-[#0F172A]"
              >
                Search Items
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="explore-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onChangeSearchQuery(e.target.value)}
                  placeholder="Wallet, earbuds, keys…"
                  className="w-48 rounded-lg border border-[#64748B] bg-white px-3 py-2 text-base text-[#0F172A] sm:w-56"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF]"
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                  Search
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* Item Cards */}
      {loading ? (
        <div aria-live="polite" className="surface-card rounded-lg p-6 text-base font-medium text-[#334155]">
          Loading lost and found reports…
        </div>
      ) : reports.length === 0 ? (
        <div className="surface-card rounded-lg p-6 text-base text-[#334155]">
          No items match your current filters. Try switching to Everything or clearing your search.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {reports.map((rep) => (
            <article
              key={rep.id}
              className="surface-card flex flex-col justify-between gap-4 rounded-lg p-6"
            >
              {/* Element 1: Status Pill */}
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-md px-2.5 py-1 text-xs font-bold uppercase text-white ${
                    rep.type === 'lost' ? 'bg-[#B91C1C]' : 'bg-[#047857]'
                  }`}
                >
                  {rep.type === 'lost' ? 'LOST' : 'FOUND'}
                </span>
                <span className="rounded-md bg-[#0F172A] px-2.5 py-1 text-xs font-bold text-white">
                  {formatScopeLabel(rep.scope)}
                </span>
              </div>

              {/* Element 2: Clear Item Title */}
              <h3 className="text-lg font-bold text-[#0F172A]">{rep.title}</h3>

              {/* Element 3: Approximate Area + Date + Privacy Lock Note */}
              <div className="space-y-1.5 text-base text-[#334155]">
                <p className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-[#0F172A]" aria-hidden="true" />
                  <span>
                    {rep.approximateLocation
                      ? `${rep.approximateLocation.zoneLabel} (~${rep.approximateLocation.radiusMeters}m area)`
                      : 'Area not specified'}
                  </span>
                </p>
                <p className="flex items-center gap-2">
                  <Clock className="h-4 w-4 shrink-0 text-[#0F172A]" aria-hidden="true" />
                  <span>{formatShortDate(rep.occurredAt)}</span>
                </p>
                <p className="flex items-center gap-2 text-sm font-medium text-[#334155]">
                  <Lock className="h-4 w-4 shrink-0 text-[#0F172A]" aria-hidden="true" />
                  <span>Hidden details locked until ownership is verified</span>
                </p>
              </div>

              {/* Element 4: 1 Primary Action Button */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (rep.type === 'found') {
                      setSelectedReport(rep);
                    } else {
                      setSelectedReport(rep);
                    }
                  }}
                  className="w-full rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF]"
                >
                  {rep.type === 'found' ? 'Claim / Match' : 'View Details'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Accessible Item Details Modal (Esc to close) */}
      {selectedReport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="item-detail-title"
        >
          <div className="surface-card max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg p-6">
            <div className="flex items-start justify-between gap-4 border-b border-[#CBD5E1] pb-4">
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-md px-2.5 py-0.5 text-xs font-bold uppercase text-white ${
                      selectedReport.type === 'lost' ? 'bg-[#B91C1C]' : 'bg-[#047857]'
                    }`}
                  >
                    {selectedReport.type.toUpperCase()}
                  </span>
                  <span className="rounded-md bg-[#0F172A] px-2.5 py-0.5 text-xs font-bold text-white">
                    {formatScopeLabel(selectedReport.scope)}
                  </span>
                </div>
                <h3 id="item-detail-title" className="text-xl font-bold text-[#0F172A]">
                  {selectedReport.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                aria-label="Close item details"
                className="rounded-lg border border-[#64748B] bg-white p-1.5 text-[#0F172A] hover:bg-slate-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-base text-[#334155]">
              <p>{selectedReport.publicSummary}</p>

              {selectedReport.previewStatus === 'public_lost_reference' &&
                selectedReport.imagePreviewUrl && (
                  <img
                    src={selectedReport.imagePreviewUrl}
                    alt={`Reference photo of lost item: ${selectedReport.title}`}
                    className="h-48 w-full rounded-lg border border-[#CBD5E1] object-cover"
                  />
                )}

              <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-4 text-sm text-[#334155]">
                <p className="font-semibold text-[#0F172A]">
                  Hidden details locked until ownership is verified
                </p>
                <p className="mt-1">
                  To claim this item or see if it matches yours, review Matches or submit a Lost
                  report so the AI Detective can verify ownership.
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-[#CBD5E1] pt-4">
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="rounded-lg border border-[#64748B] bg-white px-4 py-2 text-sm font-semibold text-[#0F172A] hover:bg-slate-100"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const wasFound = selectedReport.type === 'found';
                  setSelectedReport(null);
                  if (wasFound) {
                    onGoToMatches();
                  } else {
                    onGoToReport('found');
                  }
                }}
                className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF]"
              >
                {selectedReport.type === 'found' ? 'Go to Matches & Claim' : 'I Found This Item'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
