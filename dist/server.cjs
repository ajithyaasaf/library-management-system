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
var import_express = __toESM(require("express"), 1);
var import_path = __toESM(require("path"), 1);
var import_bcryptjs2 = __toESM(require("bcryptjs"), 1);
var import_jsonwebtoken = __toESM(require("jsonwebtoken"), 1);
var import_vite = require("vite");

// src/db/dbManager.ts
var import_bcryptjs = __toESM(require("bcryptjs"), 1);

// src/db/connection.ts
var import_promise = __toESM(require("mysql2/promise"), 1);
var import_dotenv = __toESM(require("dotenv"), 1);
import_dotenv.default.config();
var pool = import_promise.default.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "library_management",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  dateStrings: true
  // Return DATE/DATETIME columns as strings (matches original JSON string format)
});
var connection_default = pool;

// src/db/dbManager.ts
async function initDb() {
  const [rows] = await connection_default.query("SELECT COUNT(*) as count FROM admins");
  const count = rows[0].count;
  if (count === 0) {
    const salt = import_bcryptjs.default.genSaltSync(10);
    const hashedAdminPassword = import_bcryptjs.default.hashSync("sanlib", salt);
    await connection_default.query(
      "INSERT INTO admins (admin_id, username, password) VALUES (?, ?, ?)",
      ["adm_1", "sankaralibraryadmin@sankara.ac.in", hashedAdminPassword]
    );
    await connection_default.query(
      "INSERT INTO activity_logs (log_id, admin_username, action, timestamp, details) VALUES (?, ?, ?, ?, ?)",
      [
        "log_1",
        "sankaralibraryadmin@sankara.ac.in",
        "System Initialized",
        /* @__PURE__ */ new Date(),
        "Library management database initialized for MySQL."
      ]
    );
  }
  try {
    const [staffRows] = await connection_default.query("SELECT COUNT(*) as count FROM staffs");
    const staffCount = staffRows[0].count;
    if (staffCount === 0) {
      const salt = import_bcryptjs.default.genSaltSync(10);
      const hashedStaffPassword = import_bcryptjs.default.hashSync("sanlib", salt);
      await connection_default.query(
        "INSERT INTO staffs (staff_id, email, name, password, department) VALUES (?, ?, ?, ?, ?)",
        ["stf_1", "librarystaff@sankara.ac.in", "Library Staff", hashedStaffPassword, "Library Administration"]
      );
    }
  } catch {
  }
}
async function readDb() {
  const [admins] = await connection_default.query("SELECT * FROM admins");
  const [staffs] = await connection_default.query("SELECT * FROM staffs");
  const [students] = await connection_default.query("SELECT * FROM students");
  const [books] = await connection_default.query("SELECT * FROM books");
  const [borrowRequests] = await connection_default.query("SELECT * FROM borrow_requests");
  const [borrowHistory] = await connection_default.query("SELECT * FROM borrow_history");
  const [emailLogs] = await connection_default.query("SELECT * FROM email_logs ORDER BY sent_date DESC");
  const [activityLogs] = await connection_default.query("SELECT * FROM activity_logs ORDER BY timestamp DESC");
  return {
    admins,
    staffs,
    students,
    books,
    borrowRequests,
    borrowHistory,
    emailLogs,
    activityLogs
  };
}
async function writeDb(db) {
  const conn = await connection_default.getConnection();
  try {
    await conn.beginTransaction();
    for (const a of db.admins) {
      await conn.query(
        `INSERT INTO admins (admin_id, username, password)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE username = VALUES(username), password = VALUES(password)`,
        [a.admin_id, a.username, a.password]
      );
    }
    for (const s of db.staffs) {
      await conn.query(
        `INSERT INTO staffs (staff_id, email, name, password, department)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           email = VALUES(email),
           name = VALUES(name),
           password = VALUES(password),
           department = VALUES(department)`,
        [s.staff_id, s.email, s.name || "", s.password, s.department || ""]
      );
    }
    if (db.staffs.length > 0) {
      const ids = db.staffs.map((s) => s.staff_id);
      await conn.query(`DELETE FROM staffs WHERE staff_id NOT IN (?)`, [ids]);
    } else {
      await conn.query("DELETE FROM staffs");
    }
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
        [s.student_id, s.register_number, s.name, s.department, s.year, s.email, s.phone || "", s.password, s.profile_photo || ""]
      );
    }
    if (db.students.length > 0) {
      const ids = db.students.map((s) => s.student_id);
      await conn.query(`DELETE FROM students WHERE student_id NOT IN (?)`, [ids]);
    } else {
      await conn.query("DELETE FROM students");
    }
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
          b.book_id,
          b.book_title,
          b.author || "",
          b.publisher || "Unknown Publisher",
          b.category,
          b.ISBN || "",
          b.total_quantity,
          b.available_quantity,
          b.shelf_number || "",
          b.status,
          b.book_cover || "",
          b.qr_code || ""
        ]
      );
    }
    if (db.books.length > 0) {
      const ids = db.books.map((b) => b.book_id);
      await conn.query(`DELETE FROM books WHERE book_id NOT IN (?)`, [ids]);
    } else {
      await conn.query("DELETE FROM books");
    }
    for (const r of db.borrowRequests) {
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
          r.request_id,
          r.requester_role || "student",
          r.requester_id || r.student_id,
          r.book_id,
          r.request_date,
          r.borrow_date,
          r.return_date,
          r.status,
          r.admin_remark || null
        ]
      );
    }
    if (db.borrowRequests.length > 0) {
      const ids = db.borrowRequests.map((r) => r.request_id);
      await conn.query(`DELETE FROM borrow_requests WHERE request_id NOT IN (?)`, [ids]);
    } else {
      await conn.query("DELETE FROM borrow_requests");
    }
    for (const h of db.borrowHistory) {
      await conn.query(
        `INSERT INTO borrow_history (
           borrow_id, requester_role, requester_id, book_id, borrow_date, due_date, returned_date, fine, status,
           lost_or_damaged_reason, damage_description, settlement_amount, settlement_apology_message
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
           settlement_apology_message = VALUES(settlement_apology_message)`,
        [
          h.borrow_id,
          h.requester_role || "student",
          h.requester_id || h.student_id,
          h.book_id,
          h.borrow_date,
          h.due_date,
          h.returned_date || null,
          h.fine,
          h.status,
          h.lost_or_damaged_reason || null,
          h.damage_description || null,
          h.settlement_amount ?? null,
          h.settlement_apology_message || null
        ]
      );
    }
    if (db.borrowHistory.length > 0) {
      const ids = db.borrowHistory.map((h) => h.borrow_id);
      await conn.query(`DELETE FROM borrow_history WHERE borrow_id NOT IN (?)`, [ids]);
    } else {
      await conn.query("DELETE FROM borrow_history");
    }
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
      const ids = db.emailLogs.map((e) => e.log_id);
      await conn.query(`DELETE FROM email_logs WHERE log_id NOT IN (?)`, [ids]);
    } else {
      await conn.query("DELETE FROM email_logs");
    }
    for (const l of db.activityLogs) {
      await conn.query(
        `INSERT INTO activity_logs (log_id, admin_username, action, timestamp, details)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           admin_username = VALUES(admin_username),
           action = VALUES(action),
           timestamp = VALUES(timestamp),
           details = VALUES(details)`,
        [l.log_id, l.admin_username, l.action, l.timestamp, l.details || ""]
      );
    }
    if (db.activityLogs.length > 0) {
      const ids = db.activityLogs.map((l) => l.log_id);
      await conn.query(`DELETE FROM activity_logs WHERE log_id NOT IN (?)`, [ids]);
    } else {
      await conn.query("DELETE FROM activity_logs");
    }
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
function generateId(prefix) {
  return `${prefix}_${Math.random().toString(36).substr(2, 9)}`;
}
function calculateOverdueFine(dueDateStr, returnedDateStr) {
  const due = new Date(dueDateStr);
  const end = returnedDateStr ? new Date(returnedDateStr) : /* @__PURE__ */ new Date();
  due.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);
  if (end > due) {
    const diffTime = Math.abs(end.getTime() - due.getTime());
    const diffDays = Math.ceil(diffTime / (1e3 * 60 * 60 * 24));
    return diffDays * 5;
  }
  return 0;
}
async function getDashboardStats() {
  const [bookRows] = await connection_default.query(
    `SELECT
       COALESCE(SUM(total_quantity), 0) AS totalBooks,
       COALESCE(SUM(available_quantity), 0) AS availableBooks
     FROM books`
  );
  const [studentRows] = await connection_default.query(`SELECT COUNT(*) AS totalStudents FROM students`);
  const [borrowedRows] = await connection_default.query(
    `SELECT COUNT(*) AS borrowedBooks FROM borrow_history WHERE status = 'borrowed'`
  );
  const [overdueRows] = await connection_default.query(
    `SELECT COUNT(*) AS overdueBooks FROM borrow_history WHERE status = 'overdue'`
  );
  const [pendingRows] = await connection_default.query(
    `SELECT COUNT(*) AS pendingRequests FROM borrow_requests WHERE status = 'pending'`
  );
  const books = bookRows[0];
  const students = studentRows[0];
  const borrowed = borrowedRows[0];
  const overdue = overdueRows[0];
  const pending = pendingRows[0];
  return {
    totalBooks: Number(books.totalBooks),
    availableBooks: Number(books.availableBooks),
    borrowedBooks: Number(borrowed.borrowedBooks),
    pendingRequests: Number(pending.pendingRequests),
    overdueBooks: Number(overdue.overdueBooks),
    totalStudents: Number(students.totalStudents)
  };
}

