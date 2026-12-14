import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { PoolClient } from 'pg';
import pool, { withTransaction } from './connection';
import { ensureSchema } from './schema';
import {
  DAILY_OVERDUE_FINE_INR,
  DEFAULT_BOOK_COVER,
  DEFAULT_PROFILE_PHOTO,
} from '../constants';
import {
  Admin,
  AdminActivityLog,
  Book,
  BorrowHistory,
  BorrowRequest,
  DashboardStats,
  EmailLog,
  PaymentMethod,
  RequesterRole,
  Staff,
  Student,
} from '../types';

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

/**
 * Parses a YYYY-MM-DD string into UTC midnight milliseconds to prevent timezone off-by-one errors.
 */
function parseCalendarDateUtcMs(dateStr: string): number {
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function calculateDateDiffDays(startDateStr: string, endDateStr: string): number {
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.ceil((parseCalendarDateUtcMs(endDateStr) - parseCalendarDateUtcMs(startDateStr)) / msPerDay);
}

export function calculateOverdueFine(dueDateStr: string, returnedDateStr?: string): number {
  const endStr = returnedDateStr || getTodayDateString();
  const overdueDays = calculateDateDiffDays(dueDateStr, endStr);
  return overdueDays > 0 ? overdueDays * DAILY_OVERDUE_FINE_INR : 0;
}

// ------------------------------------------------------------------
// Initialization & Seeding
// ------------------------------------------------------------------
export async function initDb(): Promise<void> {
  await ensureSchema();

  const { rows: adminRows } = await pool.query<{ count: number }>(
    'SELECT COUNT(*) AS count FROM admins'
  );
  if (adminRows[0].count === 0) {
    const hashedAdminPassword = bcrypt.hashSync('sanlib', bcrypt.genSaltSync(10));
    await pool.query(
      'INSERT INTO admins (admin_id, username, password) VALUES ($1, $2, $3) ON CONFLICT (username) DO NOTHING',
      ['adm_1', 'sankaralibraryadmin@sankara.ac.in', hashedAdminPassword]
    );
    await logAdminActivity(
      'sankaralibraryadmin@sankara.ac.in',
      'System Initialized',
      'Library management database initialized on PostgreSQL.'
    );
  }

  const { rows: staffRows } = await pool.query<{ count: number }>(
    'SELECT COUNT(*) AS count FROM staffs'
  );
  if (staffRows[0].count === 0) {
    const hashedStaffPassword = bcrypt.hashSync('sanlib', bcrypt.genSaltSync(10));
    await pool.query(
      'INSERT INTO staffs (staff_id, email, name, password, department) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (email) DO NOTHING',
      ['stf_1', 'librarystaff@sankara.ac.in', 'Library Staff', hashedStaffPassword, 'Library Administration']
    );
  }
}

// ------------------------------------------------------------------
// Activity & Email Logs
// ------------------------------------------------------------------
export async function logAdminActivity(
  adminUsername: string,
  action: string,
  details: string,
  client?: PoolClient
): Promise<void> {
  const runner = client || pool;
  await runner.query(
    `INSERT INTO activity_logs (log_id, admin_username, action, timestamp, details)
     VALUES ($1, $2, $3, NOW(), $4)`,
    [generateId('act'), adminUsername, action, details]
  );
}

export async function createEmailLog(entry: {
  to_email: string;
  subject: string;
  body: string;
  type: EmailLog['type'];
}): Promise<EmailLog> {
  const logId = generateId('eml');
  const { rows } = await pool.query<EmailLog>(
    `INSERT INTO email_logs (log_id, to_email, subject, body, sent_date, type)
     VALUES ($1, $2, $3, $4, NOW(), $5)
     RETURNING log_id, to_email, subject, body, sent_date::text AS sent_date, type`,
    [logId, entry.to_email, entry.subject, entry.body, entry.type]
  );
  return rows[0];
}

export async function listEmailsByRecipient(email: string): Promise<EmailLog[]> {
  const { rows } = await pool.query<EmailLog>(
    `SELECT log_id, to_email, subject, body, sent_date::text AS sent_date, type
     FROM email_logs
     WHERE LOWER(to_email) = LOWER($1)
     ORDER BY sent_date DESC
     LIMIT 50`,
    [email]
  );
  return rows;
}

// ------------------------------------------------------------------
// Auth / Users Queries
// ------------------------------------------------------------------
export async function findAdminByUsername(username: string): Promise<Admin | null> {
  const { rows } = await pool.query<Admin>(
    'SELECT admin_id, username, password FROM admins WHERE LOWER(username) = LOWER($1) LIMIT 1',
    [username]
  );
  return rows[0] || null;
}

export async function findAdminById(adminId: string): Promise<Admin | null> {
  const { rows } = await pool.query<Admin>(
    'SELECT admin_id, username FROM admins WHERE admin_id = $1 LIMIT 1',
    [adminId]
  );
  return rows[0] || null;
}

export async function findDefaultAdminForDev(): Promise<Admin | null> {
  const { rows } = await pool.query<Admin>(
    'SELECT admin_id, username FROM admins ORDER BY admin_id ASC LIMIT 1'
  );
  return rows[0] || null;
}

export async function findOrCreateDevStudent(): Promise<Student> {
  const existing = await findStudentByRegisterNumber('CS202601');
  if (existing) {
    const { password: _, ...studentData } = existing;
    return studentData;
  }

  const passwordHash = bcrypt.hashSync('sanlib', bcrypt.genSaltSync(10));
  return createStudent({
    register_number: 'CS202601',
    name: 'Demo Student',
    department: 'B.Sc IT',
    year: 'Second Year',
    email: 'demostudent@sankara.ac.in',
    phone: '9876543210',
    passwordHash,
  });
}

export async function findOrCreateDevStaff(): Promise<Staff> {
  const existing = await findStaffByEmail('librarystaff@sankara.ac.in');
  if (existing) {
    const { password: _, ...staffData } = existing;
    return staffData;
  }

  const passwordHash = bcrypt.hashSync('sanlib', bcrypt.genSaltSync(10));
  const created = await createStaff({
    email: 'librarystaff@sankara.ac.in',
    name: 'Library Staff',
    passwordHash,
    department: 'Library Administration',
  });
  const { password: _, ...staffData } = created;
  return staffData;
}

export async function findStudentById(studentId: string): Promise<Student | null> {
  const { rows } = await pool.query<Student>(
    `SELECT student_id, register_number, name, department, year, email, phone, profile_photo
     FROM students WHERE student_id = $1 LIMIT 1`,
    [studentId]
  );
  return rows[0] || null;
}

export async function findStudentByRegisterNumber(registerNumber: string): Promise<Student | null> {
  const { rows } = await pool.query<Student>(
    `SELECT student_id, register_number, name, department, year, email, phone, password, profile_photo
     FROM students WHERE LOWER(register_number) = LOWER($1) LIMIT 1`,
    [registerNumber]
  );
  return rows[0] || null;
}

export async function findStudentByRegisterOrEmail(
  registerNumber: string,
  email: string
): Promise<boolean> {
  const { rows } = await pool.query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM students
       WHERE LOWER(register_number) = LOWER($1) OR LOWER(email) = LOWER($2)
     ) AS exists`,
    [registerNumber, email]
  );
  return rows[0].exists;
}

export async function createStudent(input: {
  register_number: string;
  name: string;
  department: string;
  year: string;
  email: string;
  phone?: string;
  passwordHash: string;
  profile_photo?: string;
}): Promise<Student> {
  const studentId = generateId('std');
  const { rows } = await pool.query<Student>(
    `INSERT INTO students (student_id, register_number, name, department, year, email, phone, password, profile_photo)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING student_id, register_number, name, department, year, email, phone, profile_photo`,
    [
      studentId,
      input.register_number.trim(),
      input.name.trim(),
      input.department,
      input.year,
      input.email.trim(),
      input.phone || '',
      input.passwordHash,
      input.profile_photo || DEFAULT_PROFILE_PHOTO,
    ]
  );
  return rows[0];
}

export async function findStaffById(staffId: string): Promise<Staff | null> {
  const { rows } = await pool.query<Staff>(
    'SELECT staff_id, email, name, department FROM staffs WHERE staff_id = $1 LIMIT 1',
    [staffId]
  );
  return rows[0] || null;
}

export async function findStaffByEmail(email: string): Promise<Staff | null> {
  const { rows } = await pool.query<Staff>(
    'SELECT staff_id, email, name, password, department FROM staffs WHERE LOWER(email) = LOWER($1) LIMIT 1',
    [email]
  );
  return rows[0] || null;
}

export async function createStaff(input: {
  email: string;
  name: string;
  passwordHash: string;
  department: string;
}): Promise<Staff> {
  const staffId = generateId('stf');
  const { rows } = await pool.query<Staff>(
    `INSERT INTO staffs (staff_id, email, name, password, department)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING staff_id, email, name, password, department`,
    [staffId, input.email.toLowerCase(), input.name, input.passwordHash, input.department]
  );
  return rows[0];
}

export async function updateStaffDepartment(staffId: string, department: string): Promise<void> {
  await pool.query('UPDATE staffs SET department = $1 WHERE staff_id = $2', [department, staffId]);
}

export async function listStudentsWithStats(): Promise<Student[]> {
  const { rows } = await pool.query<Student>(
    `SELECT
       s.student_id, s.register_number, s.name, s.department, s.year, s.email, s.phone, s.profile_photo,
       COUNT(bh.borrow_id)::int AS "totalBorrowCount",
       COUNT(bh.borrow_id) FILTER (WHERE bh.status IN ('borrowed', 'overdue'))::int AS "activeBorrowCount",
       COALESCE(SUM(bh.fine), 0)::float AS "totalFines"
     FROM students s
     LEFT JOIN borrow_history bh
       ON bh.requester_role = 'student' AND bh.requester_id = s.student_id
     GROUP BY s.student_id
     ORDER BY s.name ASC`
  );
  return rows;
}

export async function listStaffsWithStats(): Promise<Staff[]> {
  const { rows } = await pool.query<Staff>(
    `SELECT
       st.staff_id, st.email, st.name, st.department,
       COUNT(bh.borrow_id)::int AS "totalBorrowCount",
       COUNT(bh.borrow_id) FILTER (WHERE bh.status IN ('borrowed', 'overdue'))::int AS "activeBorrowCount",
       COALESCE(SUM(bh.fine), 0)::float AS "totalFines"
     FROM staffs st
     LEFT JOIN borrow_history bh
       ON bh.requester_role = 'staff' AND bh.requester_id = st.staff_id
     GROUP BY st.staff_id
     ORDER BY st.name ASC`
  );
  return rows;
}

// ------------------------------------------------------------------
// Books Queries & Mutations
// ------------------------------------------------------------------
const BOOK_SELECT_COLUMNS = `
  book_id, book_title, author, publisher, category, isbn AS "ISBN",
  total_quantity, available_quantity, shelf_number, status, book_cover, qr_code
`;

export async function queryBooks(filters: {
  search?: string;
  category?: string;
  author?: string;
  department?: string;
  availability?: string;
}): Promise<Book[]> {
  const conditions: string[] = [];
  const params: any[] = [];

  if (filters.search) {
    params.push(`%${filters.search}%`);
    const p = `$${params.length}`;
    conditions.push(`(book_title ILIKE ${p} OR author ILIKE ${p} OR isbn ILIKE ${p})`);
  }

  if (filters.category) {
    params.push(filters.category);
    conditions.push(`LOWER(category) = LOWER($${params.length})`);
  }

  if (filters.author) {
    params.push(filters.author);
    conditions.push(`LOWER(author) = LOWER($${params.length})`);
  }

  if (filters.department) {
    params.push(`%${filters.department}%`);
    const p = `$${params.length}`;
    conditions.push(`(category ILIKE ${p} OR shelf_number ILIKE ${p})`);
  }

  if (filters.availability === 'available') {
    conditions.push('available_quantity > 0');
  } else if (filters.availability === 'out_of_stock') {
    conditions.push('available_quantity = 0');
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await pool.query<Book>(
    `SELECT ${BOOK_SELECT_COLUMNS} FROM books ${whereClause} ORDER BY book_title ASC`,
    params
  );
  return rows;
}

export async function findBookByIsbn(isbn: string): Promise<boolean> {
  const { rows } = await pool.query<{ exists: boolean }>(
    'SELECT EXISTS (SELECT 1 FROM books WHERE isbn = $1) AS exists',
    [isbn]
  );
  return rows[0].exists;
}

export async function createBook(
  input: {
    book_title: string;
    author?: string;
    publisher?: string;
    category: string;
    ISBN?: string;
    total_quantity: number;
    shelf_number?: string;
    book_cover?: string;
  },
  adminUsername: string
): Promise<Book> {
  return withTransaction(async (client) => {
    const qty = Number(input.total_quantity);
    const isbn = input.ISBN || '';
    const shelf = input.shelf_number || '';
    const bookId = generateId('bk');

    const { rows } = await client.query<Book>(
      `INSERT INTO books (
         book_id, book_title, author, publisher, category, isbn,
         total_quantity, available_quantity, shelf_number, status, book_cover, qr_code
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING ${BOOK_SELECT_COLUMNS}`,
      [
        bookId,
        input.book_title,
        input.author || '',
        input.publisher || 'Unknown Publisher',
        input.category,
        isbn,
        qty,
        qty,
        shelf,
        qty > 0 ? 'available' : 'out_of_stock',
        input.book_cover || DEFAULT_BOOK_COVER,
        `${isbn || 'NO-ISBN'}-${shelf || 'NO-SHELF'}`,
      ]
    );

    await logAdminActivity(
      adminUsername,
      'Added Book',
      `Added book "${input.book_title}" by ${input.author || 'Unknown'} to shelf ${shelf}.`,
      client
    );

    return rows[0];
  });
}

export async function updateBook(
  bookId: string,
  input: {
    book_title?: string;
    author?: string;
    publisher?: string;
    category?: string;
    ISBN?: string;
    total_quantity: number;
    shelf_number?: string;
    book_cover?: string;
  },
  adminUsername: string
): Promise<{ status: 'not_found' | 'invalid_quantity' | 'ok'; book?: Book }> {
  return withTransaction(async (client) => {
    const { rows: existingRows } = await client.query<Book>(
      `SELECT ${BOOK_SELECT_COLUMNS} FROM books WHERE book_id = $1 FOR UPDATE`,
      [bookId]
    );
    const current = existingRows[0];
    if (!current) return { status: 'not_found' };

    const nextTotal = Number(input.total_quantity);
    const diff = nextTotal - current.total_quantity;
    const nextAvailable = current.available_quantity + diff;
    if (nextAvailable < 0) return { status: 'invalid_quantity' };

    const { rows } = await client.query<Book>(
      `UPDATE books
       SET book_title = $1,
           author = $2,
           publisher = $3,
           category = $4,
           isbn = $5,
           total_quantity = $6,
           available_quantity = $7,
           shelf_number = $8,
           status = $9,
           book_cover = $10
       WHERE book_id = $11
       RETURNING ${BOOK_SELECT_COLUMNS}`,
      [
        input.book_title || current.book_title,
        input.author ?? current.author,
        input.publisher || current.publisher,
        input.category || current.category,
        input.ISBN ?? current.ISBN,
        nextTotal,
        nextAvailable,
        input.shelf_number ?? current.shelf_number,
        nextAvailable > 0 ? 'available' : 'out_of_stock',
        input.book_cover || current.book_cover,
        bookId,
      ]
    );

    await logAdminActivity(
      adminUsername,
      'Edited Book',
      `Edited book details for "${rows[0].book_title}" (ID: ${bookId}).`,
      client
    );

    return { status: 'ok', book: rows[0] };
  });
}

export async function deleteBook(
  bookId: string,
  adminUsername: string
): Promise<'not_found' | 'active_borrows' | 'ok'> {
  return withTransaction(async (client) => {
    const { rows: bookRows } = await client.query<{ book_title: string }>(
      'SELECT book_title FROM books WHERE book_id = $1 FOR UPDATE',
      [bookId]
    );
    if (!bookRows[0]) return 'not_found';

    const { rows: activeRows } = await client.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM borrow_history
         WHERE book_id = $1 AND status IN ('borrowed', 'overdue', 'lost_pending_admin', 'damaged_pending_admin', 'lost_resolved', 'damaged_resolved', 'lost_receipt_submitted', 'damaged_receipt_submitted')
       ) AS exists`,
      [bookId]
    );
    if (activeRows[0].exists) return 'active_borrows';

    await client.query('DELETE FROM books WHERE book_id = $1', [bookId]);
    await logAdminActivity(
      adminUsername,
      'Deleted Book',
      `Deleted book "${bookRows[0].book_title}" from system.`,
      client
    );
    return 'ok';
  });
}

