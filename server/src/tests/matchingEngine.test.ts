import { describe, expect, it } from 'vitest';
import {
  BASE_MATCH_WEIGHTS,
  buildCandidateMatches,
  computeGeoScore,
  computeTemporalPlausibility,
  cosineSimilarity,
  haversineKm,
  scoreMatchPair,
} from '../services/matchingEngine.js';
import type { ItemReport } from '../types/domain.js';

function makeReport(overrides: Partial<ItemReport>): ItemReport {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    type: 'lost',
    scope: 'PUBLIC',
    reporterId: 'user-1',
    reporterName: 'User One',
    title: 'Black Leather Wallet',
    description: 'Lost black leather bifold wallet',
    publicSummary: 'Black leather bifold wallet',
    category: 'wallet',
    publicTags: ['black', 'leather', 'wallet'],
    privateTraits: ['Initials A.B. inside'],
    location: { lat: 37.7955, lng: -122.3937, zoneLabel: 'Embarcadero' },
    occurredAt: '2026-12-08T10:00:00.000Z',
    rawImageRef: null,
    imageMimeType: null,
    embedding: [0.8, 0.6, 0.0],
    status: 'OPEN',
    createdAt: '2026-12-08T10:05:00.000Z',
    ...overrides,
  };
}

describe('Matching Engine — Scope Isolation, 0-100 Scoring & Dynamic Re-weighting', () => {
  it('base weights sum to 1.0 (55% semantic, 30% geo, 15% temporal)', () => {
    const sum =
      BASE_MATCH_WEIGHTS.semantic +
      BASE_MATCH_WEIGHTS.geo +
      BASE_MATCH_WEIGHTS.temporal;
    expect(sum).toBeCloseTo(1.0, 6);
  });

  it('computes cosineSimilarity accurately and handles invalid/zero vectors', () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1, 5);
    expect(cosineSimilarity([1, 0, 0], [0, 1, 0])).toBeCloseTo(0, 5);
    expect(cosineSimilarity([1, 0], [-1, 0])).toBe(0);
    expect(cosineSimilarity([1, 2], [1])).toBe(0);
    expect(cosineSimilarity([], [])).toBe(0);
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0);
    expect(cosineSimilarity([Number.NaN, 1], [1, 1])).toBe(0);
  });

  it('computes asymmetric temporal plausibility with 12h grace window', () => {
    const lost = '2026-12-08T12:00:00.000Z';
    const foundAfter = '2026-12-08T16:00:00.000Z';
    const foundWithin12hGrace = '2026-12-08T04:00:00.000Z'; // -8h
    const foundBeyond12hGrace = '2026-12-06T12:00:00.000Z'; // -48h

    expect(computeTemporalPlausibility(lost, foundAfter)).toBeGreaterThan(0.95);
    expect(computeTemporalPlausibility(lost, foundWithin12hGrace)).toBe(0.85);
    expect(computeTemporalPlausibility(lost, foundBeyond12hGrace)).toBeLessThan(0.2);
    expect(computeTemporalPlausibility('invalid', foundAfter)).toBe(0.5);
  });

  it('dynamically re-weights when location or embedding is missing', () => {
    const lostNoLoc = makeReport({
      id: 'lost-noloc',
      location: null,
      embedding: [1, 0, 0],
    });
    const foundNoLoc = makeReport({
      id: 'found-noloc',
      type: 'found',
      location: null,
      occurredAt: '2026-12-08T12:00:00.000Z',
      embedding: [1, 0, 0],
    });

    const noLocResult = scoreMatchPair(lostNoLoc, foundNoLoc);
    expect(noLocResult.breakdown.weightsUsed.geo).toBe(0);
    expect(noLocResult.breakdown.weightsUsed.semantic).toBeCloseTo(0.55 / 0.7, 3);
    expect(noLocResult.breakdown.weightsUsed.temporal).toBeCloseTo(0.15 / 0.7, 3);
    expect(noLocResult.score).toBeGreaterThan(95);

    const lostNoEmbed = makeReport({
      id: 'lost-noemb',
      embedding: null,
    });
    const foundNoEmbed = makeReport({
      id: 'found-noemb',
      type: 'found',
      embedding: null,
      location: { lat: 37.7956, lng: -122.3938, zoneLabel: 'Embarcadero' },
      occurredAt: '2026-12-08T11:00:00.000Z',
    });

    const noEmbedResult = scoreMatchPair(lostNoEmbed, foundNoEmbed);
    expect(noEmbedResult.breakdown.weightsUsed.semantic).toBe(0);
    expect(noEmbedResult.breakdown.weightsUsed.geo).toBeCloseTo(0.3 / 0.45, 3);
    expect(noEmbedResult.breakdown.weightsUsed.temporal).toBeCloseTo(0.15 / 0.45, 3);
    expect(noEmbedResult.score).toBeGreaterThan(95);
  });

  it('filters opposite-type OPEN reports strictly by scope (COLLEGE vs PUBLIC)', () => {
    const collegeLost = makeReport({
      id: 'lost-col',
      type: 'lost',
      scope: 'COLLEGE',
      embedding: [0.95, 0.05, 0],
    });
    const collegeFoundOpen = makeReport({
      id: 'found-col-open',
      type: 'found',
      scope: 'COLLEGE',
      status: 'OPEN',
      embedding: [0.95, 0.05, 0],
    });
    const publicFoundOpen = makeReport({
      id: 'found-pub-open',
      type: 'found',
      scope: 'PUBLIC',
      status: 'OPEN',
      embedding: [0.95, 0.05, 0],
    });
    const collegeFoundResolved = makeReport({
      id: 'found-col-resolved',
      type: 'found',
      scope: 'COLLEGE',
      status: 'RESOLVED',
      embedding: [0.95, 0.05, 0],
    });

    const matches = buildCandidateMatches(
      collegeLost,
      [publicFoundOpen, collegeFoundResolved, collegeFoundOpen],
      45,
    );
    expect(matches).toHaveLength(1);
    expect(matches[0].foundReportId).toBe('found-col-open');
    expect(matches[0].scope).toBe('COLLEGE');
    expect(matches[0].score).toBeGreaterThan(90);
    expect(haversineKm(37.7955, -122.3937, 37.7955, -122.3937)).toBe(0);
    expect(computeGeoScore(0)).toBe(1);
  });
});
