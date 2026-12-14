var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server.ts
var import_express7 = __toESM(require("express"), 1);
var import_path3 = __toESM(require("path"), 1);
var import_dotenv3 = __toESM(require("dotenv"), 1);
var import_vite = require("vite");

// src/serverApp.ts
var import_express6 = __toESM(require("express"), 1);
var import_path2 = __toESM(require("path"), 1);
var import_dotenv2 = __toESM(require("dotenv"), 1);

// src/db/connection.ts
var import_pg = require("pg");
var import_dotenv = __toESM(require("dotenv"), 1);
import_dotenv.default.config();
import_pg.types.setTypeParser(1082, (val) => val);
import_pg.types.setTypeParser(1700, (val) => parseFloat(val));
import_pg.types.setTypeParser(20, (val) => parseInt(val, 10));
var connectionString = process.env.DATABASE_URL?.trim();
var requiresSsl = Boolean(connectionString?.includes("sslmode=require")) || Boolean(connectionString?.includes("neon.tech")) || process.env.DB_SSL === "true";
var pool = new import_pg.Pool(
  connectionString ? {
    connectionString,
    ssl: requiresSsl ? { rejectUnauthorized: false } : void 0,
    max: 10,
    idleTimeoutMillis: 3e4,
    connectionTimeoutMillis: 1e4
  } : {
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || "postgres",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "library_management",
    ssl: requiresSsl ? { rejectUnauthorized: false } : void 0,
    max: 10
  }
);
pool.on("error", (err) => {
  console.error("[PostgreSQL] Unexpected idle client error:", err);
});
async function testConnection() {
  const client = await pool.connect();
  try {
    await client.query("SELECT 1");
    console.log("[PostgreSQL] Connected successfully to Neon/PostgreSQL database.");
  } finally {
    client.release();
  }
}
async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
var connection_default = pool;

// src/db/dbManager.ts
var import_crypto = __toESM(require("crypto"), 1);
var import_bcryptjs = __toESM(require("bcryptjs"), 1);