// ------------------------------------------------------------------
// Borrow Requests Queries & Mutations
// ------------------------------------------------------------------
export async function listRequests(scope?: {
  role: RequesterRole;
  userId: string;
}): Promise<BorrowRequest[]> {
  const params: any[] = [];
  let whereClause = '';
  if (scope) {
    params.push(scope.role, scope.userId);
    whereClause = 'WHERE br.requester_role = $1 AND br.requester_id = $2';
  }

  const { rows } = await pool.query<BorrowRequest>(
    `SELECT
       br.request_id,
       br.requester_role,
       br.requester_id,
       br.requester_id AS student_id,
       br.book_id,
       br.request_date::text AS request_date,
       br.borrow_date::text AS borrow_date,
       br.return_date::text AS return_date,
       br.status,
       br.admin_remark,
       b.book_title,
       s.name AS student_name,
       s.register_number AS student_register,
       st.name AS staff_name,
       st.email AS staff_email
     FROM borrow_requests br
     LEFT JOIN books b ON b.book_id = br.book_id
     LEFT JOIN students s ON br.requester_role = 'student' AND s.student_id = br.requester_id
     LEFT JOIN staffs st ON br.requester_role = 'staff' AND st.staff_id = br.requester_id
     ${whereClause}
     ORDER BY br.request_date DESC, br.request_id DESC`,
    params
  );

  return rows.map((r) => ({
    ...r,
    book_title: r.book_title || 'Unknown Book',
  }));
}

