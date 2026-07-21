import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'library_management',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  dateStrings: true // Return DATE/DATETIME columns as strings (matches original JSON string format)
});

export async function testConnection(): Promise<void> {
  try {
    const conn = await pool.getConnection();
    console.log('[MySQL] Connected successfully to database:', process.env.DB_NAME || 'library_management');
    conn.release();
  } catch (err) {
    console.error('[MySQL] Connection failed:', err);
    throw err;
  }
}

export default pool;