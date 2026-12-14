import { Pool, PoolClient, types } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

// Return DATE columns (OID 1082) as raw 'YYYY-MM-DD' strings to avoid local timezone shifts.
types.setTypeParser(1082, (val: string) => val);
// Parse NUMERIC / DECIMAL columns (OID 1700) as JavaScript numbers.
types.setTypeParser(1700, (val: string) => parseFloat(val));
// Parse INT8 / BIGINT (e.g. COUNT(*)) as JavaScript integers.
types.setTypeParser(20, (val: string) => parseInt(val, 10));

const connectionString = process.env.DATABASE_URL?.trim();

const requiresSsl =
  Boolean(connectionString?.includes('sslmode=require')) ||
  Boolean(connectionString?.includes('neon.tech')) ||
  process.env.DB_SSL === 'true';

const pool = new Pool(
  connectionString
    ? {
        connectionString,
        ssl: requiresSsl ? { rejectUnauthorized: false } : undefined,
        max: process.env.VERCEL === '1' ? 3 : 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000,
      }
    : {
        host: process.env.DB_HOST || 'localhost',
        port: Number(process.env.DB_PORT || 5432),
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || '',
        database: process.env.DB_NAME || 'library_management',
        ssl: requiresSsl ? { rejectUnauthorized: false } : undefined,
        max: 10,
      }
);

pool.on('error', (err) => {
  console.error('[PostgreSQL] Unexpected idle client error:', err);
});

/**
 * Verifies connectivity to PostgreSQL at startup.
 */
export async function testConnection(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('SELECT 1');
    console.log('[PostgreSQL] Connected successfully to Neon/PostgreSQL database.');
  } finally {
    client.release();
  }
}

/**
 * Runs a callback inside an ACID database transaction with automatic rollback on error.
 */
export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export default pool;
