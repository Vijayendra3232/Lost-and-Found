import { randomUUID } from 'node:crypto';
import type { ItemReport, MatchRecord, ScoreBreakdown } from '../types/domain.js';

export const BASE_MATCH_WEIGHTS = {
  semantic: 0.55,
  geo: 0.3,
  temporal: 0.15,
} as const;

export const DEFAULT_MATCH_THRESHOLD = 45; // 0-100 scale
export const FOUND_BEFORE_LOST_GRACE_HOURS = 12;

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) {
    return 0;
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i += 1) {
    const va = a[i];
    const vb = b[i];
    if (!Number.isFinite(va) || !Number.isFinite(vb)) {
      return 0;
    }
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }

  if (normA === 0 || normB === 0) {
    return 0;
  }

  const raw = dot / (Math.sqrt(normA) * Math.sqrt(normB));
  return Math.max(0, Math.min(1, raw));
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function computeGeoScore(distanceKm: number): number {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return 0;
  if (distanceKm <= 0.3) return 1;
  return Number(Math.exp(-distanceKm / 7.2).toFixed(4));
}

/**
 * Asymmetric time plausibility:
 * - Found after lost (diffHours >= 0): high plausibility decaying gradually over 14+ days.
 * - Found before lost within 12h grace window (-12 <= diffHours < 0): mild reduction (0.85).
 * - Found before lost beyond 12h grace window (diffHours < -12): penalized sharply.
 */
export function computeTemporalPlausibility(lostIso: string, foundIso: string): number {
  const lostMs = Date.parse(lostIso);
  const foundMs = Date.parse(foundIso);
  if (!Number.isFinite(lostMs) || !Number.isFinite(foundMs)) return 0.5;

  const diffHours = (foundMs - lostMs) / (1000 * 60 * 60);

  if (diffHours < -FOUND_BEFORE_LOST_GRACE_HOURS) {
    const excessHours = Math.abs(diffHours + FOUND_BEFORE_LOST_GRACE_HOURS);
    return Number(Math.max(0.05, 0.35 * Math.exp(-excessHours / 18)).toFixed(4));
  }

  if (diffHours < 0) {
    return 0.85;
  }

  const daysAfter = diffHours / 24;
  return Number(Math.max(0.15, Math.exp(-daysAfter / 14)).toFixed(4));
}

/**
 * Scores a (lost, found) pair on a 0–100 scale using:
 * - Cosine similarity (55%)
 * - Haversine location proximity (30%)
 * - Asymmetric time plausibility (15%)
 * Dynamically re-weights active components if embedding or location is missing.
 */
export function scoreMatchPair(
  lost: ItemReport,
  found: ItemReport,
): { score: number; breakdown: ScoreBreakdown } {
  const hasEmbedding =
    Array.isArray(lost.embedding) &&
    Array.isArray(found.embedding) &&
    lost.embedding.length > 0 &&
    found.embedding.length > 0 &&
    lost.embedding.length === found.embedding.length;

  const hasLocation = Boolean(lost.location && found.location);

  const rawSemantic = hasEmbedding
    ? cosineSimilarity(lost.embedding!, found.embedding!)
    : 0;

  const rawGeo =
    hasLocation && lost.location && found.location
      ? computeGeoScore(
          haversineKm(
            lost.location.lat,
            lost.location.lng,
            found.location.lat,
            found.location.lng,
          ),
        )
      : 0;

  const rawTemporal = computeTemporalPlausibility(lost.occurredAt, found.occurredAt);

  const activeSemantic = hasEmbedding ? BASE_MATCH_WEIGHTS.semantic : 0;
  const activeGeo = hasLocation ? BASE_MATCH_WEIGHTS.geo : 0;
  const activeTemporal = BASE_MATCH_WEIGHTS.temporal;
  const weightSum = activeSemantic + activeGeo + activeTemporal;

  const wSemantic = Number((activeSemantic / weightSum).toFixed(4));
  const wGeo = Number((activeGeo / weightSum).toFixed(4));
  const wTemporal = Number((activeTemporal / weightSum).toFixed(4));

  const weightedUnit =
    rawSemantic * wSemantic + rawGeo * wGeo + rawTemporal * wTemporal;
  const score = Number((Math.max(0, Math.min(1, weightedUnit)) * 100).toFixed(2));

  return {
    score,
    breakdown: {
      semantic: Number((rawSemantic * 100).toFixed(2)),
      geo: Number((rawGeo * 100).toFixed(2)),
      temporal: Number((rawTemporal * 100).toFixed(2)),
      weightsUsed: {
        semantic: wSemantic,
        geo: wGeo,
        temporal: wTemporal,
      },
    },
  };
}

/**
 * Filters opposite-type OPEN reports in the same scope (COLLEGE / PUBLIC)
 * and builds candidate matches scoring >= threshold (0-100).
 */
export function buildCandidateMatches(
  target: ItemReport,
  candidates: readonly ItemReport[],
  threshold = DEFAULT_MATCH_THRESHOLD,
): MatchRecord[] {
  if (target.status !== 'OPEN') return [];

  const now = new Date().toISOString();
  const results: MatchRecord[] = [];

  for (const candidate of candidates) {
    if (candidate.status !== 'OPEN') continue;
    if (candidate.type === target.type) continue;
    if (candidate.scope !== target.scope) continue;

    const lost = target.type === 'lost' ? target : candidate;
    const found = target.type === 'found' ? target : candidate;

    const { score, breakdown } = scoreMatchPair(lost, found);
    if (score >= threshold) {
      results.push({
        id: randomUUID(),
        scope: target.scope,
        lostReportId: lost.id,
        foundReportId: found.id,
        score,
        scoreBreakdown: breakdown,
        status: 'PENDING',
        attemptCount: 0,
        challengeQuestions: [],
        claimantId: null,
        claimantResponse: null,
        verificationVerdict: null,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  return results.sort((a, b) => b.score - a.score);
}