export async function createRequest(input: {
  requesterRole: RequesterRole;
  requesterId: string;
  bookId: string;
  borrowDate: string;
  returnDate: string;
}): Promise<{
  status: 'book_not_found' | 'out_of_stock' | 'already_requested' | 'already_borrowed' | 'ok';
  request?: BorrowRequest;
}> {
  const { rows: bookRows } = await pool.query<{ available_quantity: number }>(
    'SELECT available_quantity FROM books WHERE book_id = $1',
    [input.bookId]
  );
  if (!bookRows[0]) return { status: 'book_not_found' };
  if (bookRows[0].available_quantity <= 0) return { status: 'out_of_stock' };

  const { rows: dupReq } = await pool.query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM borrow_requests
       WHERE requester_role = $1 AND requester_id = $2 AND book_id = $3 AND status = 'pending'
     ) AS exists`,
    [input.requesterRole, input.requesterId, input.bookId]
  );
  if (dupReq[0].exists) return { status: 'already_requested' };

  const { rows: activeLoan } = await pool.query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM borrow_history
       WHERE requester_role = $1 AND requester_id = $2 AND book_id = $3 AND status IN ('borrowed', 'overdue')
     ) AS exists`,
    [input.requesterRole, input.requesterId, input.bookId]
  );
  if (activeLoan[0].exists) return { status: 'already_borrowed' };

  const requestId = generateId('req');
  const todayStr = getTodayDateString();
  const { rows } = await pool.query<BorrowRequest>(
    `INSERT INTO borrow_requests (
       request_id, requester_role, requester_id, book_id, request_date, borrow_date, return_date, status
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
     RETURNING request_id, requester_role, requester_id, requester_id AS student_id, book_id,
               request_date::text AS request_date, borrow_date::text AS borrow_date,
               return_date::text AS return_date, status`,
    [requestId, input.requesterRole, input.requesterId, input.bookId, todayStr, input.borrowDate, input.returnDate]
  );

  return { status: 'ok', request: rows[0] };
}

