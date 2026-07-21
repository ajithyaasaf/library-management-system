import bcrypt from 'bcryptjs';
import pool from './connection';
import {
  Admin,
  Student,
  Book,
  BorrowRequest,
  BorrowHistory,
  EmailLog,
  AdminActivityLog,
  DashboardStats
} from '../types';

interface Schema {
  admins: Admin[];
  staffs: any[];
  students: Student[];
  books: Book[];
  borrowRequests: BorrowRequest[];
  borrowHistory: BorrowHistory[];
  emailLogs: EmailLog[];
  activityLogs: AdminActivityLog[];
}

// ------------------------------------------------------------------
// One-time setup: make sure the default admin exists
// ------------------------------------------------------------------
export async function initDb(): Promise<void> {
  const [rows] = await pool.query('SELECT COUNT(*) as count FROM admins');
  const count = (rows as any[])[0].count;

  if (count === 0) {
    const salt = bcrypt.genSaltSync(10);
    const hashedAdminPassword = bcrypt.hashSync('sanlib', salt);
    await pool.query(
      'INSERT INTO admins (admin_id, username, password) VALUES (?, ?, ?)',
      ['adm_1', 'sankaralibraryadmin@sankara.ac.in', hashedAdminPassword]
    );
    await pool.query(
      'INSERT INTO activity_logs (log_id, admin_username, action, timestamp, details) VALUES (?, ?, ?, ?, ?)',
      [
        'log_1',
        'sankaralibraryadmin@sankara.ac.in',
        'System Initialized',
        new Date(),
        'Library management database initialized for MySQL.'
      ]
    );
  }

  // Add payment_method column to borrow_history if it doesn't exist yet
  try {
    await pool.query(
      `ALTER TABLE borrow_history
       ADD COLUMN payment_method VARCHAR(50) DEFAULT NULL
       AFTER receipt_submitted_at`
    );
  } catch {
    // Column already exists — safe to ignore
  }

  // Ensure at least one staff record exists (optional safety seed)
  try {
    const [staffRows] = await pool.query('SELECT COUNT(*) as count FROM staffs');
    const staffCount = (staffRows as any[])[0].count;

    if (staffCount === 0) {
      const salt = bcrypt.genSaltSync(10);
      const hashedStaffPassword = bcrypt.hashSync('sanlib', salt);
      await pool.query(
        'INSERT INTO staffs (staff_id, email, name, password, department) VALUES (?, ?, ?, ?, ?)',
        ['stf_1', 'librarystaff@sankara.ac.in', 'Library Staff', hashedStaffPassword, 'Library Administration']
      );
    }
  } catch {
    // If staffs table doesn't exist yet, ignore.
  }
}

// ------------------------------------------------------------------
// readDb()
// ------------------------------------------------------------------
export async function readDb(): Promise<Schema> {
  const [admins] = await pool.query('SELECT * FROM admins');
  const [staffs] = await pool.query('SELECT * FROM staffs');
  const [students] = await pool.query('SELECT * FROM students');
  const [books] = await pool.query('SELECT * FROM books');
  const [borrowRequests] = await pool.query('SELECT * FROM borrow_requests');
  const [borrowHistory] = await pool.query('SELECT * FROM borrow_history');
  const [emailLogs] = await pool.query('SELECT * FROM email_logs ORDER BY sent_date DESC');
  const [activityLogs] = await pool.query('SELECT * FROM activity_logs ORDER BY timestamp DESC');

  return {
    admins: admins as Admin[],
    staffs: staffs as any[],
    students: students as Student[],
    books: books as Book[],
    borrowRequests: borrowRequests as BorrowRequest[],
    borrowHistory: borrowHistory as BorrowHistory[],
    emailLogs: emailLogs as EmailLog[],
    activityLogs: activityLogs as AdminActivityLog[]
  };
}