// src/db/schema.ts
async function ensureSchema() {
  await connection_default.query(`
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
  await connection_default.query(`
    ALTER TABLE borrow_history
      ADD COLUMN IF NOT EXISTS receipt_public_id VARCHAR(255);
  `);
  await connection_default.query(`
    CREATE INDEX IF NOT EXISTS idx_borrow_requests_requester ON borrow_requests (requester_role, requester_id);
    CREATE INDEX IF NOT EXISTS idx_borrow_requests_status ON borrow_requests (status);
    CREATE INDEX IF NOT EXISTS idx_borrow_history_requester ON borrow_history (requester_role, requester_id);
    CREATE INDEX IF NOT EXISTS idx_borrow_history_status ON borrow_history (status);
    CREATE INDEX IF NOT EXISTS idx_email_logs_recipient ON email_logs (LOWER(to_email), sent_date DESC);
    CREATE INDEX IF NOT EXISTS idx_activity_logs_timestamp ON activity_logs (timestamp DESC);
  `);
}

// src/constants.ts
var UG_DEPARTMENTS = [
  "B.Sc IT",
  "B.Sc CS",
  "B.Sc CSDA",
  "B.Sc AIML",
  "B.Sc CSHM",
  "B.Com CA",
  "B.Com PA",
  "B.Com",
  "BBA CA"
];
var PG_DEPARTMENTS = ["MBA", "M.Sc", "M.COM"];
var STAFF_EXTRA_DEPARTMENTS = [
  "B.Com IT",
  "Catering",
  "Library Administration"
];
var ALL_VALID_DEPARTMENTS = Array.from(
  /* @__PURE__ */ new Set([
    ...UG_DEPARTMENTS,
    ...PG_DEPARTMENTS,
    ...STAFF_EXTRA_DEPARTMENTS
  ])
);
var MAX_BORROW_DAYS = 15;
var DAILY_OVERDUE_FINE_INR = 5;
var DEFAULT_BOOK_COVER = "https://images.unsplash.com/photo-1543002588-bfa74002ed7e?w=200";
var DEFAULT_PROFILE_PHOTO = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150";

// src/db/dbManager.ts
function generateId(prefix) {
  return `${prefix}_${import_crypto.default.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}
function parseCalendarDateUtcMs(dateStr) {
  const [y, m, d] = dateStr.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}
function getTodayDateString() {
  const now = /* @__PURE__ */ new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function calculateDateDiffDays(startDateStr, endDateStr) {
  const msPerDay = 1e3 * 60 * 60 * 24;
  return Math.ceil((parseCalendarDateUtcMs(endDateStr) - parseCalendarDateUtcMs(startDateStr)) / msPerDay);
}
function calculateOverdueFine(dueDateStr, returnedDateStr) {
  const endStr = returnedDateStr || getTodayDateString();
  const overdueDays = calculateDateDiffDays(dueDateStr, endStr);
  return overdueDays > 0 ? overdueDays * DAILY_OVERDUE_FINE_INR : 0;
}
async function initDb() {
  await ensureSchema();
  const { rows: adminRows } = await connection_default.query(
    "SELECT COUNT(*) AS count FROM admins"
  );
  if (adminRows[0].count === 0) {
    const hashedAdminPassword = import_bcryptjs.default.hashSync("sanlib", import_bcryptjs.default.genSaltSync(10));
    await connection_default.query(
      "INSERT INTO admins (admin_id, username, password) VALUES ($1, $2, $3) ON CONFLICT (username) DO NOTHING",
      ["adm_1", "sankaralibraryadmin@sankara.ac.in", hashedAdminPassword]
    );
    await logAdminActivity(
      "sankaralibraryadmin@sankara.ac.in",
      "System Initialized",
      "Library management database initialized on PostgreSQL."
    );
  }
  const { rows: staffRows } = await connection_default.query(
    "SELECT COUNT(*) AS count FROM staffs"
  );
  if (staffRows[0].count === 0) {
    const hashedStaffPassword = import_bcryptjs.default.hashSync("sanlib", import_bcryptjs.default.genSaltSync(10));
    await connection_default.query(
      "INSERT INTO staffs (staff_id, email, name, password, department) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (email) DO NOTHING",
      ["stf_1", "librarystaff@sankara.ac.in", "Library Staff", hashedStaffPassword, "Library Administration"]
    );
  }
}
async function logAdminActivity(adminUsername, action, details, client) {
  const runner = client || connection_default;
  await runner.query(
    `INSERT INTO activity_logs (log_id, admin_username, action, timestamp, details)
     VALUES ($1, $2, $3, NOW(), $4)`,
    [generateId("act"), adminUsername, action, details]
  );
}
async function createEmailLog(entry) {
  const logId = generateId("eml");
  const { rows } = await connection_default.query(
    `INSERT INTO email_logs (log_id, to_email, subject, body, sent_date, type)
     VALUES ($1, $2, $3, $4, NOW(), $5)
     RETURNING log_id, to_email, subject, body, sent_date::text AS sent_date, type`,
    [logId, entry.to_email, entry.subject, entry.body, entry.type]
  );
  return rows[0];
}
async function listEmailsByRecipient(email) {
  const { rows } = await connection_default.query(
    `SELECT log_id, to_email, subject, body, sent_date::text AS sent_date, type
     FROM email_logs
     WHERE LOWER(to_email) = LOWER($1)
     ORDER BY sent_date DESC
     LIMIT 50`,
    [email]
  );
  return rows;
}
async function findAdminByUsername(username) {
  const { rows } = await connection_default.query(
    "SELECT admin_id, username, password FROM admins WHERE LOWER(username) = LOWER($1) LIMIT 1",
    [username]
  );
  return rows[0] || null;
}
async function findAdminById(adminId) {
  const { rows } = await connection_default.query(
    "SELECT admin_id, username FROM admins WHERE admin_id = $1 LIMIT 1",
    [adminId]
  );
  return rows[0] || null;
}
async function findDefaultAdminForDev() {
  const { rows } = await connection_default.query(
    "SELECT admin_id, username FROM admins ORDER BY admin_id ASC LIMIT 1"
  );
  return rows[0] || null;
}
async function findOrCreateDevStudent() {
  const existing = await findStudentByRegisterNumber("CS202601");
  if (existing) {
    const { password: _, ...studentData } = existing;
    return studentData;
  }
  const passwordHash = import_bcryptjs.default.hashSync("sanlib", import_bcryptjs.default.genSaltSync(10));
  return createStudent({
    register_number: "CS202601",
    name: "Demo Student",
    department: "B.Sc IT",
    year: "Second Year",
    email: "demostudent@sankara.ac.in",
    phone: "9876543210",
    passwordHash
  });
}
async function findOrCreateDevStaff() {
  const existing = await findStaffByEmail("librarystaff@sankara.ac.in");
  if (existing) {
    const { password: _2, ...staffData2 } = existing;
    return staffData2;
  }
  const passwordHash = import_bcryptjs.default.hashSync("sanlib", import_bcryptjs.default.genSaltSync(10));
  const created = await createStaff({
    email: "librarystaff@sankara.ac.in",
    name: "Library Staff",
    passwordHash,
    department: "Library Administration"
  });
  const { password: _, ...staffData } = created;
  return staffData;
}
async function findStudentById(studentId) {
  const { rows } = await connection_default.query(
    `SELECT student_id, register_number, name, department, year, email, phone, profile_photo
     FROM students WHERE student_id = $1 LIMIT 1`,
    [studentId]
  );
  return rows[0] || null;
}
async function findStudentByRegisterNumber(registerNumber) {
  const { rows } = await connection_default.query(
    `SELECT student_id, register_number, name, department, year, email, phone, password, profile_photo
     FROM students WHERE LOWER(register_number) = LOWER($1) LIMIT 1`,
    [registerNumber]
  );
  return rows[0] || null;
}
async function findStudentByRegisterOrEmail(registerNumber, email) {
  const { rows } = await connection_default.query(
    `SELECT EXISTS (
       SELECT 1 FROM students
       WHERE LOWER(register_number) = LOWER($1) OR LOWER(email) = LOWER($2)
     ) AS exists`,
    [registerNumber, email]
  );
  return rows[0].exists;
}
async function createStudent(input) {
  const studentId = generateId("std");
  const { rows } = await connection_default.query(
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
      input.phone || "",
      input.passwordHash,
      input.profile_photo || DEFAULT_PROFILE_PHOTO
    ]
  );
  return rows[0];
}
async function findStaffById(staffId) {
  const { rows } = await connection_default.query(
    "SELECT staff_id, email, name, department FROM staffs WHERE staff_id = $1 LIMIT 1",
    [staffId]
  );
  return rows[0] || null;
}
async function findStaffByEmail(email) {
  const { rows } = await connection_default.query(
    "SELECT staff_id, email, name, password, department FROM staffs WHERE LOWER(email) = LOWER($1) LIMIT 1",
    [email]
  );
  return rows[0] || null;
}
async function createStaff(input) {
  const staffId = generateId("stf");
  const { rows } = await connection_default.query(
    `INSERT INTO staffs (staff_id, email, name, password, department)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING staff_id, email, name, password, department`,
    [staffId, input.email.toLowerCase(), input.name, input.passwordHash, input.department]
  );
  return rows[0];
}
async function updateStaffDepartment(staffId, department) {
  await connection_default.query("UPDATE staffs SET department = $1 WHERE staff_id = $2", [department, staffId]);
}
async function listStudentsWithStats() {
  const { rows } = await connection_default.query(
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
async function listStaffsWithStats() {
  const { rows } = await connection_default.query(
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
var BOOK_SELECT_COLUMNS = `
  book_id, book_title, author, publisher, category, isbn AS "ISBN",
  total_quantity, available_quantity, shelf_number, status, book_cover, qr_code
`;
async function queryBooks(filters) {
  const conditions = [];
  const params = [];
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
  if (filters.availability === "available") {
    conditions.push("available_quantity > 0");
  } else if (filters.availability === "out_of_stock") {
    conditions.push("available_quantity = 0");
  }
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const { rows } = await connection_default.query(
    `SELECT ${BOOK_SELECT_COLUMNS} FROM books ${whereClause} ORDER BY book_title ASC`,
    params
  );
  return rows;
}
async function findBookByIsbn(isbn) {
  const { rows } = await connection_default.query(
    "SELECT EXISTS (SELECT 1 FROM books WHERE isbn = $1) AS exists",
    [isbn]
  );
  return rows[0].exists;
}
async function createBook(input, adminUsername) {
  return withTransaction(async (client) => {
    const qty = Number(input.total_quantity);
    const isbn = input.ISBN || "";
    const shelf = input.shelf_number || "";
    const bookId = generateId("bk");
    const { rows } = await client.query(
      `INSERT INTO books (
         book_id, book_title, author, publisher, category, isbn,
         total_quantity, available_quantity, shelf_number, status, book_cover, qr_code
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING ${BOOK_SELECT_COLUMNS}`,
      [
        bookId,
        input.book_title,
        input.author || "",
        input.publisher || "Unknown Publisher",
        input.category,
        isbn,
        qty,
        qty,
        shelf,
        qty > 0 ? "available" : "out_of_stock",
        input.book_cover || DEFAULT_BOOK_COVER,
        `${isbn || "NO-ISBN"}-${shelf || "NO-SHELF"}`
      ]
    );
    await logAdminActivity(
      adminUsername,
      "Added Book",
      `Added book "${input.book_title}" by ${input.author || "Unknown"} to shelf ${shelf}.`,
      client
    );
    return rows[0];
  });
}
async function updateBook(bookId, input, adminUsername) {
  return withTransaction(async (client) => {
    const { rows: existingRows } = await client.query(
      `SELECT ${BOOK_SELECT_COLUMNS} FROM books WHERE book_id = $1 FOR UPDATE`,
      [bookId]
    );
    const current = existingRows[0];
    if (!current) return { status: "not_found" };
    const nextTotal = Number(input.total_quantity);
    const diff = nextTotal - current.total_quantity;
    const nextAvailable = current.available_quantity + diff;
    if (nextAvailable < 0) return { status: "invalid_quantity" };
    const { rows } = await client.query(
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
        nextAvailable > 0 ? "available" : "out_of_stock",
        input.book_cover || current.book_cover,
        bookId
      ]
    );
    await logAdminActivity(
      adminUsername,
      "Edited Book",
      `Edited book details for "${rows[0].book_title}" (ID: ${bookId}).`,
      client
    );
    return { status: "ok", book: rows[0] };
  });
}
async function deleteBook(bookId, adminUsername) {
  return withTransaction(async (client) => {
    const { rows: bookRows } = await client.query(
      "SELECT book_title FROM books WHERE book_id = $1 FOR UPDATE",
      [bookId]
    );
    if (!bookRows[0]) return "not_found";
    const { rows: activeRows } = await client.query(
      `SELECT EXISTS (
         SELECT 1 FROM borrow_history
         WHERE book_id = $1 AND status IN ('borrowed', 'overdue', 'lost_pending_admin', 'damaged_pending_admin', 'lost_resolved', 'damaged_resolved', 'lost_receipt_submitted', 'damaged_receipt_submitted')
       ) AS exists`,
      [bookId]
    );
    if (activeRows[0].exists) return "active_borrows";
    await client.query("DELETE FROM books WHERE book_id = $1", [bookId]);
    await logAdminActivity(
      adminUsername,
      "Deleted Book",
      `Deleted book "${bookRows[0].book_title}" from system.`,
      client
    );
    return "ok";
  });
}
async function listRequests(scope) {
  const params = [];
  let whereClause = "";
  if (scope) {
    params.push(scope.role, scope.userId);
    whereClause = "WHERE br.requester_role = $1 AND br.requester_id = $2";
  }
  const { rows } = await connection_default.query(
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
    book_title: r.book_title || "Unknown Book"
  }));
}
async function createRequest(input) {
  const { rows: bookRows } = await connection_default.query(
    "SELECT available_quantity FROM books WHERE book_id = $1",
    [input.bookId]
  );
  if (!bookRows[0]) return { status: "book_not_found" };
  if (bookRows[0].available_quantity <= 0) return { status: "out_of_stock" };
  const { rows: dupReq } = await connection_default.query(
    `SELECT EXISTS (
       SELECT 1 FROM borrow_requests
       WHERE requester_role = $1 AND requester_id = $2 AND book_id = $3 AND status = 'pending'
     ) AS exists`,
    [input.requesterRole, input.requesterId, input.bookId]
  );
  if (dupReq[0].exists) return { status: "already_requested" };
  const { rows: activeLoan } = await connection_default.query(
    `SELECT EXISTS (
       SELECT 1 FROM borrow_history
       WHERE requester_role = $1 AND requester_id = $2 AND book_id = $3 AND status IN ('borrowed', 'overdue')
     ) AS exists`,
    [input.requesterRole, input.requesterId, input.bookId]
  );
  if (activeLoan[0].exists) return { status: "already_borrowed" };
  const requestId = generateId("req");
  const todayStr = getTodayDateString();
  const { rows } = await connection_default.query(
    `INSERT INTO borrow_requests (
       request_id, requester_role, requester_id, book_id, request_date, borrow_date, return_date, status
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
     RETURNING request_id, requester_role, requester_id, requester_id AS student_id, book_id,
               request_date::text AS request_date, borrow_date::text AS borrow_date,
               return_date::text AS return_date, status`,
    [requestId, input.requesterRole, input.requesterId, input.bookId, todayStr, input.borrowDate, input.returnDate]
  );
  return { status: "ok", request: rows[0] };
}
async function resolveBorrowerContact(client, role, requesterId) {
  if (role === "student") {
    const { rows: rows2 } = await client.query(
      "SELECT name, email FROM students WHERE student_id = $1",
      [requesterId]
    );
    return rows2[0] || null;
  }
  const { rows } = await client.query(
    "SELECT name, email FROM staffs WHERE staff_id = $1",
    [requesterId]
  );
  return rows[0] || null;
}
async function approveRequest(requestId, adminUsername) {
  return withTransaction(async (client) => {
    const { rows: reqRows } = await client.query(
      `SELECT request_id, requester_role, requester_id, book_id,
              request_date::text AS request_date, borrow_date::text AS borrow_date,
              return_date::text AS return_date, status
       FROM borrow_requests WHERE request_id = $1 FOR UPDATE`,
      [requestId]
    );
    const request = reqRows[0];
    if (!request) return { status: "not_found" };
    if (request.status !== "pending") return { status: "already_processed" };
    const { rows: bookRows } = await client.query(
      `SELECT ${BOOK_SELECT_COLUMNS} FROM books WHERE book_id = $1 FOR UPDATE`,
      [request.book_id]
    );
    const book = bookRows[0];
    if (!book) return { status: "book_not_found" };
    if (book.available_quantity <= 0) return { status: "out_of_stock" };
    const nextAvailable = book.available_quantity - 1;
    await client.query(
      "UPDATE books SET available_quantity = $1, status = $2 WHERE book_id = $3",
      [nextAvailable, nextAvailable === 0 ? "out_of_stock" : "available", book.book_id]
    );
    const { rows: updatedReqRows } = await client.query(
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
        generateId("bor"),
        request.requester_role,
        request.requester_id,
        request.book_id,
        request.borrow_date,
        request.return_date
      ]
    );
    await logAdminActivity(
      adminUsername,
      "Approved Request",
      `Approved borrow request ${requestId} for ${request.requester_role} ${request.requester_id} on "${book.book_title}".`,
      client
    );
    const borrower = await resolveBorrowerContact(client, request.requester_role, request.requester_id);
    return {
      status: "ok",
      request: updatedReqRows[0],
      borrower,
      bookTitle: book.book_title,
      shelfNumber: book.shelf_number
    };
  });
}
async function rejectRequest(requestId, remark, adminUsername) {
  return withTransaction(async (client) => {
    const { rows: reqRows } = await client.query(
      `SELECT request_id, requester_role, requester_id, book_id, status
       FROM borrow_requests WHERE request_id = $1 FOR UPDATE`,
      [requestId]
    );
    const request = reqRows[0];
    if (!request) return { status: "not_found" };
    if (request.status !== "pending") return { status: "already_processed" };
    const finalRemark = remark || "Rejected by Library Administration";
    const { rows: updatedReqRows } = await client.query(
      `UPDATE borrow_requests SET status = 'rejected', admin_remark = $1 WHERE request_id = $2
       RETURNING request_id, requester_role, requester_id, requester_id AS student_id, book_id,
                 request_date::text AS request_date, borrow_date::text AS borrow_date,
                 return_date::text AS return_date, status, admin_remark`,
      [finalRemark, requestId]
    );
    const { rows: bookRows } = await client.query(
      "SELECT book_title FROM books WHERE book_id = $1",
      [request.book_id]
    );
    const borrower = await resolveBorrowerContact(client, request.requester_role, request.requester_id);
    await logAdminActivity(
      adminUsername,
      "Rejected Request",
      `Rejected borrow request ${requestId} for ${request.requester_role} ${request.requester_id}. Remarks: ${finalRemark}`,
      client
    );
    return {
      status: "ok",
      request: updatedReqRows[0],
      borrower,
      bookTitle: bookRows[0]?.book_title || "Unknown Book"
    };
  });
}
async function listHistory(scope) {
  const params = [];
  let whereClause = "";
  if (scope) {
    params.push(scope.role, scope.userId);
    whereClause = "WHERE bh.requester_role = $1 AND bh.requester_id = $2";
  }
  const { rows } = await connection_default.query(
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
    book_title: h.book_title || "Unknown Book"
  }));
}
async function reportLostOrDamaged(input) {
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      "SELECT * FROM borrow_history WHERE borrow_id = $1 FOR UPDATE",
      [input.borrowId]
    );
    const record = rows[0];
    if (!record) return { status: "not_found" };
    if (record.requester_id !== input.requesterId) return { status: "forbidden" };
    if (["returned", "lost_resolved", "damaged_resolved"].includes(record.status)) {
      return { status: "already_settled" };
    }
    if (record.status !== "borrowed" && record.status !== "overdue") {
      return { status: "not_active" };
    }
    const nextStatus = input.reportType === "lost" ? "lost_pending_admin" : "damaged_pending_admin";
    const { rows: updatedRows } = await client.query(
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
    const { rows: bookRows } = await client.query(
      "SELECT book_title FROM books WHERE book_id = $1",
      [record.book_id]
    );
    const borrower = await resolveBorrowerContact(client, record.requester_role, record.requester_id);
    return {
      status: "ok",
      record: updatedRows[0],
      borrower,
      bookTitle: bookRows[0]?.book_title || "Unknown Book"
    };
  });
}
async function resolveLostOrDamaged(input) {
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      "SELECT * FROM borrow_history WHERE borrow_id = $1 FOR UPDATE",
      [input.borrowId]
    );
    const record = rows[0];
    if (!record) return { status: "not_found" };
    if (record.status !== "lost_pending_admin" && record.status !== "damaged_pending_admin") {
      return { status: "not_pending" };
    }
    const isLost = record.status === "lost_pending_admin";
    const nextStatus = isLost ? "lost_resolved" : "damaged_resolved";
    const { rows: updatedRows } = await client.query(
      `UPDATE borrow_history
       SET settlement_amount = $1,
           settlement_apology_message = $2,
           fine = $1,
           status = $3
       WHERE borrow_id = $4
       RETURNING *`,
      [input.settlementAmount, input.apologyMessage, nextStatus, input.borrowId]
    );
    const { rows: bookRows } = await client.query(
      "SELECT book_title FROM books WHERE book_id = $1",
      [record.book_id]
    );
    const borrower = await resolveBorrowerContact(client, record.requester_role, record.requester_id);
    await logAdminActivity(
      input.adminUsername,
      "Resolved Lost/Damaged Report",
      `Resolved borrow ID ${input.borrowId} as ${isLost ? "lost" : "damaged"} with settlement \u20B9${input.settlementAmount}.`,
      client
    );
    return {
      status: "ok",
      record: updatedRows[0],
      borrower,
      bookTitle: bookRows[0]?.book_title || "Unknown Book",
      isLost
    };
  });
}
async function submitPaymentReceipt(input) {
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      "SELECT * FROM borrow_history WHERE borrow_id = $1 FOR UPDATE",
      [input.borrowId]
    );
    const record = rows[0];
    if (!record) return { status: "not_found" };
    if (record.requester_id !== input.requesterId) return { status: "forbidden" };
    if (record.status !== "lost_resolved" && record.status !== "damaged_resolved") {
      return { status: "not_resolved" };
    }
    const nextStatus = record.status === "lost_resolved" ? "lost_receipt_submitted" : "damaged_receipt_submitted";
    const { rows: updatedRows } = await client.query(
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
        input.borrowId
      ]
    );
    const { rows: bookRows } = await client.query(
      "SELECT book_title FROM books WHERE book_id = $1",
      [record.book_id]
    );
    const methodLabel = input.paymentMethod === "paid" ? "receipt photo" : input.paymentMethod === "salary_deduction" ? "salary deduction request" : "semester fees payment request";
    await logAdminActivity(
      "system",
      "Payment Receipt Submitted",
      `Borrower submitted ${methodLabel} for borrow ID ${input.borrowId}${bookRows[0] ? ` ("${bookRows[0].book_title}")` : ""}. Awaiting admin verification.`,
      client
    );
    return { status: "ok", record: updatedRows[0] };
  });
}
async function processBookReturn(input) {
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      "SELECT * FROM borrow_history WHERE borrow_id = $1 FOR UPDATE",
      [input.borrowId]
    );
    const record = rows[0];
    if (!record) return { status: "not_found" };
    if (record.status === "returned") return { status: "already_returned" };
    const blockedUntilReceipt = [
      "lost_pending_admin",
      "damaged_pending_admin",
      "lost_resolved",
      "damaged_resolved"
    ];
    if (blockedUntilReceipt.includes(record.status)) {
      return { status: "blocked_lost_damaged" };
    }
    const isReceiptStage = record.status === "lost_receipt_submitted" || record.status === "damaged_receipt_submitted";
    if (isReceiptStage && input.actorRole !== "admin") {
      return { status: "admin_only_receipt" };
    }
    if (input.actorRole !== "admin" && record.requester_id !== input.actorId) {
      return { status: "forbidden" };
    }
    const todayStr = getTodayDateString();
    const wasLost = record.status === "lost_receipt_submitted";
    const fine = isReceiptStage && record.settlement_amount != null ? Number(record.settlement_amount) : calculateOverdueFine(record.due_date, todayStr);
    const { rows: updatedRows } = await client.query(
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
    const { rows: bookRows } = await client.query(
      "SELECT book_title FROM books WHERE book_id = $1",
      [record.book_id]
    );
    const borrower = await resolveBorrowerContact(client, record.requester_role, record.requester_id);
    const actorName = input.actorRole === "admin" ? input.actorUsername || "admin" : `${record.requester_role} (${input.actorId})`;
    await logAdminActivity(
      input.actorRole === "admin" ? input.actorUsername || "admin" : "system",
      wasLost ? "Lost Book Settlement Finalized" : "Book Returned",
      `Return processed for borrow ID ${input.borrowId} by ${actorName}. Amount charged: \u20B9${fine}.`,
      client
    );
    return {
      status: "ok",
      record: updatedRows[0],
      fine,
      wasLost,
      todayStr,
      borrower,
      bookTitle: bookRows[0]?.book_title || "Unknown Book"
    };
  });
}
async function getDashboardStats() {
  const [bookRes, studentRes, staffRes, borrowedRes, overdueRes, pendingRes] = await Promise.all([
    connection_default.query(
      `SELECT
         COALESCE(SUM(total_quantity), 0)::int AS totalbooks,
         COALESCE(SUM(available_quantity), 0)::int AS availablebooks
       FROM books`
    ),
    connection_default.query("SELECT COUNT(*)::int AS totalstudents FROM students"),
    connection_default.query("SELECT COUNT(*)::int AS totalstaffs FROM staffs"),
    connection_default.query(
      "SELECT COUNT(*)::int AS borrowedbooks FROM borrow_history WHERE status = 'borrowed'"
    ),
    connection_default.query(
      "SELECT COUNT(*)::int AS overduebooks FROM borrow_history WHERE status = 'overdue'"
    ),
    connection_default.query(
      "SELECT COUNT(*)::int AS pendingrequests FROM borrow_requests WHERE status = 'pending'"
    )
  ]);
  return {
    totalBooks: bookRes.rows[0].totalbooks,
    availableBooks: bookRes.rows[0].availablebooks,
    borrowedBooks: borrowedRes.rows[0].borrowedbooks,
    pendingRequests: pendingRes.rows[0].pendingrequests,
    overdueBooks: overdueRes.rows[0].overduebooks,
    totalStudents: studentRes.rows[0].totalstudents,
    totalStaffs: staffRes.rows[0].totalstaffs
  };
}
async function getAdminReports() {
  const [actRes, emlRes, catRes, depRes] = await Promise.all([
    connection_default.query(
      `SELECT log_id, admin_username, action, timestamp::text AS timestamp, details
       FROM activity_logs ORDER BY timestamp DESC LIMIT 50`
    ),
    connection_default.query(
      `SELECT log_id, to_email, subject, body, sent_date::text AS sent_date, type
       FROM email_logs ORDER BY sent_date DESC LIMIT 50`
    ),
    connection_default.query(
      `SELECT category AS name, COALESCE(SUM(available_quantity), 0)::int AS available
       FROM books GROUP BY category ORDER BY available DESC`
    ),
    connection_default.query(
      `SELECT COALESCE(NULLIF(department, ''), 'Unknown') AS name, COUNT(*)::int AS count
       FROM students
       GROUP BY COALESCE(NULLIF(department, ''), 'Unknown')
       ORDER BY count DESC`
    )
  ]);
  return {
    activityLogs: actRes.rows,
    emailLogs: emlRes.rows,
    chartsData: {
      booksAvailableByCategory: catRes.rows,
      studentsByDepartment: depRes.rows
    }
  };
}
async function scanAndUpdateOverdueLoans(scope) {
  return withTransaction(async (client) => {
    const params = [];
    let scopeFilter = "";
    if (scope) {
      params.push(scope.role, scope.userId);
      scopeFilter = "AND bh.requester_role = $1 AND bh.requester_id = $2";
    }
    const { rows } = await client.query(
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
    const notifications = [];
    for (const row of rows) {
      if (!row.recipient_email || !row.recipient_name) continue;
      const daysLeft = calculateDateDiffDays(todayStr, row.due_date);
      if (daysLeft < 0) {
        const fine = calculateOverdueFine(row.due_date, todayStr);
        if (row.status !== "overdue") {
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
          type: "reminder_overdue"
        });
      } else if (daysLeft <= 5) {
        notifications.push({
          email: row.recipient_email,
          name: row.recipient_name,
          bookTitle: row.book_title,
          dueDate: row.due_date,
          daysLeft,
          fine: 0,
          type: "reminder_due"
        });
      }
    }
    return { overdueMarked, notifications };
  });
}