export interface BorrowerContact {
  name: string;
  email: string;
}

async function resolveBorrowerContact(
  client: PoolClient,
  role: RequesterRole,
  requesterId: string
): Promise<BorrowerContact | null> {
  if (role === 'student') {
    const { rows } = await client.query<BorrowerContact>(
      'SELECT name, email FROM students WHERE student_id = $1',
      [requesterId]
    );
    return rows[0] || null;
  }
  const { rows } = await client.query<BorrowerContact>(
    'SELECT name, email FROM staffs WHERE staff_id = $1',
    [requesterId]
  );
  return rows[0] || null;
}

export async function approveRequest(
  requestId: string,
  adminUsername: string
): Promise<{
  status: 'not_found' | 'already_processed' | 'book_not_found' | 'out_of_stock' | 'ok';
  request?: BorrowRequest;
  borrower?: BorrowerContact | null;
  bookTitle?: string;
  shelfNumber?: string;
}> {
  return withTransaction(async (client) => {
    const { rows: reqRows } = await client.query<BorrowRequest>(
      `SELECT request_id, requester_role, requester_id, book_id,
              request_date::text AS request_date, borrow_date::text AS borrow_date,
              return_date::text AS return_date, status
       FROM borrow_requests WHERE request_id = $1 FOR UPDATE`,
      [requestId]
    );
    const request = reqRows[0];
    if (!request) return { status: 'not_found' };
    if (request.status !== 'pending') return { status: 'already_processed' };

    const { rows: bookRows } = await client.query<Book>(
      `SELECT ${BOOK_SELECT_COLUMNS} FROM books WHERE book_id = $1 FOR UPDATE`,
      [request.book_id]
    );
    const book = bookRows[0];
    if (!book) return { status: 'book_not_found' };
    if (book.available_quantity <= 0) return { status: 'out_of_stock' };

    const nextAvailable = book.available_quantity - 1;
    await client.query(
      'UPDATE books SET available_quantity = $1, status = $2 WHERE book_id = $3',
      [nextAvailable, nextAvailable === 0 ? 'out_of_stock' : 'available', book.book_id]
    );

    const { rows: updatedReqRows } = await client.query<BorrowRequest>(
      `UPDATE borrow_requests SET status = 'approved' WHERE request_id = $1
       RETURNING request_id, requester_role, requester_id, requester_id AS student_id, book_id,
                 request_date::text AS request_date, borrow_date::text AS borrow_date,
                 return_date::text AS return_date, status, admin_remark`,
      [requestId]
    );

    await client.query(
      `INSERT INTO borrow_history (
         borrow_id, requester_role, requester_id, book_id, borrow_date, due_date, fine, status
       )
       VALUES ($1, $2, $3, $4, $5, $6, 0, 'borrowed')`,
      [
        generateId('bor'),
        request.requester_role,
        request.requester_id,
        request.book_id,
        request.borrow_date,
        request.return_date,
      ]
    );

    await logAdminActivity(
      adminUsername,
      'Approved Request',
      `Approved borrow request ${requestId} for ${request.requester_role} ${request.requester_id} on "${book.book_title}".`,
      client
    );

    const borrower = await resolveBorrowerContact(client, request.requester_role, request.requester_id);

    return {
      status: 'ok',
      request: updatedReqRows[0],
      borrower,
      bookTitle: book.book_title,
      shelfNumber: book.shelf_number,
    };
  });
}

