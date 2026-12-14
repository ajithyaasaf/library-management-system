import pool from './connection';

/**
 * Idempotently creates all PostgreSQL tables, constraints, and indexes required by the LMS.
 */
export async function ensureSchema(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS admins (
      admin_id VARCHAR(64) PRIMARY KEY,
      username VARCHAR(255) UNIQUE NOT NULL,
      password TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS staffs (
      staff_id VARCHAR(64) PRIMARY KEY,
      email VARCHAR(255) UNIQUE NOT NULL,
      name VARCHAR(255) NOT NULL DEFAULT '',
      password TEXT NOT NULL,
      department VARCHAR(100) NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS students (
      student_id VARCHAR(64) PRIMARY KEY,
      register_number VARCHAR(64) UNIQUE NOT NULL,
      name VARCHAR(255) NOT NULL,
      department VARCHAR(100) NOT NULL,
      year VARCHAR(50) NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      phone VARCHAR(50) NOT NULL DEFAULT '',
      password TEXT NOT NULL,
      profile_photo TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS books (
      book_id VARCHAR(64) PRIMARY KEY,
      book_title VARCHAR(255) NOT NULL,
      author VARCHAR(255) NOT NULL DEFAULT '',
      publisher VARCHAR(255) NOT NULL DEFAULT 'Unknown Publisher',
      category VARCHAR(100) NOT NULL,
      isbn VARCHAR(64) NOT NULL DEFAULT '',
      total_quantity INTEGER NOT NULL CHECK (total_quantity >= 0),
      available_quantity INTEGER NOT NULL CHECK (available_quantity >= 0),
      shelf_number VARCHAR(100) NOT NULL DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'out_of_stock')),
      book_cover TEXT NOT NULL DEFAULT '',
      qr_code VARCHAR(255) NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS borrow_requests (
      request_id VARCHAR(64) PRIMARY KEY,
      requester_role VARCHAR(16) NOT NULL CHECK (requester_role IN ('student', 'staff')),
      requester_id VARCHAR(64) NOT NULL,
      book_id VARCHAR(64) NOT NULL REFERENCES books(book_id) ON DELETE CASCADE,
      request_date DATE NOT NULL,
      borrow_date DATE NOT NULL,
      return_date DATE NOT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
      admin_remark TEXT
    );

    CREATE TABLE IF NOT EXISTS borrow_history (
      borrow_id VARCHAR(64) PRIMARY KEY,
      requester_role VARCHAR(16) NOT NULL CHECK (requester_role IN ('student', 'staff')),
      requester_id VARCHAR(64) NOT NULL,
      book_id VARCHAR(64) NOT NULL REFERENCES books(book_id) ON DELETE CASCADE,
      borrow_date DATE NOT NULL,
      due_date DATE NOT NULL,
      returned_date DATE,
      fine NUMERIC(10, 2) NOT NULL DEFAULT 0,
      status VARCHAR(40) NOT NULL CHECK (
        status IN (
          'borrowed',
          'overdue',
          'returned',
          'lost_pending_admin',
          'damaged_pending_admin',
          'lost_resolved',
          'damaged_resolved',
          'lost_receipt_submitted',
          'damaged_receipt_submitted'
        )
      ),
      lost_or_damaged_reason TEXT,
      damage_description TEXT,
      settlement_amount NUMERIC(10, 2),
      settlement_apology_message TEXT,
      receipt_reference TEXT,
      receipt_public_id VARCHAR(255),
      receipt_submitted_at TIMESTAMPTZ,
      payment_method VARCHAR(32) CHECK (payment_method IN ('paid', 'salary_deduction', 'sem_fees'))
    );

    CREATE TABLE IF NOT EXISTS email_logs (
      log_id VARCHAR(64) PRIMARY KEY,
      to_email VARCHAR(255) NOT NULL,
      subject VARCHAR(500) NOT NULL,
      body TEXT NOT NULL,
      sent_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      type VARCHAR(32) NOT NULL CHECK (type IN ('reminder_due', 'reminder_overdue', 'request_status'))
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      log_id VARCHAR(64) PRIMARY KEY,
      admin_username VARCHAR(255) NOT NULL,
      action VARCHAR(255) NOT NULL,
      timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      details TEXT NOT NULL DEFAULT ''
    );
  `);

  // Safe incremental column addition for existing schemas
  await pool.query(`
    ALTER TABLE borrow_history
      ADD COLUMN IF NOT EXISTS receipt_public_id VARCHAR(255);
  `);

  // Helpful indexes for common queries
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_borrow_requests_requester ON borrow_requests (requester_role, requester_id);
    CREATE INDEX IF NOT EXISTS idx_borrow_requests_status ON borrow_requests (status);
    CREATE INDEX IF NOT EXISTS idx_borrow_history_requester ON borrow_history (requester_role, requester_id);
    CREATE INDEX IF NOT EXISTS idx_borrow_history_status ON borrow_history (status);
    CREATE INDEX IF NOT EXISTS idx_email_logs_recipient ON email_logs (LOWER(to_email), sent_date DESC);
    CREATE INDEX IF NOT EXISTS idx_activity_logs_timestamp ON activity_logs (timestamp DESC);
  `);
}