// src/middleware/auth.ts
var import_jsonwebtoken = __toESM(require("jsonwebtoken"), 1);
var FALLBACK_DEV_SECRET = "lms_dev_secret_key_not_for_production";
function getJwtSecret() {
  const envSecret = process.env.JWT_SECRET?.trim();
  if (envSecret) return envSecret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET environment variable must be set in production.");
  }
  return FALLBACK_DEV_SECRET;
}
function signAuthToken(payload) {
  return import_jsonwebtoken.default.sign(payload, getJwtSecret(), { expiresIn: "7d" });
}
function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(" ")[1];
  if (!token) {
    res.status(401).json({ message: "Authentication token required" });
    return;
  }
  import_jsonwebtoken.default.verify(token, getJwtSecret(), (err, decoded) => {
    if (err || !decoded) {
      res.status(403).json({ message: "Invalid or expired authentication token" });
      return;
    }
    req.user = decoded;
    next();
  });
}
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      const msg = roles.length === 1 && roles[0] === "admin" ? "Administrative privileges required" : `Access restricted to: ${roles.join(", ")}`;
      res.status(403).json({ message: msg });
      return;
    }
    next();
  };
}
var requireAdmin = requireRole("admin");

// src/routes/authRoutes.ts
var import_express = require("express");
var import_bcryptjs2 = __toESM(require("bcryptjs"), 1);
var router = (0, import_express.Router)();
router.post("/student/register", async (req, res) => {
  try {
    const { register_number, name, department, year, email, phone, password, profile_photo } = req.body;
    if (!register_number || !name || !department || !year || !email || !password) {
      res.status(400).json({ message: "Missing required fields for student registration" });
      return;
    }
    const exists = await findStudentByRegisterOrEmail(register_number, email);
    if (exists) {
      res.status(400).json({ message: "Student with this Register Number or Email already exists" });
      return;
    }
    const passwordHash = import_bcryptjs2.default.hashSync(password, import_bcryptjs2.default.genSaltSync(10));
    const newStudent = await createStudent({
      register_number,
      name,
      department,
      year,
      email,
      phone,
      passwordHash,
      profile_photo
    });
    const token = signAuthToken({
      userId: newStudent.student_id,
      role: "student",
      registerNumber: newStudent.register_number,
      name: newStudent.name,
      email: newStudent.email
    });
    res.status(201).json({
      message: "Registration successful",
      token,
      user: { ...newStudent, role: "student" }
    });
  } catch (error) {
    res.status(500).json({ message: error.message || "Registration failed" });
  }
});
router.post("/student/login", async (req, res) => {
  try {
    const { register_number, password } = req.body;
    if (!register_number || !password) {
      res.status(400).json({ message: "Register number and password are required" });
      return;
    }
    const student = await findStudentByRegisterNumber(register_number);
    if (!student || !student.password || !import_bcryptjs2.default.compareSync(password, student.password)) {
      res.status(401).json({ message: "Invalid Register Number or Password" });
      return;
    }
    const token = signAuthToken({
      userId: student.student_id,
      role: "student",
      registerNumber: student.register_number,
      name: student.name,
      email: student.email
    });
    const { password: _, ...studentData } = student;
    res.json({
      message: "Login successful",
      token,
      user: { ...studentData, role: "student" }
    });
  } catch (error) {
    res.status(500).json({ message: error.message || "Login failed" });
  }
});
router.post("/staff/login", async (req, res) => {
  try {
    const { email, password, department } = req.body;
    if (!email || !password) {
      res.status(400).json({ message: "Email and password are required" });
      return;
    }
    const emailStr = String(email).trim().toLowerCase();
    if (!emailStr.endsWith("@sankara.ac.in")) {
      res.status(401).json({ message: "Staff email must be at @sankara.ac.in" });
      return;
    }
    let staff = await findStaffByEmail(emailStr);
    if (!staff) {
      if (!department || !ALL_VALID_DEPARTMENTS.includes(department)) {
        res.status(400).json({ message: "A valid department is required for first-time staff sign-up" });
        return;
      }
      const passwordHash = import_bcryptjs2.default.hashSync(password, import_bcryptjs2.default.genSaltSync(10));
      const derivedName = emailStr.split("@")[0].replace(/[._]/g, " ");
      staff = await createStaff({
        email: emailStr,
        name: derivedName,
        passwordHash,
        department
      });
    } else {
      if (!staff.password || !import_bcryptjs2.default.compareSync(password, staff.password)) {
        res.status(401).json({ message: "Invalid Staff Credentials" });
        return;
      }
      if (department && ALL_VALID_DEPARTMENTS.includes(department) && staff.department !== department) {
        await updateStaffDepartment(staff.staff_id, department);
        staff.department = department;
      }
    }
    const token = signAuthToken({
      userId: staff.staff_id,
      role: "staff",
      email: staff.email,
      name: staff.name
    });
    res.json({
      message: "Staff login successful",
      token,
      user: {
        staff_id: staff.staff_id,
        email: staff.email,
        name: staff.name || null,
        department: staff.department || null,
        role: "staff"
      }
    });
  } catch (error) {
    res.status(500).json({ message: error.message || "Staff login failed" });
  }
});
router.post("/admin/login", async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      res.status(400).json({ message: "Username and password are required" });
      return;
    }
    const admin = await findAdminByUsername(username);
    if (!admin || !admin.password || !import_bcryptjs2.default.compareSync(password, admin.password)) {
      res.status(401).json({ message: "Invalid Admin Credentials" });
      return;
    }
    const token = signAuthToken({
      userId: admin.admin_id,
      role: "admin",
      username: admin.username
    });
    await logAdminActivity(admin.username, "Admin Login", "Admin logged into the portal securely.");
    res.json({
      message: "Admin login successful",
      token,
      user: { username: admin.username, role: "admin" }
    });
  } catch (error) {
    res.status(500).json({ message: error.message || "Admin login failed" });
  }
});
router.post("/dev-login", async (req, res) => {
  if (process.env.NODE_ENV === "production") {
    res.status(404).json({ message: "Not found" });
    return;
  }
  try {
    const { role } = req.body;
    if (role === "admin") {
      const admin = await findDefaultAdminForDev();
      if (!admin) {
        res.status(404).json({ message: "No admin account available for dev login" });
        return;
      }
      const token = signAuthToken({
        userId: admin.admin_id,
        role: "admin",
        username: admin.username
      });
      await logAdminActivity(admin.username, "Admin Login", "Dev quick login into admin portal.");
      res.json({
        message: "Dev admin login successful",
        token,
        user: { username: admin.username, role: "admin" }
      });
      return;
    }
    if (role === "staff") {
      const staff = await findOrCreateDevStaff();
      const token = signAuthToken({
        userId: staff.staff_id,
        role: "staff",
        email: staff.email,
        name: staff.name
      });
      res.json({
        message: "Dev staff login successful",
        token,
        user: { ...staff, department: staff.department || null, role: "staff" }
      });
      return;
    }
    if (role === "student") {
      const student = await findOrCreateDevStudent();
      const token = signAuthToken({
        userId: student.student_id,
        role: "student",
        registerNumber: student.register_number,
        name: student.name,
        email: student.email
      });
      res.json({
        message: "Dev student login successful",
        token,
        user: { ...student, role: "student" }
      });
      return;
    }
    res.status(400).json({ message: "Invalid role for dev login" });
  } catch (error) {
    res.status(500).json({ message: error.message || "Dev login failed" });
  }
});
router.get("/me", authenticateToken, async (req, res) => {
  try {
    const user = req.user;
    if (!user) {
      res.status(401).json({ message: "Unauthorized" });
      return;
    }
    if (user.role === "admin") {
      const admin = await findAdminById(user.userId);
      if (!admin) {
        res.status(404).json({ message: "Admin account not found" });
        return;
      }
      res.json({ user: { username: admin.username, role: "admin" } });
      return;
    }
    if (user.role === "staff") {
      const staff = await findStaffById(user.userId);
      if (!staff) {
        res.status(404).json({ message: "Staff profile not found" });
        return;
      }
      res.json({ user: { ...staff, department: staff.department || null, role: "staff" } });
      return;
    }
    const student = await findStudentById(user.userId);
    if (!student) {
      res.status(404).json({ message: "Student profile not found" });
      return;
    }
    res.json({ user: { ...student, role: "student" } });
  } catch (error) {
    res.status(500).json({ message: error.message || "Failed to authenticate user session" });
  }
});
var authRoutes_default = router;