export async function rejectRequest(
  requestId: string,
  remark: string,
  adminUsername: string
): Promise<{
  status: 'not_found' | 'already_processed' | 'ok';
  request?: BorrowRequest;
  borrower?: BorrowerContact | null;
  bookTitle?: string;
}> {
  return withTransaction(async (client) => {
    const { rows: reqRows } = await client.query<BorrowRequest>(
      `SELECT request_id, requester_role, requester_id, book_id, status
       FROM borrow_requests WHERE request_id = $1 FOR UPDATE`,
      [requestId]
    );
    const request = reqRows[0];
    if (!request) return { status: 'not_found' };
    if (request.status !== 'pending') return { status: 'already_processed' };

    const finalRemark = remark || 'Rejected by Library Administration';
    const { rows: updatedReqRows } = await client.query<BorrowRequest>(
      `UPDATE borrow_requests SET status = 'rejected', admin_remark = $1 WHERE request_id = $2
       RETURNING request_id, requester_role, requester_id, requester_id AS student_id, book_id,
                 request_date::text AS request_date, borrow_date::text AS borrow_date,
                 return_date::text AS return_date, status, admin_remark`,
      [finalRemark, requestId]
    );

    const { rows: bookRows } = await client.query<{ book_title: string }>(
      'SELECT book_title FROM books WHERE book_id = $1',
      [request.book_id]
    );
    const borrower = await resolveBorrowerContact(client, request.requester_role, request.requester_id);

    await logAdminActivity(
      adminUsername,
      'Rejected Request',
      `Rejected borrow request ${requestId} for ${request.requester_role} ${request.requester_id}. Remarks: ${finalRemark}`,
      client
    );

    return {
      status: 'ok',
      request: updatedReqRows[0],
      borrower,
      bookTitle: bookRows[0]?.book_title || 'Unknown Book',
    };
  });
}

// ------------------------------------------------------------------
// Borrow History, Lost/Damaged & Returns
// ------------------------------------------------------------------
export async function listHistory(scope?: {
  role: RequesterRole;
  userId: string;
}): Promise<BorrowHistory[]> {
  const params: any[] = [];
  let whereClause = '';
  if (scope) {
    params.push(scope.role, scope.userId);
    whereClause = 'WHERE bh.requester_role = $1 AND bh.requester_id = $2';
  }

  const { rows } = await pool.query<BorrowHistory>(
    `SELECT
       bh.borrow_id,
       bh.requester_role,
       bh.requester_id,
       bh.requester_id AS student_id,
       bh.book_id,
       bh.borrow_date::text AS borrow_date,
       bh.due_date::text AS due_date,
       bh.returned_date::text AS returned_date,
       bh.fine,
       bh.status,
       bh.lost_or_damaged_reason,
       bh.damage_description,
       bh.settlement_amount,
       bh.settlement_apology_message,
       bh.receipt_reference,
       bh.receipt_public_id,
       bh.receipt_submitted_at::text AS receipt_submitted_at,
       bh.payment_method,
       b.book_title,
       s.name AS student_name,
       s.register_number AS student_register,
       st.name AS staff_name,
       st.email AS staff_email
     FROM borrow_history bh
     LEFT JOIN books b ON b.book_id = bh.book_id
     LEFT JOIN students s ON bh.requester_role = 'student' AND s.student_id = bh.requester_id
     LEFT JOIN staffs st ON bh.requester_role = 'staff' AND st.staff_id = bh.requester_id
     ${whereClause}
     ORDER BY bh.borrow_date DESC, bh.borrow_id DESC`,
    params
  );

  return rows.map((h) => ({
    ...h,
    book_title: h.book_title || 'Unknown Book',
  }));
}

