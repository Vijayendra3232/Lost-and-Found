import { randomUUID } from 'node:crypto';
import type { IRepository } from './repositories/repository.js';
import type { IGeminiService } from './services/geminiService.js';
import { buildCandidateMatches } from './services/matchingEngine.js';
import type { ItemReport } from './types/domain.js';

/**
 * Seeds 4 realistic demo reports (2 COLLEGE, 2 PUBLIC) on startup if store is empty.
 */
export async function seedIfEmpty(repo: IRepository, gemini: IGeminiService): Promise<void> {
  const existing = await repo.listReports();
  if (existing.length > 0) return;

  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600_000).toISOString();

  const seedSpecs: Array<Omit<ItemReport, 'embedding'>> = [
    // 2 PUBLIC reports
    {
      id: '11111111-1111-4111-8111-111111111101',
      type: 'lost',
      scope: 'PUBLIC',
      reporterId: 'demo-owner-alex',
      reporterName: 'Alex Rivera (Owner)',
      title: 'Black Leather Bi-fold Wallet',
      description:
        'Lost a slim black pebbled leather wallet near the Embarcadero Ferry Building plaza after lunch.',
      publicSummary: 'Slim black pebbled leather bi-fold wallet lost near Embarcadero Plaza.',
      category: 'wallet',
      publicTags: ['black', 'leather', 'bifold', 'wallet'],
      privateTraits: [
        'Gold foil initials A.R. stamped inside bottom right corner',
        'Blue transit smartcard and yellow coffee punch card inside inner slot',
      ],
      location: { lat: 37.7955, lng: -122.3937, zoneLabel: 'Embarcadero Plaza' },
      occurredAt: hoursAgo(18),
      rawImageRef: null,
      imageMimeType: null,
      status: 'OPEN',
      createdAt: hoursAgo(17),
    },
    {
      id: '11111111-1111-4111-8111-111111111102',
      type: 'found',
      scope: 'PUBLIC',
      reporterId: 'demo-finder-sam',
      reporterName: 'Sam Chen (Finder)',
      title: 'Dark Pebbled Leather Wallet Found Near Pier',
      description:
        'Picked up a black leather bi-fold wallet on a bench outside the ferry terminal entrance.',
      publicSummary: 'Black pebbled leather bi-fold wallet found outside Ferry Terminal.',
      category: 'wallet',
      publicTags: ['black', 'leather', 'wallet', 'bifold'],
      privateTraits: [
        'Gold foil initials A.R. inside the bottom right flap',
        'Contains a blue transit smartcard and a yellow coffee loyalty card',
      ],
      location: { lat: 37.7962, lng: -122.3941, zoneLabel: 'Ferry Terminal North' },
      occurredAt: hoursAgo(14),
      rawImageRef: null,
      imageMimeType: null,
      status: 'OPEN',
      createdAt: hoursAgo(13),
    },
    // 2 COLLEGE reports
    {
      id: '22222222-2222-4222-8222-222222222201',
      type: 'lost',
      scope: 'COLLEGE',
      reporterId: 'demo-owner-alex',
      reporterName: 'Alex Rivera (Owner)',
      title: 'Matte Silver Wireless Earbuds Case',
      description:
        'Left my wireless earbuds charging case on the 2nd floor quiet study table in Main Campus Library.',
      publicSummary: 'Wireless earbuds charging case lost at Main Campus Library.',
      category: 'electronics',
      publicTags: ['earbuds', 'wireless', 'case', 'silver', 'library'],
      privateTraits: [
        'Tiny holographic star sticker next to the USB-C charging port',
        'Diagonal scuff mark across the rear metal hinge',
      ],
      location: { lat: 37.8719, lng: -122.2585, zoneLabel: 'Main Campus Library' },
      occurredAt: hoursAgo(9),
      rawImageRef: null,
      imageMimeType: null,
      status: 'OPEN',
      createdAt: hoursAgo(8),
    },
    {
      id: '22222222-2222-4222-8222-222222222202',
      type: 'found',
      scope: 'COLLEGE',
      reporterId: 'demo-finder-sam',
      reporterName: 'Sam Chen (Finder)',
      title: 'Wireless Earbuds Charging Case Found in Library',
      description:
        'Turned in a silver/white wireless earbuds charging case found near Main Campus Library reading desk.',
      publicSummary: 'Wireless earbuds charging case found in Main Campus Library reading area.',
      category: 'electronics',
      publicTags: ['earbuds', 'wireless', 'case', 'silver', 'library'],
      privateTraits: [
        'Holographic star sticker beside the bottom USB-C port',
        'Visible diagonal scuff mark on the rear hinge',
      ],
      location: { lat: 37.8721, lng: -122.2589, zoneLabel: 'Library Quiet Wing' },
      occurredAt: hoursAgo(6),
      rawImageRef: null,
      imageMimeType: null,
      status: 'OPEN',
      createdAt: hoursAgo(5),
    },
  ];

  const created: ItemReport[] = [];
  for (const spec of seedSpecs) {
    const embeddingText = `${spec.category}: ${spec.title} | ${spec.publicSummary} | ${spec.description} | tags: ${spec.publicTags.join(', ')}`;
    const embedding = await gemini.generateEmbedding(embeddingText);
    const full: ItemReport = { ...spec, embedding };
    await repo.createReport(full);
    created.push(full);
  }

  const lostReports = created.filter((r) => r.type === 'lost');
  const foundReports = created.filter((r) => r.type === 'found');
  const createdAt = new Date().toISOString();

  for (const lost of lostReports) {
    const matches = buildCandidateMatches(lost, foundReports);
    for (const m of matches) {
      const saved = await repo.upsertMatch(m);
      await repo.createNotification({
        id: randomUUID(),
        userId: lost.reporterId,
        title: `New ${Math.round(saved.score)}% Match Candidate`,
        message: `Your ${saved.scope} lost report "${lost.title}" matched a found item.`,
        kind: 'MATCH_FOUND',
        relatedId: saved.id,
        read: false,
        createdAt,
      });
    }
  }
}
