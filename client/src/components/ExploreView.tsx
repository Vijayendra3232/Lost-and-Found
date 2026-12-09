import { Search, MapPin, EyeOff, Lock, Clock } from 'lucide-react';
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
}: ExploreViewProps) {
  const scopeOptions: Array<{ value: ReportScope | 'all'; label: string }> = [
    { value: 'all', label: 'All Scopes' },
    { value: 'COLLEGE', label: 'College' },
    { value: 'PUBLIC', label: 'Public' },
  ];

  return (
    <section aria-labelledby="explore-heading" className="space-y-6">
      <div className="rounded-lg border-2 border-[#0F172A] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-300 pb-4">
          <div>
            <h2 id="explore-heading" className="text-xl font-bold text-[#0F172A]">
              Explore Lost &amp; Found Reports
            </h2>
            <p className="mt-1 text-sm text-slate-700">
              Privacy-safe public feed. Confidential verification traits and unverified found-item
              photos are strictly withheld.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onGoToReport('lost')}
              className="rounded-md border-2 border-red-800 bg-red-800 px-3.5 py-2 text-sm font-bold text-white hover:bg-red-900"
            >
              + Report Lost
            </button>
            <button
              type="button"
              onClick={() => onGoToReport('found')}
              className="rounded-md border-2 border-emerald-800 bg-emerald-800 px-3.5 py-2 text-sm font-bold text-white hover:bg-emerald-900"
            >
              + Report Found
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span
              id="scope-toggle-label"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#0F172A]"
            >
              Scope Toggle (College / Public)
            </span>
            <div
              role="group"
              aria-labelledby="scope-toggle-label"
              className="inline-flex rounded-md border-2 border-[#0F172A] bg-white p-0.5"
            >
              {scopeOptions.map((opt) => {
                const active = filterScope === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeScope(opt.value)}
                    className={`rounded px-3.5 py-1.5 text-sm font-bold transition-colors ${
                      active
                        ? 'bg-[#0F172A] text-white'
                        : 'bg-white text-[#0F172A] hover:bg-slate-100'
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
            className="flex flex-wrap items-end gap-3"
          >
            <div>
              <label htmlFor="explore-type" className="mb-1 block text-xs font-bold text-[#0F172A]">
                Report Type
              </label>
              <select
                id="explore-type"
                value={filterType}
                onChange={(e) => onChangeType(e.target.value as ReportType | 'all')}
                className="rounded-md border-2 border-slate-400 bg-white px-3 py-1.5 text-sm font-medium text-[#0F172A]"
              >
                <option value="all">All Reports</option>
                <option value="lost">Lost Only</option>
                <option value="found">Found Only</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="explore-category"
                className="mb-1 block text-xs font-bold text-[#0F172A]"
              >
                Category
              </label>
              <select
                id="explore-category"
                value={filterCategory}
                onChange={(e) => onChangeCategory(e.target.value as ItemCategory | 'all')}
                className="rounded-md border-2 border-slate-400 bg-white px-3 py-1.5 text-sm font-medium text-[#0F172A]"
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
                className="mb-1 block text-xs font-bold text-[#0F172A]"
              >
                Keyword Search
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="explore-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onChangeSearchQuery(e.target.value)}
                  placeholder="Wallet, earbuds, tag…"
                  className="w-48 rounded-md border-2 border-slate-400 bg-white px-3 py-1.5 text-sm text-[#0F172A] sm:w-56"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-md border-2 border-[#0F172A] bg-[#0F172A] px-3.5 py-1.5 text-sm font-bold text-white hover:bg-slate-800"
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                  Apply
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {loading ? (
        <div
          aria-live="polite"
          className="rounded-lg border-2 border-slate-300 bg-white p-6 text-sm font-semibold text-[#0F172A]"
        >
          Loading privacy-safe reports…
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-lg border-2 border-slate-300 bg-white p-6 text-sm font-medium text-slate-700">
          No reports match your current scope or filter criteria.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {reports.map((rep) => (
            <article
              key={rep.id}
              className="flex flex-col justify-between rounded-lg border-2 border-[#0F172A] bg-white p-5"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded px-2.5 py-0.5 text-xs font-bold uppercase text-white ${
                        rep.type === 'lost' ? 'bg-red-800' : 'bg-emerald-800'
                      }`}
                    >
                      {rep.type}
                    </span>
                    <span className="rounded bg-[#0F172A] px-2.5 py-0.5 text-xs font-bold text-white">
                      {rep.scope}
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 text-xs font-bold ${
                        rep.status === 'RESOLVED'
                          ? 'border-emerald-800 bg-emerald-100 text-emerald-950'
                          : rep.status === 'MATCHED'
                            ? 'border-amber-800 bg-amber-100 text-amber-950'
                            : 'border-slate-400 bg-slate-100 text-[#0F172A]'
                      }`}
                    >
                      {rep.status}
                    </span>
                  </div>
                  <span className="rounded border border-slate-400 bg-slate-50 px-2 py-0.5 text-xs font-semibold capitalize text-[#0F172A]">
                    {rep.category}
                  </span>
                </div>

                <div>
                  <h3 className="text-base font-bold text-[#0F172A]">{rep.title}</h3>
                  <p className="mt-1 text-sm text-slate-700">{rep.publicSummary}</p>
                </div>

                {rep.previewStatus === 'hidden_until_verified' && (
                  <div className="flex items-center gap-2 rounded-md border-2 border-slate-400 bg-slate-100 p-3 text-xs font-bold text-[#0F172A]">
                    <EyeOff className="h-4 w-4 shrink-0 text-[#0F172A]" aria-hidden="true" />
                    <span>Found-item photo hidden until ownership verification succeeds</span>
                  </div>
                )}

                {rep.previewStatus === 'public_lost_reference' && rep.imagePreviewUrl && (
                  <img
                    src={rep.imagePreviewUrl}
                    alt={`Owner reference photo for lost item: ${rep.title}`}
                    className="h-40 w-full rounded-md border border-slate-400 object-cover"
                  />
                )}

                {rep.publicTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {rep.publicTags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-[#0F172A]"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-4 space-y-1.5 border-t border-slate-300 pt-3 text-xs text-slate-700">
                <p className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                  <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {rep.approximateLocation
                    ? `${rep.approximateLocation.zoneLabel} (~${rep.approximateLocation.radiusMeters}m zone)`
                    : 'Approximate zone omitted'}
                </p>
                <p className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Occurred: {formatShortDate(rep.occurredAt)}</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Reporter: {rep.reporterName} • Private traits withheld
                  </span>
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
