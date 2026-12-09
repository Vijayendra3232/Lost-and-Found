import {
  ITEM_CATEGORIES,
  type ActiveUser,
  type AnalyzedItemResult,
  type InAppNotification,
  type ItemCategory,
  type PublicMatchDTO,
  type PublicRecoveryDTO,
  type PublicReportDTO,
  type ReportScope,
  type ReportType,
} from '../types/api';

const API_BASE = import.meta.env.VITE_API_BASE_URL?.trim() || '/api/v1';

function buildAuthHeaders(user: ActiveUser | null): Record<string, string> {
  if (!user) return {};
  if (user.authMode === 'firebase' && user.idToken) {
    return { Authorization: `Bearer ${user.idToken}` };
  }
  return {
    'x-demo-user-id': user.uid,
    'x-demo-user-name': user.name,
    'x-demo-user-email': user.email,
  };
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed with status ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

export async function fetchReports(params?: {
  type?: ReportType;
  scope?: ReportScope;
  category?: ItemCategory;
  q?: string;
}): Promise<PublicReportDTO[]> {
  const search = new URLSearchParams();
  if (params?.type) search.set('type', params.type);
  if (params?.scope) search.set('scope', params.scope);
  if (params?.category) search.set('category', params.category);
  if (params?.q) search.set('q', params.q);
  const qs = search.toString();
  const res = await fetch(`${API_BASE}/reports${qs ? `?${qs}` : ''}`);
  const data = await parseJsonOrThrow<{ reports: PublicReportDTO[] }>(res);
  return data.reports;
}

export async function fetchMatches(
  user: ActiveUser | null,
  scope?: ReportScope,
): Promise<PublicMatchDTO[]> {
  const qs = scope ? `?scope=${encodeURIComponent(scope)}` : '';
  const res = await fetch(`${API_BASE}/matches${qs}`, {
    headers: buildAuthHeaders(user),
  });
  const data = await parseJsonOrThrow<{ matches: PublicMatchDTO[] }>(res);
  return data.matches;
}

function clientFallbackAnalyze(fileName: string, description: string): AnalyzedItemResult {
  const combined = `${fileName.replace(/[-_]/g, ' ')} ${description}`.toLowerCase();
  let category: ItemCategory = 'other';
  if (/(wallet|cardholder|purse)/.test(combined)) category = 'wallet';
  else if (/(earbud|airpod|laptop|phone|macbook|charger|headphone|tablet|watch)/.test(combined))
    category = 'electronics';
  else if (/(key|keychain|fob)/.test(combined)) category = 'keys';
  else if (/(bag|backpack|sleeve|tote|satchel)/.test(combined)) category = 'bag';
  else if (/(ring|necklace|bracelet|jewelry)/.test(combined)) category = 'jewelry';
  else if (/(id|passport|license|badge|card|document)/.test(combined)) category = 'documents';
  else if (/(jacket|hoodie|coat|scarf|hat|glasses)/.test(combined)) category = 'clothing';
  else if (/(dog|cat|collar|pet)/.test(combined)) category = 'pets';

  const cleanWords = combined
    .replace(/\.[a-z0-9]{2,4}$/i, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const uniqueTags = Array.from(new Set([category, ...cleanWords])).slice(0, 6);
  const safeTitle =
    description.trim().split(/\s+/).slice(0, 5).join(' ') ||
    `${category.charAt(0).toUpperCase() + category.slice(1)} Item`;

  return {
    title: safeTitle.length >= 3 ? safeTitle : `${category} item`,
    category: ITEM_CATEGORIES.includes(category) ? category : 'other',
    publicSummary:
      description.trim() ||
      `Item photo (${fileName || 'uploaded'}) ready for public listing.`,
    publicTags: uniqueTags,
    privateTraits: [],
  };
}

export async function analyzeReportDraft(
  user: ActiveUser,
  payload: { imageFile: File | null; description: string },
): Promise<AnalyzedItemResult> {
  const form = new FormData();
  if (payload.description.trim()) {
    form.append('description', payload.description.trim());
  }
  if (payload.imageFile) {
    form.append('image', payload.imageFile);
  }

  const res = await fetch(`${API_BASE}/reports/analyze`, {
    method: 'POST',
    headers: buildAuthHeaders(user),
    body: form,
  });

  if (res.status === 404) {
    return clientFallbackAnalyze(payload.imageFile?.name || '', payload.description);
  }

  const data = await parseJsonOrThrow<{ analysis: AnalyzedItemResult }>(res);
  return data.analysis;
}

export async function createReport(
  user: ActiveUser,
  payload: {
    type: ReportType;
    scope: ReportScope;
    title: string;
    description: string;
    category: ItemCategory;
    lat: number;
    lng: number;
    zoneLabel: string;
    occurredAt?: string;
    publicTags?: string[];
    privateTraits: string[];
    imageFile: File | null;
  },
): Promise<{ report: PublicReportDTO; matches: PublicMatchDTO[] }> {
  const form = new FormData();
  form.append('type', payload.type);
  form.append('scope', payload.scope);
  if (payload.title.trim()) form.append('title', payload.title.trim());
  form.append('description', payload.description);
  form.append('category', payload.category);
  form.append('lat', String(payload.lat));
  form.append('lng', String(payload.lng));
  form.append('zoneLabel', payload.zoneLabel);
  if (payload.occurredAt) {
    form.append('occurredAt', payload.occurredAt);
  }
  if (payload.publicTags && payload.publicTags.length > 0) {
    form.append('publicTags', JSON.stringify(payload.publicTags));
  }
  if (payload.privateTraits.length > 0) {
    form.append('privateTraits', JSON.stringify(payload.privateTraits));
  }
  if (payload.imageFile) {
    form.append('image', payload.imageFile);
  }

  const res = await fetch(`${API_BASE}/reports`, {
    method: 'POST',
    headers: buildAuthHeaders(user),
    body: form,
  });
  return parseJsonOrThrow<{ report: PublicReportDTO; matches: PublicMatchDTO[] }>(res);
}

export async function startDetectiveChallenge(
  user: ActiveUser,
  matchId: string,
): Promise<PublicMatchDTO> {
  const res = await fetch(`${API_BASE}/verification/${encodeURIComponent(matchId)}/start`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(user),
    },
  });
  const data = await parseJsonOrThrow<{ match: PublicMatchDTO }>(res);
  return data.match;
}