// src/routes/bookRoutes.ts
var import_express2 = require("express");
var router2 = (0, import_express2.Router)();
router2.get("/", async (req, res) => {
  try {
    const { search, category, author, department, availability } = req.query;
    const books = await queryBooks({
      search: typeof search === "string" ? search : void 0,
      category: typeof category === "string" ? category : void 0,
      author: typeof author === "string" ? author : void 0,
      department: typeof department === "string" ? department : void 0,
      availability: typeof availability === "string" ? availability : void 0
    });
    res.json(books);
  } catch (error) {
    res.status(500).json({ message: "Failed to retrieve books" });
  }
});
router2.post("/", authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { book_title, author, publisher, category, ISBN, total_quantity, shelf_number, book_cover } = req.body;
    if (!book_title || !category || total_quantity === void 0 || Number(total_quantity) < 1) {
      res.status(400).json({ message: "Title, category, and a valid quantity are required" });
      return;
    }
    if (ISBN && await findBookByIsbn(ISBN)) {
      res.status(400).json({ message: "A book with this ISBN already exists" });
      return;
    }
    const book = await createBook(
      {
        book_title,
        author,
        publisher,
        category,
        ISBN,
        total_quantity: Number(total_quantity),
        shelf_number,
        book_cover
      },
      req.user.username
    );
    res.status(201).json({ message: "Book added successfully", book });
  } catch (error) {
    res.status(500).json({ message: error.message || "Failed to add book" });
  }
});
router2.put("/:id", authenticateToken, requireAdmin, async (req, res) => {
  try {
    const bookId = req.params.id;
    const { book_title, author, publisher, category, ISBN, total_quantity, shelf_number, book_cover } = req.body;
    const result = await updateBook(
      bookId,
      {
        book_title,
        author,
        publisher,
        category,
        ISBN,
        total_quantity: Number(total_quantity),
        shelf_number,
        book_cover
      },
      req.user.username
    );
    if (result.status === "not_found") {
      res.status(404).json({ message: "Book not found" });
      return;
    }
    if (result.status === "invalid_quantity") {
      res.status(400).json({ message: "Cannot decrease total quantity below currently borrowed book count" });
      return;
    }
    res.json({ message: "Book updated successfully", book: result.book });
  } catch (error) {
    res.status(500).json({ message: "Failed to update book" });
  }
});
router2.delete("/:id", authenticateToken, requireAdmin, async (req, res) => {
  try {
    const status = await deleteBook(req.params.id, req.user.username);
    if (status === "not_found") {
      res.status(404).json({ message: "Book not found" });
      return;
    }
    if (status === "active_borrows") {
      res.status(400).json({ message: "Cannot delete book: borrowers currently have active loans for this book" });
      return;
    }
    res.json({ message: "Book deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Failed to delete book" });
  }
});
var bookRoutes_default = router2;

