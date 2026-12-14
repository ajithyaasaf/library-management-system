import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { createApiApp, ensureInitialized } from './src/serverApp';

dotenv.config();

async function startServer() {
  await ensureInitialized();

  const app = createApiApp();
  const PORT = Number(process.env.PORT || 4000);

  // --- Vite & Frontend Static Serving ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[LMS SERVER] Full-stack library system listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start LMS full-stack server:', err);
  process.exit(1);
});