export async function submitDetectiveAnswer(
  user: ActiveUser,
  matchId: string,
  claimantAnswers: string,
): Promise<{ match: PublicMatchDTO; recovery: PublicRecoveryDTO | null }> {
  const res = await fetch(`${API_BASE}/verification/${encodeURIComponent(matchId)}/submit`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(user),
    },
    body: JSON.stringify({ claimantAnswers }),
  });
  return parseJsonOrThrow<{ match: PublicMatchDTO; recovery: PublicRecoveryDTO | null }>(res);
}

export async function fetchRecoveries(user: ActiveUser): Promise<PublicRecoveryDTO[]> {
  const res = await fetch(`${API_BASE}/recoveries`, {
    headers: buildAuthHeaders(user),
  });
  const data = await parseJsonOrThrow<{ recoveries: PublicRecoveryDTO[] }>(res);
  return data.recoveries;
}

export async function confirmRecoveryOtp(
  user: ActiveUser,
  recoveryId: string,
  otpCode: string,
): Promise<PublicRecoveryDTO> {
  const res = await fetch(`${API_BASE}/recoveries/${encodeURIComponent(recoveryId)}/confirm`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(user),
    },
    body: JSON.stringify({ otpCode }),
  });
  const data = await parseJsonOrThrow<{ recovery: PublicRecoveryDTO }>(res);
  return data.recovery;
}

export async function fetchNotifications(user: ActiveUser): Promise<InAppNotification[]> {
  const res = await fetch(`${API_BASE}/notifications`, {
    headers: buildAuthHeaders(user),
  });
  const data = await parseJsonOrThrow<{ notifications: InAppNotification[] }>(res);
  return data.notifications;
}

export async function markNotificationRead(user: ActiveUser, id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/notifications/${encodeURIComponent(id)}/read`, {
    method: 'POST',
    headers: buildAuthHeaders(user),
  });
  await parseJsonOrThrow<{ ok: boolean }>(res);
}
