import { useEffect, useMemo, useState } from 'react';
import { Sparkles, Upload, Lock, MapPin, Clock, CheckCircle2, ArrowRight } from 'lucide-react';
import {
  ITEM_CATEGORIES,
  REPORT_SCOPES,
  type ActiveUser,
  type ItemCategory,
  type PublicMatchDTO,
  type PublicReportDTO,
  type ReportScope,
  type ReportType,
} from '../types/api';
import { analyzeReportDraft, createReport } from '../services/apiClient';
import { MapPicker } from './MapPicker';

interface ReportViewProps {
  initialType: ReportType;
  user: ActiveUser | null;
  onCreated: (report: PublicReportDTO, matches: PublicMatchDTO[]) => void;
  onOpenMatches: () => void;
}

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function ReportView({
  initialType,
  user,
  onCreated,
  onOpenMatches,
}: ReportViewProps) {
  const defaultEnd = useMemo(() => new Date(), []);
  const defaultStart = useMemo(() => new Date(Date.now() - 2 * 3600_000), []);

  const [type, setType] = useState<ReportType>(initialType);
  const [scope, setScope] = useState<ReportScope>('PUBLIC');
  const [category, setCategory] = useState<ItemCategory>('wallet');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [publicTagsText, setPublicTagsText] = useState('');
  const [privateTraitsText, setPrivateTraitsText] = useState('');

  const [timeStart, setTimeStart] = useState(() => toLocalDateTimeInput(defaultStart));
  const [timeEnd, setTimeEnd] = useState(() => toLocalDateTimeInput(defaultEnd));

  const [zoneLabel, setZoneLabel] = useState('Embarcadero Plaza');
  const [lat, setLat] = useState(37.7955);
  const [lng, setLng] = useState(-122.3937);

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [aiStatus, setAiStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<'description' | 'time' | 'zone' | null>(null);
  const [submittedResult, setSubmittedResult] = useState<{
    report: PublicReportDTO;
    matches: PublicMatchDTO[];
  } | null>(null);

  useEffect(() => {
    setType(initialType);
  }, [initialType]);

  useEffect(() => {
    if (!imageFile) {
      setImagePreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setImagePreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  const handleAutoFill = async () => {
    if (!user) {
      setError('Select an account in the header before using Gemini Auto-Fill.');
      return;
    }
    if (!imageFile && description.trim().length < 3) {
      setInvalidField('description');
      setError('Upload a photo or write a short description first so Gemini can auto-fill details.');
      return;
    }

    setAnalyzing(true);
    setError(null);
    setInvalidField(null);
    setAiStatus(null);
    try {
      const analysis = await analyzeReportDraft(user, { imageFile, description });
      setTitle(analysis.title);
      setCategory(analysis.category);
      if (!description.trim() || description.trim().length < 10) {
        setDescription(analysis.publicSummary);
      }
      if (analysis.publicTags.length > 0) {
        setPublicTagsText(analysis.publicTags.join(', '));
      }
      if (!privateTraitsText.trim() && analysis.privateTraits.length > 0) {
        setPrivateTraitsText(analysis.privateTraits.join('\n'));
      }
      setAiStatus(
        `Auto-filled title "${analysis.title}" (${analysis.category}) and ${analysis.publicTags.length} search tags.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gemini auto-fill failed');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInvalidField(null);

    if (!user) {
      setError('Select an account in the header before submitting a report.');
      return;
    }

    if (description.trim().length < 10) {
      setInvalidField('description');
      setError('Please enter at least 10 characters describing the item.');
      return;
    }

    if (zoneLabel.trim().length < 2) {
      setInvalidField('zone');
      setError('Please enter a neighborhood or campus landmark label.');
      return;
    }

    const startMs = Date.parse(timeStart);
    const endMs = Date.parse(timeEnd);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
      setInvalidField('time');
      setError('Please provide valid earliest and latest times.');
      return;
    }
    if (endMs < startMs) {
      setInvalidField('time');
      setError('Latest time must be the same as or after earliest time.');
      return;
    }

    const midpointIso = new Date(Math.round((startMs + endMs) / 2)).toISOString();

    setSubmitting(true);
    setError(null);
    try {
      const publicTags = publicTagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const privateTraits = privateTraitsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      const res = await createReport(user, {
        type,
        scope,
        title,
        description,
        category,
        lat,
        lng,
        zoneLabel,
        occurredAt: midpointIso,
        publicTags,
        privateTraits,
        imageFile,
      });

      setSubmittedResult(res);
      setTitle('');
      setDescription('');
      setPublicTagsText('');
      setPrivateTraitsText('');
      setImageFile(null);
      setAiStatus(null);
      onCreated(res.report, res.matches);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit report');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section aria-labelledby="report-heading" className="space-y-6">
      <div className="surface-card rounded-lg p-6">
        <h2 id="report-heading" className="text-xl font-bold text-[#0F172A]">
          Report a Lost or Found Item
        </h2>
        <p className="mt-1 text-base text-[#334155]">
          Follow the three steps below. Found-item photos and secret ownership details stay private
          until an owner passes verification.
        </p>
      </div>

      {error && (
        <div
          id="report-form-error"
          role="alert"
          className="rounded-lg border border-[#B91C1C] bg-white px-4 py-3 text-base font-semibold text-[#B91C1C] shadow-[0_1px_2px_#0F172A14]"
        >
          {error}
        </div>
      )}

      {submittedResult && (
        <div
          role="status"
          aria-live="polite"
          className="surface-card flex flex-wrap items-center justify-between gap-4 rounded-lg border-l-4 border-l-[#047857] p-6"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#047857]" aria-hidden="true" />
            <div>
              <p className="text-base font-bold text-[#0F172A]">
                Report submitted: &ldquo;{submittedResult.report.title}&rdquo;
              </p>
              <p className="text-sm text-[#334155]">
                {submittedResult.matches.length > 0
                  ? `AI matching found ${submittedResult.matches.length} possible match(es) right away.`
                  : 'Your report is saved and ready to match with incoming reports.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenMatches}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF]"
          >
            View Matches
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Step 1: Upload Photo & AI Auto-Fill */}
        <section aria-labelledby="step-1-heading" className="surface-card space-y-4 rounded-lg p-6">
          <div className="flex items-center gap-3 border-b border-[#CBD5E1] pb-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] text-sm font-bold text-white">
              1
            </span>
            <h3 id="step-1-heading" className="text-lg font-bold text-[#0F172A]">
              Step 1: Upload Photo &amp; AI Auto-Fill
            </h3>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-[240px] flex-1">
              <label
                htmlFor="report-image"
                className="mb-1 flex items-center gap-2 text-sm font-bold text-[#0F172A]"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                Item Photo (Optional — JPEG, PNG, or WebP)
              </label>
              <input
                id="report-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-describedby="report-image-help"
                onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                className="block w-full rounded-lg border border-[#64748B] bg-white px-3 py-2 text-base text-[#0F172A]"
              />
              <p id="report-image-help" className="mt-1 text-sm text-[#334155]">
                {type === 'found'
                  ? 'Found-item photos are sealed private and never shown publicly.'
                  : 'Lost-item photos help confirm visual matches.'}
              </p>
            </div>

            <button
              type="button"
              disabled={analyzing}
              onClick={handleAutoFill}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {analyzing ? 'Analyzing Photo…' : 'Auto-Fill Details with Gemini'}
            </button>
          </div>

          {imagePreviewUrl && (
            <div className="flex items-center gap-4 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-3">
              <img
                src={imagePreviewUrl}
                alt={`Preview of uploaded item photo: ${imageFile?.name || 'item'}`}
                className="h-20 w-20 rounded-md border border-[#CBD5E1] object-cover"
              />
              <p className="text-sm font-medium text-[#334155]">
                Selected file: <strong className="text-[#0F172A]">{imageFile?.name}</strong>
              </p>
            </div>
          )}

          <div aria-live="polite">
            {aiStatus && (
              <p className="rounded-lg border border-[#047857] bg-[#F8FAFC] px-4 py-2.5 text-sm font-semibold text-[#047857]">
                {aiStatus}
              </p>
            )}
          </div>
        </section>

        {/* Step 2: Item Details, Time & Location */}
        <section aria-labelledby="step-2-heading" className="surface-card space-y-6 rounded-lg p-6">
          <div className="flex items-center gap-3 border-b border-[#CBD5E1] pb-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] text-sm font-bold text-white">
              2
            </span>
            <h3 id="step-2-heading" className="text-lg font-bold text-[#0F172A]">
              Step 2: Item Details, Time &amp; Location
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <span
                    id="report-type-label"
                    className="mb-1.5 block text-sm font-bold text-[#0F172A]"
                  >
                    Lost or Found?
                  </span>
                  <div
                    role="group"
                    aria-labelledby="report-type-label"
                    className="grid grid-cols-2 gap-2"
                  >
                    <button
                      type="button"
                      aria-pressed={type === 'lost'}
                      onClick={() => setType('lost')}
                      className={`rounded-lg py-2 text-sm font-bold ${
                        type === 'lost'
                          ? 'bg-[#B91C1C] text-white'
                          : 'border border-[#64748B] bg-white text-[#0F172A]'
                      }`}
                    >
                      Lost
                    </button>
                    <button
                      type="button"
                      aria-pressed={type === 'found'}
                      onClick={() => setType('found')}
                      className={`rounded-lg py-2 text-sm font-bold ${
                        type === 'found'
                          ? 'bg-[#047857] text-white'
                          : 'border border-[#64748B] bg-white text-[#0F172A]'
                      }`}
                    >
                      Found
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="report-scope" className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                    Where Did This Happen?
                  </label>
                  <select
                    id="report-scope"
                    value={scope}
                    onChange={(e) => setScope(e.target.value as ReportScope)}
                    className="w-full rounded-lg border border-[#64748B] bg-white px-3 py-2 text-base text-[#0F172A]"
                  >
                    {REPORT_SCOPES.map((s) => (
                      <option key={s} value={s}>
                        {s === 'COLLEGE' ? 'My College' : 'Public City'}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="report-category"
                    className="mb-1.5 block text-sm font-bold text-[#0F172A]"
                  >
                    Category
                  </label>
                  <select
                    id="report-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ItemCategory)}
                    className="w-full rounded-lg border border-[#64748B] bg-white px-3 py-2 text-base text-[#0F172A]"
                  >
                    {ITEM_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat.charAt(0).toUpperCase() + cat.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="report-title" className="mb-1 block text-sm font-bold text-[#0F172A]">
                  Item Title
                </label>
                <input
                  id="report-title"
                  type="text"
                  maxLength={120}
                  value={title}
                  aria-describedby="report-title-help"
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Black Leather Wallet"
                  className="w-full rounded-lg border border-[#64748B] bg-white px-3 py-2 text-base text-[#0F172A]"
                />
                <p id="report-title-help" className="mt-1 text-sm text-[#334155]">
                  Optional — if left blank, Gemini generates a short title automatically.
                </p>
              </div>

              <div>
                <label
                  htmlFor="report-description"
                  className="mb-1 block text-sm font-bold text-[#0F172A]"
                >
                  Public Description
                </label>
                <textarea
                  id="report-description"
                  required
                  minLength={10}
                  maxLength={1500}
                  rows={3}
                  value={description}
                  aria-invalid={invalidField === 'description'}
                  aria-describedby="report-description-help"
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the general color, size, and where you lost or found it."
                  className="w-full rounded-lg border border-[#64748B] bg-white px-3 py-2 text-base text-[#0F172A]"
                />
                <p id="report-description-help" className="mt-1 text-sm text-[#334155]">
                  At least 10 characters. Keep secret ownership details in Step 3 below.
                </p>
              </div>

              <div>
                <label htmlFor="report-tags" className="mb-1 block text-sm font-bold text-[#0F172A]">
                  Search Keywords (Optional)
                </label>
                <input
                  id="report-tags"
                  type="text"
                  value={publicTagsText}
                  aria-describedby="report-tags-help"
                  onChange={(e) => setPublicTagsText(e.target.value)}
                  placeholder="black, leather, wallet"
                  className="w-full rounded-lg border border-[#64748B] bg-white px-3 py-2 text-base text-[#0F172A]"
                />
                <p id="report-tags-help" className="mt-1 text-sm text-[#334155]">
                  Separate tags with commas to help match similar descriptions.
                </p>
              </div>

              <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-4">
                <p className="mb-3 flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                  When Did This Happen?
                </p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="report-time-start"
                      className="mb-1 block text-sm font-semibold text-[#0F172A]"
                    >
                      Earliest Time
                    </label>
                    <input
                      id="report-time-start"
                      type="datetime-local"
                      required
                      value={timeStart}
                      aria-invalid={invalidField === 'time'}
                      aria-describedby="report-time-help"
                      onChange={(e) => setTimeStart(e.target.value)}
                      className="w-full rounded-lg border border-[#64748B] bg-white px-3 py-2 text-base text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="report-time-end"
                      className="mb-1 block text-sm font-semibold text-[#0F172A]"
                    >
                      Latest Time
                    </label>
                    <input
                      id="report-time-end"
                      type="datetime-local"
                      required
                      value={timeEnd}
                      aria-invalid={invalidField === 'time'}
                      aria-describedby="report-time-help"
                      onChange={(e) => setTimeEnd(e.target.value)}
                      className="w-full rounded-lg border border-[#64748B] bg-white px-3 py-2 text-base text-[#0F172A]"
                    />
                  </div>
                </div>
                <p id="report-time-help" className="mt-2 text-sm text-[#334155]">
                  Enter the approximate time window when the item was lost or found.
                </p>
              </div>
            </div>

            <div className="space-y-4 lg:col-span-5">
              <div>
                <label
                  htmlFor="report-zone-label"
                  className="mb-1 flex items-center gap-1.5 text-sm font-bold text-[#0F172A]"
                >
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  Area or Landmark Name
                </label>
                <input
                  id="report-zone-label"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={zoneLabel}
                  aria-invalid={invalidField === 'zone'}
                  aria-describedby="report-zone-help"
                  onChange={(e) => setZoneLabel(e.target.value)}
                  className="w-full rounded-lg border border-[#64748B] bg-white px-3 py-2 text-base text-[#0F172A]"
                />
                <p id="report-zone-help" className="mt-1 text-sm text-[#334155]">
                  Example: Main Library, Embarcadero Plaza, or Bus Terminal.
                </p>
              </div>

              <MapPicker
                mode="pick"
                lat={lat}
                lng={lng}
                onPickLocation={(nextLat, nextLng) => {
                  setLat(nextLat);
                  setLng(nextLng);
                }}
              />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="report-lat" className="mb-1 block text-sm font-semibold text-[#0F172A]">
                    Latitude
                  </label>
                  <input
                    id="report-lat"
                    type="number"
                    step="0.0001"
                    min={-90}
                    max={90}
                    value={lat}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v)) setLat(v);
                    }}
                    className="w-full rounded-lg border border-[#64748B] bg-white px-3 py-2 font-mono text-sm text-[#0F172A]"
                  />
                </div>
                <div>
                  <label htmlFor="report-lng" className="mb-1 block text-sm font-semibold text-[#0F172A]">
                    Longitude
                  </label>
                  <input
                    id="report-lng"
                    type="number"
                    step="0.0001"
                    min={-180}
                    max={180}
                    value={lng}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v)) setLng(v);
                    }}
                    className="w-full rounded-lg border border-[#64748B] bg-white px-3 py-2 font-mono text-sm text-[#0F172A]"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Step 3: Secret Detail Only You Know */}
        <section aria-labelledby="step-3-heading" className="surface-card space-y-4 rounded-lg p-6">
          <div className="flex items-center gap-3 border-b border-[#CBD5E1] pb-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] text-sm font-bold text-white">
              3
            </span>
            <h3 id="step-3-heading" className="flex items-center gap-2 text-lg font-bold text-[#0F172A]">
              <Lock className="h-5 w-5" aria-hidden="true" />
              Step 3: Secret Detail Only You Know
            </h3>
          </div>

          <div>
            <label
              htmlFor="report-private-traits"
              className="mb-1 block text-sm font-bold text-[#0F172A]"
            >
              Hidden Identifying Details (Optional, one per line)
            </label>
            <textarea
              id="report-private-traits"
              rows={3}
              value={privateTraitsText}
              aria-describedby="report-private-traits-help"
              onChange={(e) => setPrivateTraitsText(e.target.value)}
              placeholder="e.g., Gold initials A.R. stamped inside bottom corner&#10;Blue transit card inside inner pocket"
              className="w-full rounded-lg border border-[#64748B] bg-white px-3 py-2 text-base text-[#0F172A]"
            />
            <p id="report-private-traits-help" className="mt-1.5 text-sm text-[#334155]">
              Never shown publicly. Only the AI Detective uses these details to quiz whoever tries
              to claim the item.
            </p>
          </div>

          <div className="flex justify-end border-t border-[#CBD5E1] pt-4">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#1D4ED8] px-6 py-3 text-base font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60"
            >
              {submitting ? 'Submitting & Checking Matches…' : 'Submit Report & Find Matches'}
            </button>
          </div>
        </section>
      </form>
    </section>
  );
}
