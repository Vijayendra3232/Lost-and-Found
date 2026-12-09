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
      setError('Select an Active Account in the header before using Gemini Auto-Fill.');
      return;
    }
    if (!imageFile && description.trim().length < 3) {
      setError('Upload a photo or enter a brief description first to Auto-Fill with Gemini.');
      return;
    }

    setAnalyzing(true);
    setError(null);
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
        `Gemini analyzed your input: suggested "${analysis.title}" (${analysis.category}) with ${analysis.publicTags.length} public tags.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gemini auto-fill failed');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setError('Select an Active Account in the header before submitting a report.');
      return;
    }

    const startMs = Date.parse(timeStart);
    const endMs = Date.parse(timeEnd);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
      setError('Please provide valid start and end timestamps.');
      return;
    }
    if (endMs < startMs) {
      setError('Time window end must be after or equal to start time.');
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
      <div className="rounded-lg border-2 border-[#0F172A] bg-white p-5">
        <h2 id="report-heading" className="text-xl font-bold text-[#0F172A]">
          Report a Lost or Found Item
        </h2>
        <p className="mt-1 text-sm text-slate-700">
          Submit item details, time window, and location pin. Confidential traits and found-item
          photos stay hidden from the public feed and are only evaluated by the Detective Agent.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border-2 border-red-800 bg-red-50 px-4 py-3 text-sm font-bold text-red-950"
        >
          {error}
        </div>
      )}

      {submittedResult && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-4 rounded-lg border-2 border-emerald-800 bg-emerald-50 p-4 text-emerald-950"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-800" aria-hidden="true" />
            <div>
              <p className="text-sm font-bold">
                Submitted &ldquo;{submittedResult.report.title}&rdquo; in {submittedResult.report.scope}{' '}
                scope.
              </p>
              <p className="text-xs font-medium">
                {submittedResult.matches.length > 0
                  ? `Autonomous matching engine discovered ${submittedResult.matches.length} candidate match(es).`
                  : 'Semantic embedding generated once and stored for future matches.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenMatches}
            className="inline-flex items-center gap-1.5 rounded-md border-2 border-[#0F172A] bg-[#0F172A] px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
          >
            View Matches &amp; Timeline
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Photo + Gemini Auto-Fill + Core Details */}
        <div className="space-y-5 rounded-lg border-2 border-[#0F172A] bg-white p-5 lg:col-span-7">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <span
                id="report-type-label"
                className="mb-1.5 block text-xs font-bold uppercase text-[#0F172A]"
              >
                Report Type
              </span>
              <div
                role="group"
                aria-labelledby="report-type-label"
                className="grid grid-cols-2 rounded-md border-2 border-[#0F172A] p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={type === 'lost'}
                  onClick={() => setType('lost')}
                  className={`rounded py-1.5 text-sm font-bold ${
                    type === 'lost' ? 'bg-red-800 text-white' : 'bg-white text-[#0F172A]'
                  }`}
                >
                  Lost
                </button>
                <button
                  type="button"
                  aria-pressed={type === 'found'}
                  onClick={() => setType('found')}
                  className={`rounded py-1.5 text-sm font-bold ${
                    type === 'found' ? 'bg-emerald-800 text-white' : 'bg-white text-[#0F172A]'
                  }`}
                >
                  Found
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="report-scope"
                className="mb-1.5 block text-xs font-bold uppercase text-[#0F172A]"
              >
                Scope
              </label>
              <select
                id="report-scope"
                value={scope}
                onChange={(e) => setScope(e.target.value as ReportScope)}
                className="w-full rounded-md border-2 border-slate-400 bg-white px-3 py-2 text-sm font-semibold text-[#0F172A]"
              >
                {REPORT_SCOPES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="report-category"
                className="mb-1.5 block text-xs font-bold uppercase text-[#0F172A]"
              >
                Category
              </label>
              <select
                id="report-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ItemCategory)}
                className="w-full rounded-md border-2 border-slate-400 bg-white px-3 py-2 text-sm font-semibold text-[#0F172A]"
              >
                {ITEM_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat.charAt(0).toUpperCase() + cat.slice(1)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Photo Upload + Auto-Fill with Gemini */}
          <fieldset className="space-y-3 rounded-md border-2 border-slate-300 bg-slate-50 p-4">
            <legend className="px-1 text-xs font-bold uppercase text-[#0F172A]">
              Photo Upload &amp; AI Intake
            </legend>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <label
                  htmlFor="report-image"
                  className="mb-1 flex items-center gap-1.5 text-sm font-bold text-[#0F172A]"
                >
                  <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Item Photo (JPEG, PNG, or WebP)
                </label>
                <input
                  id="report-image"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                  className="block w-full rounded-md border-2 border-slate-400 bg-white px-3 py-1.5 text-sm text-[#0F172A]"
                />
              </div>

              <button
                type="button"
                disabled={analyzing}
                onClick={handleAutoFill}
                className="mt-5 inline-flex items-center gap-2 rounded-md border-2 border-[#0F172A] bg-[#0F172A] px-4 py-2 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {analyzing ? 'Analyzing with Gemini…' : 'Auto-Fill with Gemini'}
              </button>
            </div>

            {imagePreviewUrl && (
              <div className="flex items-center gap-3 pt-1">
                <img
                  src={imagePreviewUrl}
                  alt="Preview of uploaded item photo"
                  className="h-20 w-20 rounded border-2 border-[#0F172A] object-cover"
                />
                <p className="text-xs font-medium text-slate-700">
                  {imageFile?.name} —{' '}
                  {type === 'found'
                    ? 'Will be sealed private until ownership verification passes.'
                    : 'Will be displayed as an owner reference photo.'}
                </p>
              </div>
            )}

            <div aria-live="polite">
              {aiStatus && (
                <p className="rounded border border-emerald-800 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-950">
                  {aiStatus}
                </p>
              )}
            </div>
          </fieldset>

          <div>
            <label htmlFor="report-title" className="mb-1 block text-sm font-bold text-[#0F172A]">
              Item Title (optional — Gemini infers if blank)
            </label>
            <input
              id="report-title"
              type="text"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Black Leather Bi-fold Wallet"
              className="w-full rounded-md border-2 border-slate-400 bg-white px-3 py-2 text-sm text-[#0F172A]"
            />
          </div>

          <div>
            <label
              htmlFor="report-description"
              className="mb-1 block text-sm font-bold text-[#0F172A]"
            >
              Public Description (min 10 characters)
            </label>
            <textarea
              id="report-description"
              required
              minLength={10}
              maxLength={1500}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe general appearance and surroundings. Keep secret ownership identifiers in the private trait field below."
              className="w-full rounded-md border-2 border-slate-400 bg-white px-3 py-2 text-sm text-[#0F172A]"
            />
          </div>

          <div>
            <label htmlFor="report-tags" className="mb-1 block text-sm font-bold text-[#0F172A]">
              Public Tags (optional, comma-separated)
            </label>
            <input
              id="report-tags"
              type="text"
              value={publicTagsText}
              onChange={(e) => setPublicTagsText(e.target.value)}
              placeholder="black, leather, wallet"
              className="w-full rounded-md border-2 border-slate-400 bg-white px-3 py-2 text-sm text-[#0F172A]"
            />
          </div>

          {/* Time Range Inputs */}
          <fieldset className="space-y-3 rounded-md border-2 border-slate-300 bg-slate-50 p-4">
            <legend className="flex items-center gap-1.5 px-1 text-xs font-bold uppercase text-[#0F172A]">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Time Range Window
            </legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="report-time-start"
                  className="mb-1 block text-xs font-bold text-[#0F172A]"
                >
                  Earliest Time
                </label>
                <input
                  id="report-time-start"
                  type="datetime-local"
                  required
                  value={timeStart}
                  onChange={(e) => setTimeStart(e.target.value)}
                  className="w-full rounded-md border-2 border-slate-400 bg-white px-3 py-1.5 text-sm text-[#0F172A]"
                />
              </div>
              <div>
                <label
                  htmlFor="report-time-end"
                  className="mb-1 block text-xs font-bold text-[#0F172A]"
                >
                  Latest Time
                </label>
                <input
                  id="report-time-end"
                  type="datetime-local"
                  required
                  value={timeEnd}
                  onChange={(e) => setTimeEnd(e.target.value)}
                  className="w-full rounded-md border-2 border-slate-400 bg-white px-3 py-1.5 text-sm text-[#0F172A]"
                />
              </div>
            </div>
          </fieldset>

          {/* Optional Private Trait Field */}
          <div>
            <label
              htmlFor="report-private-traits"
              className="mb-1 flex items-center gap-1.5 text-sm font-bold text-[#0F172A]"
            >
              <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
              Optional Private Traits (Confidential — Never Shown Publicly, 1 per line)
            </label>
            <textarea
              id="report-private-traits"
              rows={3}
              value={privateTraitsText}
              onChange={(e) => setPrivateTraitsText(e.target.value)}
              placeholder="e.g., Gold initials A.R. stamped inside bottom corner&#10;Blue transit card in inner sleeve"
              className="w-full rounded-md border-2 border-slate-400 bg-white px-3 py-2 text-sm text-[#0F172A]"
            />
          </div>
        </div>

        {/* Right Column: Google Maps Pin-Picker + Submit */}
        <div className="flex flex-col justify-between space-y-5 rounded-lg border-2 border-[#0F172A] bg-white p-5 lg:col-span-5">
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-300 pb-3">
              <MapPin className="h-5 w-5 text-[#0F172A]" aria-hidden="true" />
              <h3 className="text-base font-bold text-[#0F172A]">Location Pin-Picker</h3>
            </div>

            <div>
              <label
                htmlFor="report-zone-label"
                className="mb-1 block text-sm font-bold text-[#0F172A]"
              >
                Neighborhood / Campus Landmark Label
              </label>
              <input
                id="report-zone-label"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={zoneLabel}
                onChange={(e) => setZoneLabel(e.target.value)}
                className="w-full rounded-md border-2 border-slate-400 bg-white px-3 py-2 text-sm text-[#0F172A]"
              />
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
                <label htmlFor="report-lat" className="mb-1 block text-xs font-bold text-[#0F172A]">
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
                  className="w-full rounded-md border-2 border-slate-400 bg-white px-3 py-1.5 font-mono text-sm text-[#0F172A]"
                />
              </div>
              <div>
                <label htmlFor="report-lng" className="mb-1 block text-xs font-bold text-[#0F172A]">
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
                  className="w-full rounded-md border-2 border-slate-400 bg-white px-3 py-1.5 font-mono text-sm text-[#0F172A]"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-slate-300 pt-4">
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-md border-2 border-[#0F172A] bg-[#0F172A] px-5 py-3 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {submitting ? 'Analyzing, Embedding & Matching…' : 'Submit Report & Run Matching'}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
