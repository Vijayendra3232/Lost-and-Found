import { createConfiguredApp } from './bootstrap.js';

async function main(): Promise<void> {
  const { app, config } = await createConfiguredApp();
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