export async function reportLostOrDamaged(input: {
  borrowId: string;
  requesterId: string;
  reportType: 'lost' | 'damaged';
  reason: string;
  damageDescription?: string;
}): Promise<{
  status: 'not_found' | 'forbidden' | 'already_settled' | 'not_active' | 'ok';
  record?: BorrowHistory;
  borrower?: BorrowerContact | null;
  bookTitle?: string;
}> {
  return withTransaction(async (client) => {
    const { rows } = await client.query<BorrowHistory>(
      'SELECT * FROM borrow_history WHERE borrow_id = $1 FOR UPDATE',
      [input.borrowId]
    );
    const record = rows[0];
    if (!record) return { status: 'not_found' };
    if (record.requester_id !== input.requesterId) return { status: 'forbidden' };
    if (['returned', 'lost_resolved', 'damaged_resolved'].includes(record.status)) {
      return { status: 'already_settled' };
    }
    if (record.status !== 'borrowed' && record.status !== 'overdue') {
      return { status: 'not_active' };
    }

    const nextStatus = input.reportType === 'lost' ? 'lost_pending_admin' : 'damaged_pending_admin';
    const { rows: updatedRows } = await client.query<BorrowHistory>(
      `UPDATE borrow_history
       SET lost_or_damaged_reason = $1,
           damage_description = $2,
           settlement_amount = NULL,
           settlement_apology_message = NULL,
           status = $3
       WHERE borrow_id = $4
       RETURNING *`,
      [input.reason, input.damageDescription || null, nextStatus, input.borrowId]
    );

    const { rows: bookRows } = await client.query<{ book_title: string }>(
      'SELECT book_title FROM books WHERE book_id = $1',
      [record.book_id]
    );
    const borrower = await resolveBorrowerContact(client, record.requester_role, record.requester_id);

    return {
      status: 'ok',
      record: updatedRows[0],
      borrower,
      bookTitle: bookRows[0]?.book_title || 'Unknown Book',
    };
  });
}

export async function resolveLostOrDamaged(input: {
  borrowId: string;
  settlementAmount: number;
  apologyMessage: string;
  adminUsername: string;
}): Promise<{
  status: 'not_found' | 'not_pending' | 'ok';
  record?: BorrowHistory;
  borrower?: BorrowerContact | null;
  bookTitle?: string;
  isLost?: boolean;
}> {
  return withTransaction(async (client) => {
    const { rows } = await client.query<BorrowHistory>(
      'SELECT * FROM borrow_history WHERE borrow_id = $1 FOR UPDATE',
      [input.borrowId]
    );
    const record = rows[0];
    if (!record) return { status: 'not_found' };
    if (record.status !== 'lost_pending_admin' && record.status !== 'damaged_pending_admin') {
      return { status: 'not_pending' };
    }

    const isLost = record.status === 'lost_pending_admin';
    const nextStatus = isLost ? 'lost_resolved' : 'damaged_resolved';

    const { rows: updatedRows } = await client.query<BorrowHistory>(
      `UPDATE borrow_history
       SET settlement_amount = $1,
           settlement_apology_message = $2,
           fine = $1,
           status = $3
       WHERE borrow_id = $4
       RETURNING *`,
      [input.settlementAmount, input.apologyMessage, nextStatus, input.borrowId]
    );

    const { rows: bookRows } = await client.query<{ book_title: string }>(
      'SELECT book_title FROM books WHERE book_id = $1',
      [record.book_id]
    );
    const borrower = await resolveBorrowerContact(client, record.requester_role, record.requester_id);

    await logAdminActivity(
      input.adminUsername,
      'Resolved Lost/Damaged Report',
      `Resolved borrow ID ${input.borrowId} as ${isLost ? 'lost' : 'damaged'} with settlement ₹${input.settlementAmount}.`,
      client
    );

    return {
      status: 'ok',
      record: updatedRows[0],
      borrower,
      bookTitle: bookRows[0]?.book_title || 'Unknown Book',
      isLost,
    };
  });
}