// src/routes/requestRoutes.ts
var import_express3 = require("express");

// src/utils/mailer.ts
var import_nodemailer = __toESM(require("nodemailer"), 1);
var import_resend = require("resend");
async function sendNotificationEmail(toEmail, subject, body, type) {
  console.log(`[Email Alert] To: ${toEmail} | Subject: ${subject}`);
  try {
    await createEmailLog({ to_email: toEmail, subject, body, type });
  } catch (error) {
    console.error("[Email Outbox] Failed to log email to PostgreSQL:", error);
  }
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    try {
      const resend = new import_resend.Resend(resendKey);
      const from = process.env.RESEND_FROM?.trim() || "College Library <onboarding@resend.dev>";
      const { error } = await resend.emails.send({
        from,
        to: [toEmail],
        subject,
        text: body
      });
      if (error) {
        console.error("[Resend] API returned error:", error.message);
        return false;
      }
      console.log(`[Resend] Sent email to ${toEmail}`);
      return true;
    } catch (error) {
      console.error("[Resend] Failed to dispatch email:", error);
      return false;
    }
  }
  const smtpUser = process.env.SMTP_USER || process.env.EMAIL_USER;
  const smtpPass = process.env.SMTP_PASS || process.env.EMAIL_PASSWORD;
  if (smtpUser && smtpPass) {
    try {
      const transporter = import_nodemailer.default.createTransport({
        service: "gmail",
        auth: {
          user: smtpUser,
          pass: smtpPass
        }
      });
      await transporter.sendMail({
        from: `"College Library" <${smtpUser}>`,
        to: toEmail,
        subject,
        text: body
      });
      console.log(`[SMTP] Successfully sent email to ${toEmail}`);
      return true;
    } catch (error) {
      console.error("[SMTP] Failed to send email:", error);
      return false;
    }
  }
  console.log("[Mailer] No RESEND_API_KEY or SMTP credentials configured; logged to DB outbox only.");
  return true;
}

