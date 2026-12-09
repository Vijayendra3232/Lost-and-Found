import serverless from 'serverless-http';
import { createConfiguredApp } from '../../server/src/bootstrap.js';

type ServerlessHandler = ReturnType<typeof serverless>;

let cachedHandlerPromise: Promise<ServerlessHandler> | null = null;

async function getHandler(): Promise<ServerlessHandler> {
  if (!cachedHandlerPromise) {
    cachedHandlerPromise = createConfiguredApp().then(({ app }) =>
      serverless(app, {
        binary: ['image/*', 'multipart/form-data'],
      }),
    );
  }
  return cachedHandlerPromise;
}

export const handler = async (event: Record<string, unknown>, context: unknown) => {
  const rawPath = typeof event.path === 'string' ? event.path : '';
  if (rawPath.startsWith('/.netlify/functions/api')) {
    const suffix = rawPath.slice('/.netlify/functions/api'.length);
    event.path = suffix.startsWith('/api') ? suffix : `/api${suffix || '/'}`;
  }
  const fn = await getHandler();
  return fn(event, context);
};