export async function submitPaymentReceipt(input: {
  borrowId: string;
  requesterId: string;
  paymentMethod: PaymentMethod;
  receiptReference: string;
  receiptPublicId?: string;
}): Promise<{
  status: 'not_found' | 'forbidden' | 'not_resolved' | 'ok';
  record?: BorrowHistory;
}> {
  return withTransaction(async (client) => {
    const { rows } = await client.query<BorrowHistory>(
      'SELECT * FROM borrow_history WHERE borrow_id = $1 FOR UPDATE',
      [input.borrowId]
    );
    const record = rows[0];
    if (!record) return { status: 'not_found' };
    if (record.requester_id !== input.requesterId) return { status: 'forbidden' };
    if (record.status !== 'lost_resolved' && record.status !== 'damaged_resolved') {
      return { status: 'not_resolved' };
    }

    const nextStatus =
      record.status === 'lost_resolved' ? 'lost_receipt_submitted' : 'damaged_receipt_submitted';

    const { rows: updatedRows } = await client.query<BorrowHistory>(
      `UPDATE borrow_history
       SET receipt_reference = $1,
           receipt_public_id = $2,
           payment_method = $3,
           receipt_submitted_at = NOW(),
           status = $4
       WHERE borrow_id = $5
       RETURNING *`,
      [
        input.receiptReference,
        input.receiptPublicId || null,
        input.paymentMethod,
        nextStatus,
        input.borrowId,
      ]
    );

    const { rows: bookRows } = await client.query<{ book_title: string }>(
      'SELECT book_title FROM books WHERE book_id = $1',
      [record.book_id]
    );

    const methodLabel =
      input.paymentMethod === 'paid'
        ? 'receipt photo'
        : input.paymentMethod === 'salary_deduction'
          ? 'salary deduction request'
          : 'semester fees payment request';

    await logAdminActivity(
      'system',
      'Payment Receipt Submitted',
      `Borrower submitted ${methodLabel} for borrow ID ${input.borrowId}${bookRows[0] ? ` ("${bookRows[0].book_title}")` : ''}. Awaiting admin verification.`,
      client
    );

    return { status: 'ok', record: updatedRows[0] };
  });
}

export async function processBookReturn(input: {
  borrowId: string;
  actorRole: 'admin' | 'student' | 'staff';
  actorId: string;
  actorUsername?: string;
}): Promise<{
  status: 'not_found' | 'already_returned' | 'blocked_lost_damaged' | 'admin_only_receipt' | 'forbidden' | 'ok';
  record?: BorrowHistory;
  fine?: number;
  wasLost?: boolean;
  todayStr?: string;
  borrower?: BorrowerContact | null;
  bookTitle?: string;
}> {
  return withTransaction(async (client) => {
    const { rows } = await client.query<BorrowHistory>(
      'SELECT * FROM borrow_history WHERE borrow_id = $1 FOR UPDATE',
      [input.borrowId]
    );
    const record = rows[0];
    if (!record) return { status: 'not_found' };
    if (record.status === 'returned') return { status: 'already_returned' };

    const blockedUntilReceipt = [
      'lost_pending_admin',
      'damaged_pending_admin',
      'lost_resolved',
      'damaged_resolved',
    ];
    if (blockedUntilReceipt.includes(record.status)) {
      return { status: 'blocked_lost_damaged' };
    }

    const isReceiptStage =
      record.status === 'lost_receipt_submitted' || record.status === 'damaged_receipt_submitted';
    if (isReceiptStage && input.actorRole !== 'admin') {
      return { status: 'admin_only_receipt' };
    }
    if (input.actorRole !== 'admin' && record.requester_id !== input.actorId) {
      return { status: 'forbidden' };
    }

    const todayStr = getTodayDateString();
    const wasLost = record.status === 'lost_receipt_submitted';
    const fine =
      isReceiptStage && record.settlement_amount != null
        ? Number(record.settlement_amount)
        : calculateOverdueFine(record.due_date, todayStr);

    const { rows: updatedRows } = await client.query<BorrowHistory>(
      `UPDATE borrow_history
       SET returned_date = $1, fine = $2, status = 'returned'
       WHERE borrow_id = $3
       RETURNING *`,
      [todayStr, fine, input.borrowId]
    );

    if (!wasLost) {
      await client.query(
        `UPDATE books
         SET available_quantity = available_quantity + 1, status = 'available'
         WHERE book_id = $1`,
        [record.book_id]
      );
    }

    const { rows: bookRows } = await client.query<{ book_title: string }>(
      'SELECT book_title FROM books WHERE book_id = $1',
      [record.book_id]
    );
    const borrower = await resolveBorrowerContact(client, record.requester_role, record.requester_id);

    const actorName =
      input.actorRole === 'admin'
        ? input.actorUsername || 'admin'
        : `${record.requester_role} (${input.actorId})`;

    await logAdminActivity(
      input.actorRole === 'admin' ? input.actorUsername || 'admin' : 'system',
      wasLost ? 'Lost Book Settlement Finalized' : 'Book Returned',
      `Return processed for borrow ID ${input.borrowId} by ${actorName}. Amount charged: ₹${fine}.`,
      client
    );

    return {
      status: 'ok',
      record: updatedRows[0],
      fine,
      wasLost,
      todayStr,
      borrower,
      bookTitle: bookRows[0]?.book_title || 'Unknown Book',
    };
  });
}