// src/routes/requestRoutes.ts
var router3 = (0, import_express3.Router)();
router3.get("/", authenticateToken, async (req, res) => {
  try {
    const user = req.user;
    const scope = user.role === "student" || user.role === "staff" ? { role: user.role, userId: user.userId } : void 0;
    const requests = await listRequests(scope);
    res.json(requests);
  } catch (error) {
    res.status(500).json({ message: "Failed to retrieve borrowing requests" });
  }
});
router3.post(
  "/",
  authenticateToken,
  requireRole("student", "staff"),
  async (req, res) => {
    try {
      const { book_id, borrow_date, return_date } = req.body;
      if (!book_id || !borrow_date || !return_date) {
        res.status(400).json({ message: "Book ID, borrow date, and return date are required" });
        return;
      }
      const diffDays = calculateDateDiffDays(borrow_date, return_date);
      if (diffDays <= 0) {
        res.status(400).json({ message: "Return date must be after the borrow date" });
        return;
      }
      if (diffDays > MAX_BORROW_DAYS) {
        res.status(400).json({ message: `Maximum borrowing period is ${MAX_BORROW_DAYS} days` });
        return;
      }
      const requesterRole = req.user.role;
      const result = await createRequest({
        requesterRole,
        requesterId: req.user.userId,
        bookId: book_id,
        borrowDate: borrow_date,
        returnDate: return_date
      });
      if (result.status === "book_not_found") {
        res.status(404).json({ message: "Book not found" });
        return;
      }
      if (result.status === "out_of_stock") {
        res.status(400).json({ message: "This book is currently out of stock" });
        return;
      }
      if (result.status === "already_requested") {
        res.status(400).json({ message: "You already have a pending request for this book" });
        return;
      }
      if (result.status === "already_borrowed") {
        res.status(400).json({ message: "You currently have this book borrowed." });
        return;
      }
      res.status(201).json({
        message: "Borrowing request submitted successfully",
        request: result.request
      });
    } catch (error) {
      console.error("POST /api/requests failed:", error);
      res.status(500).json({ message: error?.message || "Failed to submit borrow request" });
    }
  }
);
router3.post(
  "/:id/approve",
  authenticateToken,
  requireAdmin,
  async (req, res) => {
    try {
      const result = await approveRequest(req.params.id, req.user.username);
      if (result.status === "not_found") {
        res.status(404).json({ message: "Request not found" });
        return;
      }
      if (result.status === "already_processed") {
        res.status(400).json({ message: "This request has already been processed" });
        return;
      }
      if (result.status === "book_not_found") {
        res.status(404).json({ message: "Book associated with request not found" });
        return;
      }
      if (result.status === "out_of_stock") {
        res.status(400).json({ message: "Book is currently out of stock" });
        return;
      }
      if (result.borrower?.email && result.request) {
        const subject = "Borrowing Request APPROVED - College Library";
        const body = `Hello ${result.borrower.name},

Good news! Your borrowing request for the book "${result.bookTitle}" has been APPROVED.

Borrow Date: ${result.request.borrow_date}
Due Date (Return by): ${result.request.return_date}

Please collect the book from Shelf ${result.shelfNumber} within 2 days.

Happy reading!
College Library Administration`;
        await sendNotificationEmail(result.borrower.email, subject, body, "request_status");
      }
      res.json({ message: "Request approved successfully", request: result.request });
    } catch (error) {
      res.status(500).json({ message: error.message || "Failed to approve request" });
    }
  }
);
router3.post(
  "/:id/reject",
  authenticateToken,
  requireAdmin,
  async (req, res) => {
    try {
      const { remark } = req.body;
      const result = await rejectRequest(req.params.id, remark || "", req.user.username);
      if (result.status === "not_found") {
        res.status(404).json({ message: "Request not found" });
        return;
      }
      if (result.status === "already_processed") {
        res.status(400).json({ message: "Request has already been processed" });
        return;
      }
      if (result.borrower?.email && result.request) {
        const subject = "Borrowing Request REJECTED - College Library";
        const body = `Hello ${result.borrower.name},

We regret to inform you that your borrowing request for the book "${result.bookTitle}" has been rejected.

Reason/Remark: ${result.request.admin_remark}

You may request other available books, or contact the library front desk for assistance.

Regards,
College Library Administration`;
        await sendNotificationEmail(result.borrower.email, subject, body, "request_status");
      }
      res.json({ message: "Request rejected successfully", request: result.request });
    } catch (error) {
      res.status(500).json({ message: "Failed to reject request" });
    }
  }
);
var requestRoutes_default = router3;

// src/routes/historyRoutes.ts
var import_express4 = require("express");

