import express from 'express';
import cors from 'cors';
import type { Auth } from 'firebase-admin/auth';
import type { IRepository } from './repositories/repository.js';
import type { IGeminiService } from './services/geminiService.js';
import type { StorageService } from './services/storageService.js';
import { DetectiveAgent } from './services/detectiveAgent.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { createApiV1Router } from './routes/api.js';

export interface AppDependencies {
  repo: IRepository;
  gemini: IGeminiService;
  storage: StorageService;
  firebaseAuth: Auth | null;
  signingSecret: string;
  persistenceBackend: 'sqlite' | 'firestore';
  geminiConfigured: boolean;
}

export function createApp(deps: AppDependencies): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  app.use(createAuthMiddleware(deps.firebaseAuth));

  const detective = new DetectiveAgent(deps.repo, deps.gemini);

  app.use(
    '/api/v1',
    createApiV1Router({
      repo: deps.repo,
      gemini: deps.gemini,
      storage: deps.storage,
      detective,
      signingSecret: deps.signingSecret,
      persistenceBackend: deps.persistenceBackend,
      geminiConfigured: deps.geminiConfigured,
      firebaseAuthConfigured: Boolean(deps.firebaseAuth),
    }),
  );

  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      if (
        err.message.includes('Only JPEG, PNG, and WebP') ||
        err.message.includes('File too large')
      ) {
        res.status(400).json({ error: err.message });
        return;
      }
      console.error('[API Error]', err);
      res.status(500).json({ error: 'Internal server error' });
    },
  );

  return app;
}