// ------------------------------------------------------------------
// writeDb(db)
// ------------------------------------------------------------------
export async function writeDb(db: Schema): Promise<void> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // --- admins ---
    for (const a of db.admins) {
      await conn.query(
        `INSERT INTO admins (admin_id, username, password)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE username = VALUES(username), password = VALUES(password)`,
        [a.admin_id, a.username, a.password]
      );
    }

    // --- staffs ---
    for (const s of db.staffs) {
      await conn.query(
        `INSERT INTO staffs (staff_id, email, name, password, department)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           email = VALUES(email),
           name = VALUES(name),
           password = VALUES(password),
           department = VALUES(department)`,
        [s.staff_id, s.email, s.name || '', s.password, s.department || '']
      );
    }
    if (db.staffs.length > 0) {
      const ids = db.staffs.map((s: any) => s.staff_id);
      await conn.query(`DELETE FROM staffs WHERE staff_id NOT IN (?)`, [ids]);
    } else {
      await conn.query('DELETE FROM staffs');
    }

    // --- students ---
    for (const s of db.students) {
      await conn.query(
        `INSERT INTO students (student_id, register_number, name, department, year, email, phone, password, profile_photo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           register_number = VALUES(register_number),
           name = VALUES(name),
           department = VALUES(department),
           year = VALUES(year),
           email = VALUES(email),
           phone = VALUES(phone),
           password = VALUES(password),
           profile_photo = VALUES(profile_photo)`,
        [s.student_id, s.register_number, s.name, s.department, s.year, s.email, s.phone || '', s.password, s.profile_photo || '']
      );
    }
    if (db.students.length > 0) {
      const ids = db.students.map(s => s.student_id);
      await conn.query(`DELETE FROM students WHERE student_id NOT IN (?)`, [ids]);
    } else {
      await conn.query('DELETE FROM students');
    }

    // --- books ---
    for (const b of db.books) {
      await conn.query(
        `INSERT INTO books (book_id, book_title, author, publisher, category, ISBN, total_quantity, available_quantity, shelf_number, status, book_cover, qr_code)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           book_title = VALUES(book_title),
           author = VALUES(author),
           publisher = VALUES(publisher),
           category = VALUES(category),
           ISBN = VALUES(ISBN),
           total_quantity = VALUES(total_quantity),
           available_quantity = VALUES(available_quantity),
           shelf_number = VALUES(shelf_number),
           status = VALUES(status),
           book_cover = VALUES(book_cover),
           qr_code = VALUES(qr_code)`,
        [
          b.book_id, b.book_title, b.author || '', b.publisher || 'Unknown Publisher', b.category,
          b.ISBN || '', b.total_quantity, b.available_quantity, b.shelf_number || '', b.status,
          b.book_cover || '', b.qr_code || ''
        ]
      );
    }
    if (db.books.length > 0) {
      const ids = db.books.map(b => b.book_id);
      await conn.query(`DELETE FROM books WHERE book_id NOT IN (?)`, [ids]);
    } else {
      await conn.query('DELETE FROM books');
    }

    // --- borrow_requests ---
    for (const r of db.borrowRequests as any[]) {
      await conn.query(
        `INSERT INTO borrow_requests (request_id, requester_role, requester_id, book_id, request_date, borrow_date, return_date, status, admin_remark)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           requester_role = VALUES(requester_role),
           requester_id = VALUES(requester_id),
           request_date = VALUES(request_date),
           borrow_date = VALUES(borrow_date),
           return_date = VALUES(return_date),
           status = VALUES(status),
           admin_remark = VALUES(admin_remark)`,
        [
          r.request_id, r.requester_role || 'student', r.requester_id || r.student_id, r.book_id,
          r.request_date, r.borrow_date, r.return_date, r.status, r.admin_remark || null
        ]
      );
    }
    if (db.borrowRequests.length > 0) {
      const ids = db.borrowRequests.map((r: any) => r.request_id);
      await conn.query(`DELETE FROM borrow_requests WHERE request_id NOT IN (?)`, [ids]);
    } else {
      await conn.query('DELETE FROM borrow_requests');
    }

    // --- borrow_history ---
    for (const h of db.borrowHistory as any[]) {
      // Ensure receipt_submitted_at is MySQL-compatible (YYYY-MM-DD HH:MM:SS)
      let receiptSubmittedAt = h.receipt_submitted_at || null;
      if (receiptSubmittedAt && typeof receiptSubmittedAt !== 'string') {
        receiptSubmittedAt = receiptSubmittedAt.toISOString().slice(0, 19).replace('T', ' ');
      } else if (typeof receiptSubmittedAt === 'string' && receiptSubmittedAt.includes('T')) {
        // Convert ISO string to MySQL datetime format
        receiptSubmittedAt = receiptSubmittedAt.slice(0, 19).replace('T', ' ');
      }
      await conn.query(
        `INSERT INTO borrow_history (
           borrow_id, requester_role, requester_id, book_id, borrow_date, due_date, returned_date, fine, status,
           lost_or_damaged_reason, damage_description, settlement_amount, settlement_apology_message,
           receipt_reference, receipt_submitted_at, payment_method
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           requester_role = VALUES(requester_role),
           requester_id = VALUES(requester_id),
           borrow_date = VALUES(borrow_date),
           due_date = VALUES(due_date),
           returned_date = VALUES(returned_date),
           fine = VALUES(fine),
           status = VALUES(status),
           lost_or_damaged_reason = VALUES(lost_or_damaged_reason),
           damage_description = VALUES(damage_description),
           settlement_amount = VALUES(settlement_amount),
           settlement_apology_message = VALUES(settlement_apology_message),
           receipt_reference = VALUES(receipt_reference),
           receipt_submitted_at = VALUES(receipt_submitted_at),
           payment_method = VALUES(payment_method)`,
        [
          h.borrow_id, h.requester_role || 'student', h.requester_id || h.student_id, h.book_id,
          h.borrow_date, h.due_date, h.returned_date || null, h.fine, h.status,
          h.lost_or_damaged_reason || null, h.damage_description || null,
          h.settlement_amount ?? null, h.settlement_apology_message || null,
          h.receipt_reference || null, receiptSubmittedAt,
          h.payment_method || null
        ]
      );
    }
    if (db.borrowHistory.length > 0) {
      const ids = db.borrowHistory.map((h: any) => h.borrow_id);
      await conn.query(`DELETE FROM borrow_history WHERE borrow_id NOT IN (?)`, [ids]);
    } else {
      await conn.query('DELETE FROM borrow_history');
    }

    // --- email_logs ---
    for (const e of db.emailLogs) {
      await conn.query(
        `INSERT INTO email_logs (log_id, to_email, subject, body, sent_date, type)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           to_email = VALUES(to_email),
           subject = VALUES(subject),
           body = VALUES(body),
           sent_date = VALUES(sent_date),
           type = VALUES(type)`,
        [e.log_id, e.to_email, e.subject, e.body, e.sent_date, e.type]
      );
    }
    if (db.emailLogs.length > 0) {
      const ids = db.emailLogs.map(e => e.log_id);
      await conn.query(`DELETE FROM email_logs WHERE log_id NOT IN (?)`, [ids]);
    } else {
      await conn.query('DELETE FROM email_logs');
    }

    // --- activity_logs ---
    for (const l of db.activityLogs) {
      await conn.query(
        `INSERT INTO activity_logs (log_id, admin_username, action, timestamp, details)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           admin_username = VALUES(admin_username),
           action = VALUES(action),
           timestamp = VALUES(timestamp),
           details = VALUES(details)`,
        [l.log_id, l.admin_username, l.action, l.timestamp, l.details || '']
      );
    }
    if (db.activityLogs.length > 0) {
      const ids = db.activityLogs.map(l => l.log_id);
      await conn.query(`DELETE FROM activity_logs WHERE log_id NOT IN (?)`, [ids]);
    } else {
      await conn.query('DELETE FROM activity_logs');
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export function generateId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).substr(2, 9)}`;
}

export function calculateOverdueFine(dueDateStr: string, returnedDateStr?: string): number {
  const due = new Date(dueDateStr);
  const end = returnedDateStr ? new Date(returnedDateStr) : new Date();

  due.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);

  if (end > due) {
    const diffTime = Math.abs(end.getTime() - due.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays * 5;
  }
  return 0;
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const [bookRows] = await pool.query(
    `SELECT
       COALESCE(SUM(total_quantity), 0) AS totalBooks,
       COALESCE(SUM(available_quantity), 0) AS availableBooks
     FROM books`
  );
  const [studentRows] = await pool.query(`SELECT COUNT(*) AS totalStudents FROM students`);
  const [borrowedRows] = await pool.query(
    `SELECT COUNT(*) AS borrowedBooks FROM borrow_history WHERE status = 'borrowed'`
  );
  const [overdueRows] = await pool.query(
    `SELECT COUNT(*) AS overdueBooks FROM borrow_history WHERE status = 'overdue'`
  );
  const [pendingRows] = await pool.query(
    `SELECT COUNT(*) AS pendingRequests FROM borrow_requests WHERE status = 'pending'`
  );

  const books = (bookRows as any[])[0];
  const students = (studentRows as any[])[0];
  const borrowed = (borrowedRows as any[])[0];
  const overdue = (overdueRows as any[])[0];
  const pending = (pendingRows as any[])[0];

  return {
    totalBooks: Number(books.totalBooks),
    availableBooks: Number(books.availableBooks),
    borrowedBooks: Number(borrowed.borrowedBooks),
    pendingRequests: Number(pending.pendingRequests),
    overdueBooks: Number(overdue.overdueBooks),
    totalStudents: Number(students.totalStudents)
  };
}