// src/utils/storage.ts
var import_cloudinary = require("cloudinary");
var import_promises = __toESM(require("fs/promises"), 1);
var import_path = __toESM(require("path"), 1);
var import_crypto2 = __toESM(require("crypto"), 1);
var MAX_IMAGE_BYTES = 8 * 1024 * 1024;
var ALLOWED_MIME_TYPES = /* @__PURE__ */ new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"]);
function parseDataUrl(dataUrl) {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) {
    throw new Error("Invalid image format. Please upload a valid PNG, JPG, WEBP, or GIF image.");
  }
  const mime = match[1].toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(mime)) {
    throw new Error(`Unsupported image type "${mime}". Allowed: JPG, PNG, WEBP, GIF.`);
  }
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_BYTES) {
    throw new Error("Image size must be between 1 byte and 8 MB.");
  }
  const ext = mime === "image/jpeg" || mime === "image/jpg" ? "jpg" : mime.split("/")[1];
  return { mime, ext, buffer };
}
var CloudinaryStorageProvider = class {
  constructor() {
    import_cloudinary.v2.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      secure: true
    });
  }
  async uploadImage(dataUrl, options) {
    parseDataUrl(dataUrl);
    const publicId = options.publicIdPrefix ? `${options.publicIdPrefix}_${import_crypto2.default.randomUUID().slice(0, 8)}` : import_crypto2.default.randomUUID();
    const result = await import_cloudinary.v2.uploader.upload(dataUrl, {
      folder: `campus-library/${options.folder}`,
      public_id: publicId,
      resource_type: "image",
      overwrite: false
    });
    return {
      url: result.secure_url,
      key: result.public_id,
      provider: "cloudinary"
    };
  }
  async deleteImage(key) {
    if (!key) return;
    await import_cloudinary.v2.uploader.destroy(key, { resource_type: "image" });
  }
};
var LocalStorageProvider = class {
  constructor() {
    this.baseDir = import_path.default.join(process.cwd(), "uploads");
  }
  async uploadImage(dataUrl, options) {
    const { ext, buffer } = parseDataUrl(dataUrl);
    const safeFolder = options.folder.replace(/[^a-zA-Z0-9/_-]/g, "");
    const targetDir = import_path.default.join(this.baseDir, safeFolder);
    await import_promises.default.mkdir(targetDir, { recursive: true });
    const filename = `${options.publicIdPrefix || "img"}_${import_crypto2.default.randomUUID().slice(0, 8)}.${ext}`;
    const relativeKey = `${safeFolder}/${filename}`.replace(/^\/+/, "");
    await import_promises.default.writeFile(import_path.default.join(this.baseDir, relativeKey), buffer);
    return {
      url: `/uploads/${relativeKey}`,
      key: relativeKey,
      provider: "local"
    };
  }
  async deleteImage(key) {
    if (!key) return;
    const resolved = import_path.default.resolve(this.baseDir, key);
    if (!resolved.startsWith(import_path.default.resolve(this.baseDir))) return;
    await import_promises.default.unlink(resolved).catch(() => void 0);
  }
};
function hasCloudinaryConfig() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET
  );
}
var cachedProvider = null;
function getStorageProvider() {
  if (cachedProvider) return cachedProvider;
  const preferred = (process.env.STORAGE_PROVIDER || "cloudinary").toLowerCase();
  if (preferred === "local" || !hasCloudinaryConfig()) {
    if (preferred === "cloudinary" && !hasCloudinaryConfig()) {
      console.warn("[Storage] Cloudinary credentials not found; falling back to local /uploads storage.");
    }
    cachedProvider = new LocalStorageProvider();
  } else {
    cachedProvider = new CloudinaryStorageProvider();
  }
  return cachedProvider;
}

// src/routes/historyRoutes.ts
var router4 = (0, import_express4.Router)();
router4.get("/", authenticateToken, async (req, res) => {
  try {
    const user = req.user;
    const scope = user.role === "student" || user.role === "staff" ? { role: user.role, userId: user.userId } : void 0;
    const history = await listHistory(scope);
    res.json(history);
  } catch (error) {
    res.status(500).json({ message: "Failed to retrieve borrow history" });
  }
});
router4.post(
  "/:id/report-lost-damaged",
  authenticateToken,
  requireRole("student", "staff"),
  async (req, res) => {
    try {
      const { reason, damage_description, report_type } = req.body;
      if (!reason || report_type !== "lost" && report_type !== "damaged") {
        res.status(400).json({ message: "Reason and report_type (lost/damaged) are required" });
        return;
      }
      const result = await reportLostOrDamaged({
        borrowId: req.params.id,
        requesterId: req.user.userId,
        reportType: report_type,
        reason,
        damageDescription: damage_description
      });
      if (result.status === "not_found") {
        res.status(404).json({ message: "Borrow record not found" });
        return;
      }
      if (result.status === "forbidden") {
        res.status(403).json({ message: "Unauthorized report action" });
        return;
      }
      if (result.status === "already_settled") {
        res.status(400).json({ message: "This item is already settled/closed" });
        return;
      }
      if (result.status === "not_active") {
        res.status(400).json({ message: "Lost/Damaged report can be submitted only for active loans" });
        return;
      }
      if (result.borrower?.email) {
        const subject = report_type === "lost" ? "Lost Book Report - College Library" : "Damaged Book Report - College Library";
        const apology = "We are sorry for the trouble. Our library administration has received your report.";
        const body = `Hello ${result.borrower.name},

${apology}

We have received your LOST/DAMAGED report for the book "${result.bookTitle}".

Reason: ${reason}
${damage_description ? `Damage Description: ${damage_description}
` : ""}

Next Step: The Admin will review your request and update the fine amount. You will receive an email once the settlement amount is confirmed.

Please wait for the admin update.

Regards,
College Library Administration`;
        await sendNotificationEmail(result.borrower.email, subject, body, "request_status");
      }
      res.json({ message: "Lost/Damaged report submitted successfully", record: result.record });
    } catch (error) {
      res.status(500).json({ message: error.message || "Failed to submit lost/damaged report" });
    }
  }
);
router4.post(
  "/:id/resolve-lost-damaged",
  authenticateToken,
  requireAdmin,
  async (req, res) => {
    try {
      const { settlement_amount, settlement_apology_message } = req.body;
      if (settlement_amount === void 0 || settlement_amount === null || Number(settlement_amount) < 0) {
        res.status(400).json({ message: "A valid settlement_amount is required" });
        return;
      }
      if (!settlement_apology_message || !settlement_apology_message.trim()) {
        res.status(400).json({ message: "settlement_apology_message is required" });
        return;
      }
      const result = await resolveLostOrDamaged({
        borrowId: req.params.id,
        settlementAmount: Number(settlement_amount),
        apologyMessage: settlement_apology_message.trim(),
        adminUsername: req.user.username
      });
      if (result.status === "not_found") {
        res.status(404).json({ message: "Borrow record not found" });
        return;
      }
      if (result.status === "not_pending") {
        res.status(400).json({ message: "This lost/damaged request is not pending admin resolution" });
        return;
      }
      if (result.borrower?.email && result.record) {
        const subject = result.isLost ? "Lost Book Settlement Confirmed - College Library" : "Damaged Book Settlement Confirmed - College Library";
        const body = `Hello ${result.borrower.name},

${settlement_apology_message}

Your fine amount for the book "${result.bookTitle}" is \u20B9${result.record.settlement_amount}.

Please pay the amount at the College Fees Department and submit the payment receipt to the library.

Thank you.

Regards,
College Library Administration`;
        await sendNotificationEmail(result.borrower.email, subject, body, "request_status");
      }
      res.json({ message: "Settlement resolved successfully", record: result.record });
    } catch (error) {
      res.status(500).json({ message: error.message || "Failed to resolve lost/damaged report" });
    }
  }
);
router4.post(
  "/:id/submit-payment-receipt",
  authenticateToken,
  requireRole("student", "staff"),
  async (req, res) => {
    let uploadedMedia = null;
    try {
      const borrowId = req.params.id;
      const { receipt_photo, payment_method } = req.body;
      if (!payment_method || !["paid", "salary_deduction", "sem_fees"].includes(payment_method)) {
        res.status(400).json({ message: "Please select a valid payment method" });
        return;
      }
      if (payment_method === "salary_deduction" && req.user.role !== "staff") {
        res.status(400).json({ message: "Salary deduction is only available to staff" });
        return;
      }
      if (payment_method === "sem_fees" && req.user.role !== "student") {
        res.status(400).json({ message: "Semester fees payment is only available to students" });
        return;
      }
      if (payment_method === "paid" && (!receipt_photo || !receipt_photo.trim())) {
        res.status(400).json({ message: "Please upload a photo of your payment receipt" });
        return;
      }
      let receiptReference = payment_method;
      if (payment_method === "paid") {
        uploadedMedia = await getStorageProvider().uploadImage(receipt_photo, {
          folder: "receipts",
          publicIdPrefix: borrowId
        });
        receiptReference = uploadedMedia.url;
      }
      const result = await submitPaymentReceipt({
        borrowId,
        requesterId: req.user.userId,
        paymentMethod: payment_method,
        receiptReference,
        receiptPublicId: uploadedMedia?.key
      });
      if (result.status !== "ok") {
        if (uploadedMedia) {
          await getStorageProvider().deleteImage(uploadedMedia.key).catch(() => void 0);
        }
        if (result.status === "not_found") {
          res.status(404).json({ message: "Borrow record not found" });
          return;
        }
        if (result.status === "forbidden") {
          res.status(403).json({ message: "Unauthorized action" });
          return;
        }
        res.status(400).json({
          message: "A payment receipt can only be submitted after the library has confirmed your settlement amount"
        });
        return;
      }
      res.json({
        message: "Payment receipt submitted. The library will verify and finalize your return shortly.",
        record: result.record
      });
    } catch (error) {
      if (uploadedMedia) {
        await getStorageProvider().deleteImage(uploadedMedia.key).catch(() => void 0);
      }
      res.status(500).json({ message: error.message || "Failed to submit payment receipt" });
    }
  }
);
router4.post("/:id/return", authenticateToken, async (req, res) => {
  try {
    const result = await processBookReturn({
      borrowId: req.params.id,
      actorRole: req.user.role,
      actorId: req.user.userId,
      actorUsername: req.user.username
    });
    if (result.status === "not_found") {
      res.status(404).json({ message: "Borrow record not found" });
      return;
    }
    if (result.status === "already_returned") {
      res.status(400).json({ message: "This book has already been returned" });
      return;
    }
    if (result.status === "blocked_lost_damaged") {
      res.status(400).json({
        message: "This item has an active lost/damaged report. Please submit your payment receipt before it can be marked returned."
      });
      return;
    }
    if (result.status === "admin_only_receipt") {
      res.status(403).json({
        message: "Only library administration can finalize this return after verifying your payment receipt."
      });
      return;
    }
    if (result.status === "forbidden") {
      res.status(403).json({ message: "Unauthorized return action" });
      return;
    }
    if (result.borrower?.email) {
      const subject = result.wasLost ? "Lost Book Settlement Finalized - College Library" : "Book Returned Receipt - College Library";
      const body = `Hello ${result.borrower.name},

We have successfully ${result.wasLost ? "closed out the lost book settlement for" : "received the returned copy of"} "${result.bookTitle}".

${result.wasLost ? "Settled" : "Returned"} Date: ${result.todayStr}
Amount Charged: \u20B9${result.fine}

Thank you.

Regards,
College Library Administration`;
      await sendNotificationEmail(result.borrower.email, subject, body, "request_status");
    }
    res.json({ message: "Book returned successfully", record: result.record, fine: result.fine });
  } catch (error) {
    res.status(500).json({ message: error.message || "Failed to process return" });
  }
});
var historyRoutes_default = router4;

