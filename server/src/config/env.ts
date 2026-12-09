import dotenv from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '..', '.env') });

const isServerless = Boolean(
  process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME,
);

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  DATABASE_PATH: z
    .string()
    .trim()
    .min(1)
    .default(
      isServerless
        ? '/tmp/lost_and_found.db'
        : path.resolve(process.cwd(), 'data', 'lost_and_found.db'),
    ),
  PERSISTENCE_BACKEND: z.enum(['sqlite', 'firestore']).default('sqlite'),
  GEMINI_API_KEY: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  GEMINI_FLASH_MODEL: z.string().trim().min(1).default('gemini-2.5-flash'),
  GEMINI_EMBEDDING_MODEL: z.string().trim().min(1).default('gemini-embedding-001'),
  FIREBASE_PROJECT_ID: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  FIREBASE_CLIENT_EMAIL: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  FIREBASE_PRIVATE_KEY: z
    .string()
    .optional()
    .transform((v) => (v && v.trim().length > 0 ? v.replace(/\\n/g, '\n') : null)),
  FIREBASE_STORAGE_BUCKET: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  PREVIEW_SIGNING_SECRET: z
    .string()
    .trim()
    .min(8)
    .default('dev-only-replace-in-production'),
  UPLOADS_DIR: z
    .string()
    .trim()
    .min(1)
    .default(
      isServerless
        ? '/tmp/uploads'
        : path.resolve(process.cwd(), 'uploads'),
    ),
});

export interface ServerConfig {
  port: number;
  databasePath: string;
  persistenceBackend: 'sqlite' | 'firestore';
  geminiApiKey: string | null;
  geminiFlashModel: string;
  geminiEmbeddingModel: string;
  firebaseProjectId: string | null;
  firebaseClientEmail: string | null;
  firebasePrivateKey: string | null;
  firebaseStorageBucket: string | null;
  previewSigningSecret: string;
  uploadsDir: string;
}

export function loadConfig(rawEnv: NodeJS.ProcessEnv = process.env): ServerConfig {
  const parsed = envSchema.parse(rawEnv);
  return {
    port: parsed.PORT,
    databasePath: parsed.DATABASE_PATH,
    persistenceBackend: parsed.PERSISTENCE_BACKEND,
    geminiApiKey: parsed.GEMINI_API_KEY ?? null,
    geminiFlashModel: parsed.GEMINI_FLASH_MODEL,
    geminiEmbeddingModel: parsed.GEMINI_EMBEDDING_MODEL,
    firebaseProjectId: parsed.FIREBASE_PROJECT_ID ?? null,
    firebaseClientEmail: parsed.FIREBASE_CLIENT_EMAIL ?? null,
    firebasePrivateKey: parsed.FIREBASE_PRIVATE_KEY ?? null,
    firebaseStorageBucket: parsed.FIREBASE_STORAGE_BUCKET ?? null,
    previewSigningSecret: parsed.PREVIEW_SIGNING_SECRET,
    uploadsDir: parsed.UPLOADS_DIR,
  };
}
