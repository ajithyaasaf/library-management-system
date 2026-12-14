import type { Request, Response } from 'express';
import { createApiApp, ensureInitialized } from '../src/serverApp';

const app = createApiApp();

export default async function handler(req: Request, res: Response) {
  await ensureInitialized();
  return app(req, res);
}