// src/routes/adminRoutes.ts
var import_express5 = require("express");
var router5 = (0, import_express5.Router)();
router5.get("/students", authenticateToken, requireAdmin, async (_req, res) => {
  try {
    const students = await listStudentsWithStats();
    res.json(students);
  } catch (error) {
    res.status(500).json({ message: "Failed to retrieve students list" });
  }
});
router5.get("/staffs", authenticateToken, requireAdmin, async (_req, res) => {
  try {
    const staffs = await listStaffsWithStats();
    res.json(staffs);
  } catch (error) {
    res.status(500).json({ message: "Failed to retrieve staff list" });
  }
});
router5.get("/admin/stats", authenticateToken, requireAdmin, async (_req, res) => {
  try {
    const stats = await getDashboardStats();
    res.json(stats);
  } catch (error) {
    res.status(500).json({ message: "Failed to compute dashboard stats" });
  }
});
router5.get("/admin/reports", authenticateToken, requireAdmin, async (_req, res) => {
  try {
    const reports = await getAdminReports();
    res.json(reports);
  } catch (error) {
    res.status(500).json({ message: "Failed to retrieve reports data" });
  }
});
router5.get("/emails/my", authenticateToken, async (req, res) => {
  try {
    const user = req.user;
    let email = user.email || user.username;
    if (!email && user.role === "student") {
      email = (await findStudentById(user.userId))?.email;
    } else if (!email && user.role === "staff") {
      email = (await findStaffById(user.userId))?.email;
    }
    if (!email) {
      res.json([]);
      return;
    }
    const emails = await listEmailsByRecipient(email);
    res.json(emails);
  } catch (error) {
    res.status(500).json({ message: "Failed to retrieve email notifications" });
  }
});
router5.post(
  "/reminders/trigger-check",
  authenticateToken,
  async (req, res) => {
    try {
      const user = req.user;
      const scope = user.role === "student" || user.role === "staff" ? { role: user.role, userId: user.userId } : void 0;
      const { overdueMarked, notifications } = await scanAndUpdateOverdueLoans(scope);
      let remindersSent = 0;
      for (const item of notifications) {
        if (item.type === "reminder_overdue") {
          const subject = "OVERDUE NOTICE: College Library Book Return Immediate Action";
          const body = `Hello ${item.name},

Your borrowed book "${item.bookTitle}" is OVERDUE. It was due on ${item.dueDate}.

An overdue fine of \u20B95 per day is actively accumulating. Current Accrued Fine: \u20B9${item.fine}.

Please return it immediately to avoid student record holds.

College Library Administration`;
          await sendNotificationEmail(item.email, subject, body, "reminder_overdue");
        } else {
          const subject = "Upcoming Due Date Reminder - College Library";
          const body = `Hello ${item.name},

This is an automated friendly reminder that your borrowed book "${item.bookTitle}" is due in ${item.daysLeft} days (Due Date: ${item.dueDate}).

Please return it before the due date to avoid fine penalties.

College Library Administration`;
          await sendNotificationEmail(item.email, subject, body, "reminder_due");
        }
        remindersSent += 1;
      }
      res.json({
        message: "Reminder scan completed successfully",
        remindersSent,
        overdueMarked
      });
    } catch (error) {
      res.status(500).json({ message: error.message || "Reminder scan failed" });
    }
  }
);
var adminRoutes_default = router5;

// src/serverApp.ts
import_dotenv2.default.config();
var initPromise = null;
function ensureInitialized() {
  if (!initPromise) {
    initPromise = (async () => {
      getJwtSecret();
      await testConnection();
      await initDb();
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}
function createApiApp() {
  const app = (0, import_express6.default)();
  app.use(import_express6.default.json({ limit: "10mb" }));
  app.use(import_express6.default.urlencoded({ limit: "10mb", extended: true }));
  app.use("/uploads", import_express6.default.static(import_path2.default.join(process.cwd(), "uploads")));
  app.use("/api/auth", authRoutes_default);
  app.use("/api/books", bookRoutes_default);
  app.use("/api/requests", requestRoutes_default);
  app.use("/api/history", historyRoutes_default);
  app.use("/api", adminRoutes_default);
  app.use("/api", (_req, res) => {
    res.status(404).json({ message: "API endpoint not found" });
  });
  app.use((err, _req, res, _next) => {
    console.error("[LMS SERVER ERROR]", err);
    res.status(err.status || 500).json({ message: err.message || "Internal server error" });
  });
  return app;
}

// server.ts
import_dotenv3.default.config();
async function startServer() {
  await ensureInitialized();
  const app = createApiApp();
  const PORT = Number(process.env.PORT || 4e3);
  if (process.env.NODE_ENV !== "production") {
    const vite = await (0, import_vite.createServer)({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = import_path3.default.join(process.cwd(), "dist");
    app.use(import_express7.default.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(import_path3.default.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[LMS SERVER] Full-stack library system listening on port ${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start LMS full-stack server:", err);
  process.exit(1);
});
//# sourceMappingURL=server.cjs.map