// ------------------------------------------------------------------
// Stats, Reports & Reminder Scan
// ------------------------------------------------------------------
export async function getDashboardStats(): Promise<DashboardStats> {
  const [bookRes, studentRes, staffRes, borrowedRes, overdueRes, pendingRes] = await Promise.all([
    pool.query<{ totalbooks: number; availablebooks: number }>(
      `SELECT
         COALESCE(SUM(total_quantity), 0)::int AS totalbooks,
         COALESCE(SUM(available_quantity), 0)::int AS availablebooks
       FROM books`
    ),
    pool.query<{ totalstudents: number }>('SELECT COUNT(*)::int AS totalstudents FROM students'),
    pool.query<{ totalstaffs: number }>('SELECT COUNT(*)::int AS totalstaffs FROM staffs'),
    pool.query<{ borrowedbooks: number }>(
      "SELECT COUNT(*)::int AS borrowedbooks FROM borrow_history WHERE status = 'borrowed'"
    ),
    pool.query<{ overduebooks: number }>(
      "SELECT COUNT(*)::int AS overduebooks FROM borrow_history WHERE status = 'overdue'"
    ),
    pool.query<{ pendingrequests: number }>(
      "SELECT COUNT(*)::int AS pendingrequests FROM borrow_requests WHERE status = 'pending'"
    ),
  ]);

  return {
    totalBooks: bookRes.rows[0].totalbooks,
    availableBooks: bookRes.rows[0].availablebooks,
    borrowedBooks: borrowedRes.rows[0].borrowedbooks,
    pendingRequests: pendingRes.rows[0].pendingrequests,
    overdueBooks: overdueRes.rows[0].overduebooks,
    totalStudents: studentRes.rows[0].totalstudents,
    totalStaffs: staffRes.rows[0].totalstaffs,
  };
}

export async function getAdminReports(): Promise<{
  activityLogs: AdminActivityLog[];
  emailLogs: EmailLog[];
  chartsData: {
    booksAvailableByCategory: { name: string; available: number }[];
    studentsByDepartment: { name: string; count: number }[];
  };
}> {
  const [actRes, emlRes, catRes, depRes] = await Promise.all([
    pool.query<AdminActivityLog>(
      `SELECT log_id, admin_username, action, timestamp::text AS timestamp, details
       FROM activity_logs ORDER BY timestamp DESC LIMIT 50`
    ),
    pool.query<EmailLog>(
      `SELECT log_id, to_email, subject, body, sent_date::text AS sent_date, type
       FROM email_logs ORDER BY sent_date DESC LIMIT 50`
    ),
    pool.query<{ name: string; available: number }>(
      `SELECT category AS name, COALESCE(SUM(available_quantity), 0)::int AS available
       FROM books GROUP BY category ORDER BY available DESC`
    ),
    pool.query<{ name: string; count: number }>(
      `SELECT COALESCE(NULLIF(department, ''), 'Unknown') AS name, COUNT(*)::int AS count
       FROM students
       GROUP BY COALESCE(NULLIF(department, ''), 'Unknown')
       ORDER BY count DESC`
    ),
  ]);

  return {
    activityLogs: actRes.rows,
    emailLogs: emlRes.rows,
    chartsData: {
      booksAvailableByCategory: catRes.rows,
      studentsByDepartment: depRes.rows,
    },
  };
}

export interface ReminderDispatchItem {
  email: string;
  name: string;
  bookTitle: string;
  dueDate: string;
  daysLeft: number;
  fine: number;
  type: 'reminder_overdue' | 'reminder_due';
}

export async function scanAndUpdateOverdueLoans(scope?: {
  role: RequesterRole;
  userId: string;
}): Promise<{ overdueMarked: number; notifications: ReminderDispatchItem[] }> {
  return withTransaction(async (client) => {
    const params: any[] = [];
    let scopeFilter = '';
    if (scope) {
      params.push(scope.role, scope.userId);
      scopeFilter = 'AND bh.requester_role = $1 AND bh.requester_id = $2';
    }

    const { rows } = await client.query<{
      borrow_id: string;
      requester_role: RequesterRole;
      requester_id: string;
      due_date: string;
      status: string;
      book_title: string;
      recipient_name: string | null;
      recipient_email: string | null;
    }>(
      `SELECT
         bh.borrow_id,
         bh.requester_role,
         bh.requester_id,
         bh.due_date::text AS due_date,
         bh.status,
         b.book_title,
         COALESCE(s.name, st.name) AS recipient_name,
         COALESCE(s.email, st.email) AS recipient_email
       FROM borrow_history bh
       JOIN books b ON b.book_id = bh.book_id
       LEFT JOIN students s ON bh.requester_role = 'student' AND s.student_id = bh.requester_id
       LEFT JOIN staffs st ON bh.requester_role = 'staff' AND st.staff_id = bh.requester_id
       WHERE bh.status IN ('borrowed', 'overdue') ${scopeFilter}
       FOR UPDATE OF bh`,
      params
    );

    const todayStr = getTodayDateString();
    let overdueMarked = 0;
    const notifications: ReminderDispatchItem[] = [];

    for (const row of rows) {
      if (!row.recipient_email || !row.recipient_name) continue;

      // Positive if days remain until due_date; negative if past due_date
      const daysLeft = calculateDateDiffDays(todayStr, row.due_date);

      if (daysLeft < 0) {
        const fine = calculateOverdueFine(row.due_date, todayStr);
        if (row.status !== 'overdue') {
          overdueMarked += 1;
        }
        await client.query(
          "UPDATE borrow_history SET status = 'overdue', fine = $1 WHERE borrow_id = $2",
          [fine, row.borrow_id]
        );

        notifications.push({
          email: row.recipient_email,
          name: row.recipient_name,
          bookTitle: row.book_title,
          dueDate: row.due_date,
          daysLeft,
          fine,
          type: 'reminder_overdue',
        });
      } else if (daysLeft <= 5) {
        notifications.push({
          email: row.recipient_email,
          name: row.recipient_name,
          bookTitle: row.book_title,
          dueDate: row.due_date,
          daysLeft,
          fine: 0,
          type: 'reminder_due',
        });
      }
    }

    return { overdueMarked, notifications };
  });
}