// src/utils/mailer.ts
var import_nodemailer = __toESM(require("nodemailer"), 1);
async function sendNotificationEmail(toEmail, subject, body, type) {
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  console.log(`[Email Alert] To: ${toEmail} | Subject: ${subject}`);
  console.log(`[Email Content] ${body}`);
  try {
    const db = await readDb();
    const newLog = {
      log_id: generateId("eml"),
      to_email: toEmail,
      subject,
      body,
      sent_date: (/* @__PURE__ */ new Date()).toISOString(),
      type
    };
    db.emailLogs.unshift(newLog);
    await writeDb(db);
  } catch (error) {
    console.error("Failed to log email to database:", error);
  }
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
      console.log(`[SMTP] Successfully sent real email to ${toEmail}`);
      return true;
    } catch (error) {
      console.error("[SMTP ERROR] Failed to send actual email:", error);
      return false;
    }
  } else {
    console.log("[SMTP] Skipping actual SMTP send: SMTP_USER or SMTP_PASS not set in environment.");
    return true;
  }
}

// server.ts
var JWT_SECRET = process.env.JWT_SECRET || "lms_secret_signing_key_2026_xyz";
async function startServer() {
  const app = (0, import_express.default)();
  const PORT = Number(
    process.env.PORT || 4e3
  );
  await initDb();
  app.use(import_express.default.json({ limit: "10mb" }));
  app.use(import_express.default.urlencoded({ limit: "10mb", extended: true }));
  async function logAdminActivity(adminUsername, action, details) {
    try {
      const db = await readDb();
      const newLog = {
        log_id: generateId("act"),
        admin_username: adminUsername,
        action,
        timestamp: (/* @__PURE__ */ new Date()).toISOString(),
        details
      };
      db.activityLogs.unshift(newLog);
      await writeDb(db);
    } catch (err) {
      console.error("Failed to write admin activity log:", err);
    }
  }
  function authenticateToken(req, res, next) {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];
    if (!token) {
      res.status(401).json({ message: "Authentication token required" });
      return;
    }
    import_jsonwebtoken.default.verify(token, JWT_SECRET, (err, decoded) => {
      if (err) {
        res.status(403).json({ message: "Invalid or expired authentication token" });
        return;
      }
      req.user = decoded;
      next();
    });
  }
  function requireAdmin(req, res, next) {
    if (!req.user || req.user.role !== "admin") {
      res.status(403).json({ message: "Administrative privileges required" });
      return;
    }
    next();
  }
  function requireStudent(req, res, next) {
    if (!req.user || req.user.role !== "student") {
      res.status(403).json({ message: "Student access required" });
      return;
    }
    next();
  }
  function requireStaff(req, res, next) {
    if (!req.user || req.user.role !== "staff") {
      res.status(403).json({ message: "Staff access required" });
      return;
    }
    next();
  }
  app.post("/api/auth/student/register", async (req, res) => {
    try {
      const { register_number, name, department, year, email, phone, password, profile_photo } = req.body;
      if (!register_number || !name || !department || !year || !email || !password) {
        res.status(400).json({ message: "Missing required fields for student registration" });
        return;
      }
      const db = await readDb();
      const studentExists = db.students.some(
        (s) => s.register_number.toLowerCase() === register_number.toLowerCase() || s.email.toLowerCase() === email.toLowerCase()
      );
      if (studentExists) {
        res.status(400).json({ message: "Student with this Register Number or Email already exists" });
        return;
      }
      const salt = import_bcryptjs2.default.genSaltSync(10);
      const hashedPassword = import_bcryptjs2.default.hashSync(password, salt);
      const newStudent = {
        student_id: generateId("std"),
        register_number,
        name,
        department,
        year,
        email,
        phone: phone || "",
        password: hashedPassword,
        profile_photo: profile_photo || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150"
      };
      db.students.push(newStudent);
      await writeDb(db);
      const token = import_jsonwebtoken.default.sign(
        { userId: newStudent.student_id, role: "student", registerNumber: newStudent.register_number, name: newStudent.name },
        JWT_SECRET,
        { expiresIn: "7d" }
      );
      const { password: _, ...studentData } = newStudent;
      res.status(201).json({
        message: "Registration successful",
        token,
        user: { ...studentData, role: "student" }
      });
    } catch (error) {
      res.status(500).json({ message: error.message || "Registration failed" });
    }
  });
  app.post("/api/auth/student/login", async (req, res) => {
    try {
      const { register_number, password } = req.body;
      if (!register_number || !password) {
        res.status(400).json({ message: "Register number and password are required" });
        return;
      }
      const db = await readDb();
      const student = db.students.find(
        (s) => s.register_number.toLowerCase() === register_number.toLowerCase()
      );
      if (!student || !student.password || !import_bcryptjs2.default.compareSync(password, student.password)) {
        res.status(401).json({ message: "Invalid Register Number or Password" });
        return;
      }
      const token = import_jsonwebtoken.default.sign(
        { userId: student.student_id, role: "student", registerNumber: student.register_number, name: student.name },
        JWT_SECRET,
        { expiresIn: "7d" }
      );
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
  app.post("/api/auth/staff/login", async (req, res) => {
    try {
      const { email, password, department } = req.body;
      if (!email || !password) {
        res.status(400).json({ message: "Email and password are required" });
        return;
      }
      const db = await readDb();
      const emailStr = email.toLowerCase();
      if (!emailStr.endsWith("@sankara.ac.in") && !emailStr.endsWith("sankara.ac.in")) {
        res.status(401).json({ message: "Staff email must be at sankara.ac.in" });
        return;
      }
      let staff = (db.staffs || []).find((s) => (s.email || "").toLowerCase() === emailStr);
      const VALID_DEPARTMENTS = [
        "B.Sc CSDA",
        "B.Sc IT",
        "B.Sc AIML",
        "B.Sc CS",
        "B.Com CA",
        "B.Com PA",
        "B.Com IT",
        "B.Com",
        "BBA CA",
        "Catering"
      ];
      if (!staff) {
        if (!department || !VALID_DEPARTMENTS.includes(department)) {
          res.status(400).json({ message: "A valid department is required for first-time staff sign-up" });
          return;
        }
        const hashedPassword = import_bcryptjs2.default.hashSync(password, import_bcryptjs2.default.genSaltSync(10));
        const derivedName = emailStr.split("@")[0].replace(/[._]/g, " ");
        const newStaff = {
          staff_id: generateId("stf"),
          email: emailStr,
          name: derivedName,
          password: hashedPassword,
          department
        };
        db.staffs.push(newStaff);
        await writeDb(db);
        staff = newStaff;
      } else if (department && VALID_DEPARTMENTS.includes(department) && staff.department !== department) {
        staff.department = department;
        await writeDb(db);
      }
      if (!staff || !staff.password || !import_bcryptjs2.default.compareSync(password, staff.password)) {
        res.status(401).json({ message: "Invalid Staff Credentials" });
        return;
      }
      const token = import_jsonwebtoken.default.sign(
        { userId: staff.staff_id, role: "staff", email: staff.email },
        JWT_SECRET,
        { expiresIn: "7d" }
      );
      res.json({
        message: "Staff login successful",
        token,
        user: { email: staff.email, name: staff.name || null, department: staff.department || null, role: "staff" }
      });
    } catch (error) {
      res.status(500).json({ message: error.message || "Staff login failed" });
    }
  });
  app.post("/api/auth/admin/login", async (req, res) => {
    try {
      const { username, password } = req.body;
      if (!username || !password) {
        res.status(400).json({ message: "Username and password are required" });
        return;
      }
      const db = await readDb();
      const admin = db.admins.find(
        (a) => a.username.toLowerCase() === username.toLowerCase()
      );
      if (!admin || !admin.password || !import_bcryptjs2.default.compareSync(password, admin.password)) {
        res.status(401).json({ message: "Invalid Admin Credentials" });
        return;
      }
      const token = import_jsonwebtoken.default.sign(
        { userId: admin.admin_id, role: "admin", username: admin.username },
        JWT_SECRET,
        { expiresIn: "7d" }
      );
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
  app.get("/api/auth/me", authenticateToken, async (req, res) => {
    try {
      const user = req.user;
      if (!user) {
        res.status(401).json({ message: "Unauthorized" });
        return;
      }
      const db = await readDb();
      if (user.role === "admin") {
        const admin = db.admins.find((a) => a.admin_id === user.userId);
        if (!admin) {
          res.status(404).json({ message: "Admin account not found" });
          return;
        }
        res.json({ user: { username: admin.username, role: "admin" } });
      } else if (user.role === "staff") {
        const staff = (db.staffs || []).find((s) => s.staff_id === user.userId);
        if (!staff) {
          res.status(404).json({ message: "Staff profile not found" });
          return;
        }
        const { password: _, ...staffData } = staff;
        res.json({ user: { ...staffData, department: staff.department || null, role: "staff" } });
      } else {
        const student = db.students.find((s) => s.student_id === user.userId);
        if (!student) {
          res.status(404).json({ message: "Student profile not found" });
          return;
        }
        const { password: _, ...studentData } = student;
        res.json({ user: { ...studentData, role: "student" } });
      }
    } catch (error) {
      res.status(500).json({ message: error.message || "Failed to authenticate user session" });
    }
  });
  app.get("/api/books", async (req, res) => {
    try {
      const db = await readDb();
      let books = db.books;
      const { search, category, author, department, availability } = req.query;
      if (search) {
        const searchStr = search.toLowerCase();
        books = books.filter(
          (b) => b.book_title.toLowerCase().includes(searchStr) || b.author.toLowerCase().includes(searchStr) || b.ISBN.includes(searchStr)
        );
      }
      if (category) {
        books = books.filter((b) => b.category.toLowerCase() === category.toLowerCase());
      }
      if (author) {
        books = books.filter((b) => b.author.toLowerCase() === author.toLowerCase());
      }
      if (department) {
        const deptStr = department.toLowerCase();
        books = books.filter((b) => b.category.toLowerCase().includes(deptStr) || b.shelf_number.toLowerCase().includes(deptStr));
      }
      if (availability) {
        if (availability === "available") {
          books = books.filter((b) => b.available_quantity > 0);
        } else if (availability === "out_of_stock") {
          books = books.filter((b) => b.available_quantity === 0);
        }
      }
      res.json(books);
    } catch (error) {
      res.status(500).json({ message: "Failed to retrieve books" });
    }
  });
  app.post("/api/books", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const { book_title, author, publisher, category, ISBN, total_quantity, shelf_number, book_cover } = req.body;
      if (!book_title || !category || total_quantity === void 0 || Number(total_quantity) < 1) {
        res.status(400).json({ message: "Title, category, and a valid quantity are required" });
        return;
      }
      const db = await readDb();
      if (ISBN) {
        const isbnExists = db.books.some((b) => b.ISBN === ISBN);
        if (isbnExists) {
          res.status(400).json({ message: "A book with this ISBN already exists" });
          return;
        }
      }
      const newBook = {
        book_id: generateId("bk"),
        book_title,
        author,
        publisher: publisher || "Unknown Publisher",
        category,
        ISBN: ISBN || "",
        total_quantity: Number(total_quantity),
        available_quantity: Number(total_quantity),
        shelf_number: shelf_number || "",
        status: Number(total_quantity) > 0 ? "available" : "out_of_stock",
        book_cover: book_cover || "https://images.unsplash.com/photo-1543002588-bfa74002ed7e?w=200",
        qr_code: `${ISBN || "NO-ISBN"}-${shelf_number || "NO-SHELF"}`
      };
      db.books.push(newBook);
      await writeDb(db);
      await logAdminActivity(req.user.username, "Added Book", `Added book "${book_title}" by ${author} to shelf ${shelf_number}.`);
      res.status(201).json({ message: "Book added successfully", book: newBook });
    } catch (error) {
      res.status(500).json({ message: error.message || "Failed to add book" });
    }
  });
  app.put("/api/books/:id", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const bookId = req.params.id;
      const { book_title, author, publisher, category, ISBN, total_quantity, shelf_number, book_cover } = req.body;
      const db = await readDb();
      const bookIndex = db.books.findIndex((b) => b.book_id === bookId);
      if (bookIndex === -1) {
        res.status(404).json({ message: "Book not found" });
        return;
      }
      const currentBook = db.books[bookIndex];
      const diffQuantity = Number(total_quantity) - currentBook.total_quantity;
      const newAvailable = currentBook.available_quantity + diffQuantity;
      if (newAvailable < 0) {
        res.status(400).json({ message: "Cannot decrease total quantity below currently borrowed book count" });
        return;
      }
      const updatedBook = {
        ...currentBook,
        book_title: book_title || currentBook.book_title,
        author: author || currentBook.author,
        publisher: publisher || currentBook.publisher,
        category: category || currentBook.category,
        ISBN: ISBN || currentBook.ISBN,
        total_quantity: Number(total_quantity),
        available_quantity: newAvailable,
        shelf_number: shelf_number || currentBook.shelf_number,
        status: newAvailable > 0 ? "available" : "out_of_stock",
        book_cover: book_cover || currentBook.book_cover
      };
      db.books[bookIndex] = updatedBook;
      await writeDb(db);
      await logAdminActivity(req.user.username, "Edited Book", `Edited book details for "${updatedBook.book_title}" (ID: ${bookId}).`);
      res.json({ message: "Book updated successfully", book: updatedBook });
    } catch (error) {
      res.status(500).json({ message: "Failed to update book" });
    }
  });
  app.delete("/api/books/:id", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const bookId = req.params.id;
      const db = await readDb();
      const hasActiveBorrows = db.borrowHistory.some((h) => h.book_id === bookId && h.status === "borrowed");
      if (hasActiveBorrows) {
        res.status(400).json({ message: "Cannot delete book: students currently have active borrowings for this book" });
        return;
      }
      const book = db.books.find((b) => b.book_id === bookId);
      db.books = db.books.filter((b) => b.book_id !== bookId);
      db.borrowRequests = db.borrowRequests.filter((r) => r.book_id !== bookId);
      await writeDb(db);
      await logAdminActivity(req.user.username, "Deleted Book", `Deleted book "${book?.book_title || bookId}" from system.`);
      res.json({ message: "Book deleted successfully" });
    } catch (error) {
      res.status(500).json({ message: "Failed to delete book" });
    }
  });
  app.get("/api/requests", authenticateToken, async (req, res) => {
    try {
      const db = await readDb();
      let requests = db.borrowRequests;
      const joinedRequests = requests.map((reqItem) => {
        const book = db.books.find((b) => b.book_id === reqItem.book_id);
        const isStudentReq = reqItem.requester_role === "student";
        const student = isStudentReq ? db.students.find((s) => s.student_id === reqItem.requester_id) : void 0;
        const staff = !isStudentReq ? (db.staffs || []).find((s) => s.staff_id === reqItem.requester_id) : void 0;
        return {
          ...reqItem,
          student_name: student?.name || void 0,
          student_register: student?.register_number || void 0,
          staff_name: staff?.name || void 0,
          staff_email: staff?.email || void 0,
          book_title: book?.book_title || "Unknown Book"
        };
      });
      if (req.user.role === "student") {
        const myRequests = joinedRequests.filter((r) => r.requester_role === "student" && r.requester_id === req.user.userId);
        res.json(myRequests);
        return;
      }
      if (req.user.role === "staff") {
        const myRequests = joinedRequests.filter((r) => r.requester_role === "staff" && r.requester_id === req.user.userId);
        res.json(myRequests);
        return;
      }
      res.json(joinedRequests);
    } catch (error) {
      res.status(500).json({ message: "Failed to retrieve borrowing requests" });
    }
  });
  app.post("/api/requests", authenticateToken, async (req, res) => {
    try {
      const { book_id, borrow_date, return_date } = req.body;
      if (!req.user || req.user.role !== "student" && req.user.role !== "staff") {
        res.status(403).json({ message: "Student or staff access required" });
        return;
      }
      const requesterId = req.user.userId;
      const requesterRole = req.user.role;
      if (!book_id || !borrow_date || !return_date) {
        res.status(400).json({ message: "Book ID, borrow date, and return date are required" });
        return;
      }
      const bDate = new Date(borrow_date);
      const rDate = new Date(return_date);
      const diffTime = rDate.getTime() - bDate.getTime();
      const diffDays = Math.ceil(diffTime / (1e3 * 60 * 60 * 24));
      if (diffDays <= 0) {
        res.status(400).json({ message: "Return date must be after the borrow date" });
        return;
      }
      if (diffDays > 15) {
        res.status(400).json({ message: "Maximum borrowing period is 15 days" });
        return;
      }
      const db = await readDb();
      const book = db.books.find((b) => b.book_id === book_id);
      if (!book) {
        res.status(404).json({ message: "Book not found" });
        return;
      }
      if (book.available_quantity <= 0) {
        res.status(400).json({ message: "This book is currently out of stock" });
        return;
      }
      const alreadyRequested = db.borrowRequests.some(
        (r) => r.requester_role === requesterRole && r.requester_id === requesterId && r.book_id === book_id && r.status === "pending"
      );
      const alreadyBorrowed = requesterRole === "student" ? db.borrowHistory.some(
        (h) => h.student_id === requesterId && h.book_id === book_id && (h.status === "borrowed" || h.status === "overdue")
      ) : false;
      if (alreadyRequested) {
        res.status(400).json({ message: "You already have a pending request for this book" });
        return;
      }
      if (alreadyBorrowed) {
        res.status(400).json({ message: "You currently have this book borrowed." });
        return;
      }
      const newRequest = {
        student_id: requesterId,
        request_id: generateId("req"),
        requester_role: requesterRole,
        requester_id: requesterId,
        book_id,
        request_date: (/* @__PURE__ */ new Date()).toISOString().split("T")[0],
        borrow_date,
        return_date,
        status: "pending"
      };
      db.borrowRequests.push(newRequest);
      await writeDb(db);
      res.status(201).json({ message: "Borrowing request submitted successfully", request: newRequest });
    } catch (error) {
      console.error("POST /api/requests failed:", error);
      res.status(500).json({ message: error?.message || error?.toString?.() || "Failed to submit borrow request" });
    }
  });
  app.post("/api/requests/:id/approve", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const reqId = req.params.id;
      const db = await readDb();
      const requestIndex = db.borrowRequests.findIndex((r) => r.request_id === reqId);
      if (requestIndex === -1) {
        res.status(404).json({ message: "Request not found" });
        return;
      }
      const request = db.borrowRequests[requestIndex];
      if (request.status !== "pending") {
        res.status(400).json({ message: "This request has already been processed" });
        return;
      }
      const bookIndex = db.books.findIndex((b) => b.book_id === request.book_id);
      if (bookIndex === -1) {
        res.status(404).json({ message: "Book associated with request not found" });
        return;
      }
      const book = db.books[bookIndex];
      if (book.available_quantity <= 0) {
        res.status(400).json({ message: "Book is currently out of stock" });
        return;
      }
      request.status = "approved";
      book.available_quantity -= 1;
      if (book.available_quantity === 0) {
        book.status = "out_of_stock";
      }
      const newBorrow = {
        student_id: request.request_id,
        borrow_id: generateId("bor"),
        requester_role: request.requester_role,
        requester_id: request.requester_id,
        book_id: request.book_id,
        borrow_date: request.borrow_date,
        due_date: request.return_date,
        fine: 0,
        status: "borrowed"
      };
      db.borrowHistory.push(newBorrow);
      await writeDb(db);
      await logAdminActivity(
        req.user.username,
        "Approved Request",
        `Approved borrow request ${reqId} for student ${request.student_id} on "${book.book_title}".`
      );
      const student = db.students.find((s) => s.student_id === request.student_id);
      if (student) {
        const subject = "Borrowing Request APPROVED - College Library";
        const body = `Hello ${student.name},

Good news! Your borrowing request for the book "${book.book_title}" has been APPROVED.

Borrow Date: ${request.borrow_date}
Due Date (Return by): ${request.return_date}

Please collect the book from Shelf ${book.shelf_number} within 2 days.

Happy reading!
College Library Administration`;
        await sendNotificationEmail(student.email, subject, body, "request_status");
      }
      res.json({ message: "Request approved successfully", request });
    } catch (error) {
      res.status(500).json({ message: error.message || "Failed to approve request" });
    }
  });
  app.post("/api/requests/:id/reject", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const reqId = req.params.id;
      const { remark } = req.body;
      const db = await readDb();
      const requestIndex = db.borrowRequests.findIndex((r) => r.request_id === reqId);
      if (requestIndex === -1) {
        res.status(404).json({ message: "Request not found" });
        return;
      }
      const request = db.borrowRequests[requestIndex];
      if (request.status !== "pending") {
        res.status(400).json({ message: "Request has already been processed" });
        return;
      }
      request.status = "rejected";
      request.admin_remark = remark || "Rejected by Library Administration";
      await writeDb(db);
      await logAdminActivity(
        req.user.username,
        "Rejected Request",
        `Rejected borrow request ${reqId} for student ${request.student_id}. Remarks: ${request.admin_remark}`
      );
      const student = db.students.find((s) => s.student_id === request.student_id);
      const book = db.books.find((b) => b.book_id === request.book_id);
      if (student && book) {
        const subject = "Borrowing Request REJECTED - College Library";
        const body = `Hello ${student.name},

We regret to inform you that your borrowing request for the book "${book.book_title}" has been rejected.

Reason/Remark: ${request.admin_remark}

You may request other available books, or contact the library front desk for assistance.

Regards,
College Library Administration`;
        await sendNotificationEmail(student.email, subject, body, "request_status");
      }
      res.json({ message: "Request rejected successfully", request });
    } catch (error) {
      res.status(500).json({ message: "Failed to reject request" });
    }
  });
  app.get("/api/history", authenticateToken, async (req, res) => {
    try {
      const db = await readDb();
      let history = db.borrowHistory;
      const joinedHistory = history.map((item) => {
        const book = db.books.find((b) => b.book_id === item.book_id);
        const isStudentReq = item.requester_role === "student";
        const student = isStudentReq ? db.students.find((s) => s.student_id === item.requester_id) : void 0;
        const staff = !isStudentReq ? (db.staffs || []).find((s) => s.staff_id === item.requester_id) : void 0;
        return {
          ...item,
          student_name: student?.name || void 0,
          student_register: student?.register_number || void 0,
          staff_name: staff?.name || void 0,
          staff_email: staff?.email || void 0,
          book_title: book?.book_title || "Unknown Book"
        };
      });
      if (req.user.role === "student") {
        res.json(joinedHistory.filter((h) => h.requester_role === "student" && h.requester_id === req.user.userId));
        return;
      }
      if (req.user.role === "staff") {
        res.json(joinedHistory.filter((h) => h.requester_role === "staff" && h.requester_id === req.user.userId));
        return;
      }
      res.json(joinedHistory);
    } catch (error) {
      res.status(500).json({ message: "Failed to retrieve borrow history" });
    }
  });
  app.post("/api/history/:id/report-lost-damaged", authenticateToken, async (req, res) => {
    try {
      const borrowId = req.params.id;
      const { reason, damage_description, report_type } = req.body;
      if (!req.user || req.user.role !== "student" && req.user.role !== "staff") {
        res.status(403).json({ message: "Student or staff access required" });
        return;
      }
      if (!reason || !report_type || report_type !== "lost" && report_type !== "damaged") {
        res.status(400).json({ message: "Reason and report_type (lost/damaged) are required" });
        return;
      }
      const db = await readDb();
      const historyIndex = db.borrowHistory.findIndex((h) => h.borrow_id === borrowId);
      if (historyIndex === -1) {
        res.status(404).json({ message: "Borrow record not found" });
        return;
      }
      const record = db.borrowHistory[historyIndex];
      if (record.requester_id !== req.user.userId) {
        res.status(403).json({ message: "Unauthorized report action" });
        return;
      }
      if (record.status === "returned" || record.status === "lost_resolved" || record.status === "damaged_resolved") {
        res.status(400).json({ message: "This item is already settled/closed" });
        return;
      }
      if (record.status !== "borrowed" && record.status !== "overdue") {
        res.status(400).json({ message: "Lost/Damaged report can be submitted only for active loans" });
        return;
      }
      record.lost_or_damaged_reason = reason;
      record.damage_description = damage_description;
      record.settlement_amount = null;
      record.settlement_apology_message = null;
      record.status = report_type === "lost" ? "lost_pending_admin" : "damaged_pending_admin";
      await writeDb(db);
      const notifyTarget = record.requester_role === "student" ? db.students.find((s) => s.student_id === record.requester_id) : (db.staffs || []).find((s) => s.staff_id === record.requester_id);
      if (notifyTarget) {
        const subject = report_type === "lost" ? "Lost Book Report - College Library" : "Damaged Book Report - College Library";
        const apology = "We are sorry for the trouble. Our library administration has received your report.";
        const body = `Hello ${notifyTarget.name},

${apology}

We have received your LOST/DAMAGED report for the book "${db.books.find((b) => b.book_id === record.book_id)?.book_title || "Unknown Book"}".

Reason: ${reason}
${damage_description ? `Damage Description: ${damage_description}
` : ""}

Next Step: The Admin will review your request and update the fine amount. You will receive an email once the settlement amount is confirmed.

Please wait for the admin update.

Regards,
College Library Administration`;
        await sendNotificationEmail(notifyTarget.email, subject, body, "request_status");
      }
      return res.json({ message: "Lost/Damaged report submitted successfully", record });
    } catch (error) {
      res.status(500).json({ message: error.message || "Failed to submit lost/damaged report" });
    }
  });
  app.post("/api/history/:id/resolve-lost-damaged", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const borrowId = req.params.id;
      const { settlement_amount, settlement_apology_message } = req.body;
      if (settlement_amount === void 0 || settlement_amount === null || Number(settlement_amount) < 0) {
        res.status(400).json({ message: "A valid settlement_amount is required" });
        return;
      }
      if (!settlement_apology_message || !settlement_apology_message.trim()) {
        res.status(400).json({ message: "settlement_apology_message is required" });
        return;
      }
      const db = await readDb();
      const historyIndex = db.borrowHistory.findIndex((h) => h.borrow_id === borrowId);
      if (historyIndex === -1) {
        res.status(404).json({ message: "Borrow record not found" });
        return;
      }
      const record = db.borrowHistory[historyIndex];
      if (record.status !== "lost_pending_admin" && record.status !== "damaged_pending_admin") {
        res.status(400).json({ message: "This lost/damaged request is not pending admin resolution" });
        return;
      }
      const isLost = record.status === "lost_pending_admin";
      record.settlement_amount = Number(settlement_amount);
      record.settlement_apology_message = settlement_apology_message;
      record.fine = Number(settlement_amount);
      record.status = isLost ? "lost_resolved" : "damaged_resolved";
      await writeDb(db);
      const notifyTarget = record.requester_role === "student" ? db.students.find((s) => s.student_id === record.requester_id) : (db.staffs || []).find((s) => s.staff_id === record.requester_id);
      const book = db.books.find((b) => b.book_id === record.book_id);
      if (notifyTarget && book) {
        const subject = isLost ? "Lost Book Settlement Confirmed - College Library" : "Damaged Book Settlement Confirmed - College Library";
        const body = `Hello ${notifyTarget.name},

${settlement_apology_message}

Your fine amount for the book "${book.book_title}" is \u20B9${record.settlement_amount}.

Please pay the amount at the College Fees Department and submit the payment receipt to the library.

Thank you.

Regards,
College Library Administration`;
        await sendNotificationEmail(notifyTarget.email, subject, body, "request_status");
      }
      await logAdminActivity(
        req.user.username,
        "Resolved Lost/Damaged Report",
        `Resolved borrow ID ${borrowId} as ${isLost ? "lost" : "damaged"} with settlement \u20B9${record.settlement_amount}.`
      );
      return res.json({ message: "Settlement resolved successfully", record });
    } catch (error) {
      res.status(500).json({ message: error.message || "Failed to resolve lost/damaged report" });
    }
  });
  app.post("/api/history/:id/return", authenticateToken, async (req, res) => {
    try {
      const borrowId = req.params.id;
      const db = await readDb();
      const historyIndex = db.borrowHistory.findIndex((h) => h.borrow_id === borrowId);
      if (historyIndex === -1) {
        res.status(404).json({ message: "Borrow record not found" });
        return;
      }
      const record = db.borrowHistory[historyIndex];
      if (record.status === "returned") {
        res.status(400).json({ message: "This book has already been returned" });
        return;
      }
      if (req.user.role === "student" && record.student_id !== req.user.userId) {
        res.status(403).json({ message: "Unauthorized return action" });
        return;
      }
      const todayStr = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
      const fine = calculateOverdueFine(record.due_date, todayStr);
      record.returned_date = todayStr;
      record.fine = fine;
      record.status = "returned";
      const bookIndex = db.books.findIndex((b) => b.book_id === record.book_id);
      if (bookIndex !== -1) {
        const book2 = db.books[bookIndex];
        book2.available_quantity += 1;
        book2.status = "available";
      }
      await writeDb(db);
      const actorName = req.user.role === "admin" ? req.user.username : `Student (${req.user.userId})`;
      await logAdminActivity(
        req.user.role === "admin" ? req.user.username : "system",
        "Book Returned",
        `Book return processed for borrow ID ${borrowId} by ${actorName}. Fine calculated: \u20B9${fine}.`
      );
      const student = db.students.find((s) => s.student_id === record.student_id);
      const book = db.books.find((b) => b.book_id === record.book_id);
      if (student && book) {
        const subject = "Book Returned Receipt - College Library";
        const body = `Hello ${student.name},

We have successfully received the returned copy of "${book.book_title}".

Returned Date: ${todayStr}
Overdue Fine Charged: $${fine}

Thank you for returning library property in a timely manner.

Regards,
College Library Administration`;
        await sendNotificationEmail(student.email, subject, body, "request_status");
      }
      res.json({ message: "Book returned successfully", record, fine });
    } catch (error) {
      res.status(500).json({ message: error.message || "Failed to process return" });
    }
  });
  app.get("/api/students", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const db = await readDb();
      const studentDetails = db.students.map((std) => {
        const stdHistory = db.borrowHistory.filter((h) => h.student_id === std.student_id);
        const totalBorrowCount = stdHistory.length;
        const activeBorrowCount = stdHistory.filter((h) => h.status === "borrowed" || h.status === "overdue").length;
        const totalFines = stdHistory.reduce((acc, h) => acc + h.fine, 0);
        const { password: _, ...studentData } = std;
        return {
          ...studentData,
          totalBorrowCount,
          activeBorrowCount,
          totalFines
        };
      });
      res.json(studentDetails);
    } catch (error) {
      res.status(500).json({ message: "Failed to retrieve students list" });
    }
  });
  app.get("/api/staffs", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const db = await readDb();
      const staffDetails = (db.staffs || []).map((stf) => {
        const { password: _, ...staffData } = stf;
        return staffData;
      });
      res.json(staffDetails);
    } catch (error) {
      res.status(500).json({ message: "Failed to retrieve staff list" });
    }
  });
  app.get("/api/admin/stats", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const stats = await getDashboardStats();
      res.json(stats);
    } catch (error) {
      res.status(500).json({ message: "Failed to compute dashboard stats" });
    }
  });
  app.get("/api/admin/reports", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const db = await readDb();
      const booksByCategory = {};
      db.books.forEach((b) => {
        booksByCategory[b.category] = (booksByCategory[b.category] || 0) + (b.available_quantity || 0);
      });
      const booksAvailableByCategory = Object.keys(booksByCategory).map((name) => ({
        name,
        available: booksByCategory[name]
      }));
      const studentsByDepartmentMap = {};
      db.students.forEach((s) => {
        const dep = s.department || "Unknown";
        studentsByDepartmentMap[dep] = (studentsByDepartmentMap[dep] || 0) + 1;
      });
      const studentsByDepartment = Object.keys(studentsByDepartmentMap).map((dep) => ({
        name: dep,
        count: studentsByDepartmentMap[dep]
      }));
      res.json({
        activityLogs: db.activityLogs.slice(0, 50),
        // Send last 50 activity logs
        emailLogs: db.emailLogs.slice(0, 50),
        chartsData: {
          booksAvailableByCategory,
          studentsByDepartment
        }
      });
    } catch (error) {
      res.status(500).json({ message: "Failed to retrieve reports data" });
    }
  });
  app.post("/api/reminders/trigger-check", authenticateToken, async (req, res) => {
    try {
      const db = await readDb();
      let remindersSentCount = 0;
      let overdueMarkedCount = 0;
      const today = /* @__PURE__ */ new Date();
      today.setHours(0, 0, 0, 0);
      for (let record of db.borrowHistory) {
        if (record.status === "borrowed" || record.status === "overdue") {
          const student = db.students.find((s) => s.student_id === record.student_id);
          const book = db.books.find((b) => b.book_id === record.book_id);
          if (!student || !book) continue;
          const dueDate = new Date(record.due_date);
          dueDate.setHours(0, 0, 0, 0);
          const timeDiff = dueDate.getTime() - today.getTime();
          const daysLeft = Math.ceil(timeDiff / (1e3 * 60 * 60 * 24));
          if (daysLeft < 0) {
            if (record.status !== "overdue") {
              record.status = "overdue";
              overdueMarkedCount++;
            }
            record.fine = calculateOverdueFine(record.due_date);
            const subject = "OVERDUE NOTICE: College Library Book Return Immediate Action";
            const body = `Hello ${student.name},

Your borrowed book "${book.book_title}" is OVERDUE. It was due on ${record.due_date}.

An overdue fine of \u20B95 per day is actively accumulating. Current Accrued Fine: \u20B9${record.fine}.

Please return it immediately to avoid student record holds.

College Library Administration`;
            await sendNotificationEmail(student.email, subject, body, "reminder_overdue");
            remindersSentCount++;
          } else if (daysLeft <= 5 && daysLeft >= 0) {
            const subject = "Upcoming Due Date Reminder - College Library";
            const body = `Hello ${student.name},

This is an automated friendly reminder that your borrowed book "${book.book_title}" is due in ${daysLeft} days (Due Date: ${record.due_date}).

Please return it before the due date to avoid fine penalties.

College Library Administration`;
            await sendNotificationEmail(student.email, subject, body, "reminder_due");
            remindersSentCount++;
          }
        }
      }
      await writeDb(db);
      res.json({
        message: "Reminder scan completed successfully",
        remindersSent: remindersSentCount,
        overdueMarked: overdueMarkedCount
      });
    } catch (error) {
      res.status(500).json({ message: error.message || "Reminder scan failed" });
    }
  });
  if (process.env.NODE_ENV !== "production") {
    const vite = await (0, import_vite.createServer)({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = import_path.default.join(process.cwd(), "dist");
    app.use(import_express.default.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(import_path.default.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[LMS SERVER] Full-stack library system listening on port ${PORT}`);
  });
}
startServer().catch((err) => {
  onsole.error("Failed to start LMS full-stack server:", err);
});
//# sourceMappingURL=server.cjs.map
