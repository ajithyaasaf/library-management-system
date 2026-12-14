import express, { Express, NextFunction, Request, Response } from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { testConnection } from './db/connection';
import { initDb } from './db/dbManager';
import { getJwtSecret } from './middleware/auth';
import authRoutes from './routes/authRoutes';
import bookRoutes from './routes/bookRoutes';
import requestRoutes from './routes/requestRoutes';
import historyRoutes from './routes/historyRoutes';
import adminRoutes from './routes/adminRoutes';

dotenv.config();

let initPromise: Promise<void> | null = null;

/**
 * Ensures database connectivity and schema/seed initialization run once per server/serverless instance.
 */
export function ensureInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      getJwtSecret();
      // Skip slow cold-start DDL/seed checks on Vercel serverless; schema is already provisioned.
      if (process.env.VERCEL !== '1') {
        await testConnection();
        await initDb();
      }
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

/**
 * Creates the configured Express application with all API routes and error handlers.
 */
export function createApiApp(): Express {
  const app = express();

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ limit: '10mb', extended: true }));

  // Local media uploads directory (used when STORAGE_PROVIDER=local)
  app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

  // --- API Routes ---
  app.use('/api/auth', authRoutes);
  app.use('/api/books', bookRoutes);
  app.use('/api/requests', requestRoutes);
  app.use('/api/history', historyRoutes);
  app.use('/api', adminRoutes);

  // Unknown API route handler (avoid returning HTML for /api/* misses)
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ message: 'API endpoint not found' });
  });

  // Global error handler for API requests
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[LMS SERVER ERROR]', err);
    res.status(err.status || 500).json({ message: err.message || 'Internal server error' });
  });

  return app;
}
