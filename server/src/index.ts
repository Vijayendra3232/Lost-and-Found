import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { loadConfig } from './config/env.js';
import { SqliteRepository } from './repositories/sqliteRepository.js';
import { FirestoreRepository } from './repositories/firestoreRepository.js';
import type { IRepository } from './repositories/repository.js';
import { GeminiService } from './services/geminiService.js';
import { StorageService, type StorageBucketLike } from './services/storageService.js';
import { createApp } from './app.js';
import { seedIfEmpty } from './seed.js';

async function main(): Promise<void> {
  const config = loadConfig();

  let firebaseAuth: Auth | null = null;
  let firebaseBucket: StorageBucketLike | null = null;
  let repo: IRepository;

  const hasFirebaseCreds = Boolean(
    config.firebaseProjectId && config.firebaseClientEmail && config.firebasePrivateKey,
  );

  if (hasFirebaseCreds) {
    const firebaseApp =
      getApps().length > 0
        ? getApps()[0]
        : initializeApp({
            credential: cert({
              projectId: config.firebaseProjectId!,
              clientEmail: config.firebaseClientEmail!,
              privateKey: config.firebasePrivateKey!,
            }),
            storageBucket: config.firebaseStorageBucket ?? undefined,
          });

    firebaseAuth = getAuth(firebaseApp);
    if (config.firebaseStorageBucket) {
      firebaseBucket = getStorage(firebaseApp).bucket(config.firebaseStorageBucket);
    }

    if (config.persistenceBackend === 'firestore') {
      repo = new FirestoreRepository(getFirestore(firebaseApp));
    } else {
      repo = new SqliteRepository(config.databasePath);
    }
  } else {
    repo = new SqliteRepository(config.databasePath);
  }

  const gemini = new GeminiService(
    config.geminiApiKey,
    config.geminiFlashModel,
    config.geminiEmbeddingModel,
  );
  const storage = new StorageService(config.uploadsDir, firebaseBucket);

  await seedIfEmpty(repo, gemini);

  const app = createApp({
    repo,
    gemini,
    storage,
    firebaseAuth,
    signingSecret: config.previewSigningSecret,
    persistenceBackend: config.persistenceBackend,
    geminiConfigured: Boolean(config.geminiApiKey),
  });

  app.listen(config.port, () => {
    console.log(
      `[Lost & Found Detective Server] listening on http://localhost:${config.port} (backend=${config.persistenceBackend}, gemini=${Boolean(config.geminiApiKey)})`,
    );
  });
}

main().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
