import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createServer as createViteServer } from 'vite';
import {
  readDb,
  writeDb,
  generateId,
  calculateOverdueFine,
  getDashboardStats,
  initDb
} from './src/db/dbManager';
import { sendNotificationEmail } from './src/utils/mailer';
import { Admin, Student, Book, BorrowRequest, BorrowHistory, AdminActivityLog } from './src/types';

const JWT_SECRET = process.env.JWT_SECRET || 'lms_secret_signing_key_2026_xyz';

// MySQL DATETIME columns reject JS's ISO 8601 format (the "T" and "Z" characters).
// Convert to 'YYYY-MM-DD HH:MM:SS' before writing to the database.
function toMySQLDateTime(date: Date = new Date()): string {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 4000
  );

  // Make sure default admin exists in MySQL before anything else runs
  await initDb();

  // Use JSON and URL-encoded body parsers
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ limit: '10mb', extended: true }));

  // Helper function to log admin activity
  async function logAdminActivity(adminUsername: string, action: string, details: string) {
    try {
      const db = await readDb();
      const newLog: AdminActivityLog = {
        log_id: generateId('act'),
        admin_username: adminUsername,
        action,
        timestamp: toMySQLDateTime(),
        details
      };
      db.activityLogs.unshift(newLog);
      await writeDb(db);
    } catch (err) {
      console.error('Failed to write admin activity log:', err);
    }
  }

  // --- Authentication Middleware ---
  interface AuthenticatedRequest extends Request {
    user?: {
      userId: string;
      role: 'admin' | 'student' | 'staff';
      username?: string;
      registerNumber?: string;
      email?: string;
    };
  }

  function authenticateToken(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
      res.status(401).json({ message: 'Authentication token required' });
      return;
    }

    jwt.verify(token, JWT_SECRET, (err: any, decoded: any) => {
      if (err) {
        res.status(403).json({ message: 'Invalid or expired authentication token' });
        return;
      }
      req.user = decoded;
      next();
    });
  }

  function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    if (!req.user || req.user.role !== 'admin') {
      res.status(403).json({ message: 'Administrative privileges required' });
      return;
    }
    next();
  }

  function requireStudent(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    if (!req.user || req.user.role !== 'student') {
      res.status(403).json({ message: 'Student access required' });
      return;
    }
    next();
  }

  function requireStaff(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    if (!req.user || req.user.role !== 'staff') {
      res.status(403).json({ message: 'Staff access required' });
      return;
    }
    next();
  }


  // --- API Routes ---

  // Register Student
  app.post('/api/auth/student/register', async (req: Request, res: Response) => {
    try {
      const { register_number, name, department, year, email, phone, password, profile_photo } = req.body;

      if (!register_number || !name || !department || !year || !email || !password) {
        res.status(400).json({ message: 'Missing required fields for student registration' });
        return;
      }

      const db = await readDb();
      const studentExists = db.students.some(
        s => s.register_number.toLowerCase() === register_number.toLowerCase() || s.email.toLowerCase() === email.toLowerCase()
      );

      if (studentExists) {
        res.status(400).json({ message: 'Student with this Register Number or Email already exists' });
        return;
      }

      const salt = bcrypt.genSaltSync(10);
      const hashedPassword = bcrypt.hashSync(password, salt);

      const newStudent: Student = {
        student_id: generateId('std'),
        register_number,
        name,
        department,
        year,
        email,
        phone: phone || '',
        password: hashedPassword,
        profile_photo: profile_photo || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150'
      };

      db.students.push(newStudent);
      await writeDb(db);

      // Generate login token
      const token = jwt.sign(
        { userId: newStudent.student_id, role: 'student', registerNumber: newStudent.register_number, name: newStudent.name },
        JWT_SECRET,
        { expiresIn: '7d' }
      );

      const { password: _, ...studentData } = newStudent;
      res.status(201).json({
        message: 'Registration successful',
        token,
        user: { ...studentData, role: 'student' }
      });
    } catch (error: any) {
      res.status(500).json({ message: error.message || 'Registration failed' });
    }
  });

  // Login Student
  app.post('/api/auth/student/login', async (req: Request, res: Response) => {
    try {
      const { register_number, password } = req.body;

      if (!register_number || !password) {
        res.status(400).json({ message: 'Register number and password are required' });
        return;
      }

      const db = await readDb();
      const student = db.students.find(
        s => s.register_number.toLowerCase() === register_number.toLowerCase()
      );

      if (!student || !student.password || !bcrypt.compareSync(password, student.password)) {
        res.status(401).json({ message: 'Invalid Register Number or Password' });
        return;
      }

      const token = jwt.sign(
        { userId: student.student_id, role: 'student', registerNumber: student.register_number, name: student.name },
        JWT_SECRET,
        { expiresIn: '7d' }
      );

      const { password: _, ...studentData } = student;
      res.json({
        message: 'Login successful',
        token,
        user: { ...studentData, role: 'student' }
      });
    } catch (error: any) {
      res.status(500).json({ message: error.message || 'Login failed' });
    }
  });

  // Login Staff
  app.post('/api/auth/staff/login', async (req: Request, res: Response) => {
    try {
      const { email, password, department } = req.body;

      if (!email || !password) {
        res.status(400).json({ message: 'Email and password are required' });
        return;
      }

      const db = await readDb();

      // Accept only Sankara college staff emails.
      // This keeps the project simple while meeting your requirement:
      // "staff can enter with any email id" that belongs to sankara.ac.in.
      const emailStr = (email as string).toLowerCase();
      if (!emailStr.endsWith('@sankara.ac.in') && !emailStr.endsWith('sankara.ac.in')) {
        res.status(401).json({ message: 'Staff email must be at sankara.ac.in' });
        return;
      }

      // @ts-ignore - staff table support added in dbManager + SQL
      let staff = (db.staffs || []).find((s: any) => (s.email || '').toLowerCase() === emailStr);

      const VALID_DEPARTMENTS = [
        'B.Sc CSDA', 'B.Sc IT', 'B.Sc AIML', 'B.Sc CS',
        'B.Com CA', 'B.Com PA', 'B.Com IT', 'B.Com',
        'BBA CA', 'Catering'
      ];

      // Auto-provision staff row on first login attempt (password check is still required).
      // If staff row doesn't exist yet, seed it with the provided password.
      if (!staff) {
        if (!department || !VALID_DEPARTMENTS.includes(department)) {
          res.status(400).json({ message: 'A valid department is required for first-time staff sign-up' });
          return;
        }
        const hashedPassword = bcrypt.hashSync(password, bcrypt.genSaltSync(10));
        const derivedName = emailStr.split('@')[0].replace(/[._]/g, ' ');
        const newStaff = {
          staff_id: generateId('stf'),
          email: emailStr,
          name: derivedName,
          password: hashedPassword,
          department
        };
        db.staffs.push(newStaff);
        await writeDb(db);
        staff = newStaff;
      } else if (department && VALID_DEPARTMENTS.includes(department) && staff.department !== department) {
        // Keep department in sync with whatever the staff member selects on later logins too,
        // and backfill it if it was previously missing/blank/N/A.
        staff.department = department;
        await writeDb(db);
      }

      if (!staff || !staff.password || !bcrypt.compareSync(password, staff.password)) {
        res.status(401).json({ message: 'Invalid Staff Credentials' });
        return;
      }


      const token = jwt.sign(
        { userId: staff.staff_id, role: 'staff', email: staff.email },
        JWT_SECRET,
        { expiresIn: '7d' }
      );

res.json({
        message: 'Staff login successful',
        token,
        user: { email: staff.email, name: staff.name || null, department: staff.department || null, role: 'staff' }
      });
    } catch (error: any) {
      res.status(500).json({ message: error.message || 'Staff login failed' });
    }
  });

  // Login Admin
  app.post('/api/auth/admin/login', async (req: Request, res: Response) => {
    try {
      const { username, password } = req.body;

      if (!username || !password) {
        res.status(400).json({ message: 'Username and password are required' });
        return;
      }

      const db = await readDb();
      const admin = db.admins.find(
        a => a.username.toLowerCase() === username.toLowerCase()
      );

      if (!admin || !admin.password || !bcrypt.compareSync(password, admin.password)) {
        res.status(401).json({ message: 'Invalid Admin Credentials' });
        return;
      }

      const token = jwt.sign(
        { userId: admin.admin_id, role: 'admin', username: admin.username },
        JWT_SECRET,
        { expiresIn: '7d' }
      );

      await logAdminActivity(admin.username, 'Admin Login', 'Admin logged into the portal securely.');

      res.json({
        message: 'Admin login successful',
        token,
        user: { username: admin.username, role: 'admin' }
      });
    } catch (error: any) {
      res.status(500).json({ message: error.message || 'Admin login failed' });
    }
  });

  // Get current user session
  app.get('/api/auth/me', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user;
      if (!user) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }

      const db = await readDb();
      if (user.role === 'admin') {
        const admin = db.admins.find(a => a.admin_id === user.userId);
        if (!admin) {
          res.status(404).json({ message: 'Admin account not found' });
          return;
        }
        res.json({ user: { username: admin.username, role: 'admin' } });
      } else if (user.role === 'staff') {
        const staff = (db.staffs || []).find((s: any) => s.staff_id === user.userId);
        if (!staff) {
          res.status(404).json({ message: 'Staff profile not found' });
          return;
        }
        const { password: _, ...staffData } = staff;
        res.json({ user: { ...staffData, department: staff.department || null, role: 'staff' } });
      } else {
        const student = db.students.find(s => s.student_id === user.userId);
        if (!student) {
          res.status(404).json({ message: 'Student profile not found' });
          return;
        }
        const { password: _, ...studentData } = student;
        res.json({ user: { ...studentData, role: 'student' } });
      }
    } catch (error: any) {
      res.status(500).json({ message: error.message || 'Failed to authenticate user session' });
    }
  });

  // --- Books APIs ---
  app.get('/api/books', async (req: Request, res: Response) => {
    try {
      const db = await readDb();
      let books = db.books;

      // Apply Filters
      const { search, category, author, department, availability } = req.query;

      if (search) {
        const searchStr = (search as string).toLowerCase();
        books = books.filter(
          b =>
            b.book_title.toLowerCase().includes(searchStr) ||
            b.author.toLowerCase().includes(searchStr) ||
            b.ISBN.includes(searchStr)
        );
      }

      if (category) {
        books = books.filter(b => b.category.toLowerCase() === (category as string).toLowerCase());
      }

      if (author) {
        books = books.filter(b => b.author.toLowerCase() === (author as string).toLowerCase());
      }

      if (department) {
        // Match departments conceptually with Shelf Number or Category
        const deptStr = (department as string).toLowerCase();
        books = books.filter(b => b.category.toLowerCase().includes(deptStr) || b.shelf_number.toLowerCase().includes(deptStr));
      }

      if (availability) {
        if (availability === 'available') {
          books = books.filter(b => b.available_quantity > 0);
        } else if (availability === 'out_of_stock') {
          books = books.filter(b => b.available_quantity === 0);
        }
      }

      res.json(books);
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to retrieve books' });
    }
  });

  // Add book (Admin)
  app.post('/api/books', authenticateToken, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { book_title, author, publisher, category, ISBN, total_quantity, shelf_number, book_cover } = req.body;

      if (!book_title || !category || total_quantity === undefined || Number(total_quantity) < 1) {
        res.status(400).json({ message: 'Title, category, and a valid quantity are required' });
        return;
      }

      const db = await readDb();
      if (ISBN) {
        const isbnExists = db.books.some(b => b.ISBN === ISBN);
        if (isbnExists) {
          res.status(400).json({ message: 'A book with this ISBN already exists' });
          return;
        }
      }

      const newBook: Book = {
        book_id: generateId('bk'),
        book_title,
        author,
        publisher: publisher || 'Unknown Publisher',
        category,
        ISBN: ISBN || '',
        total_quantity: Number(total_quantity),
        available_quantity: Number(total_quantity),
        shelf_number: shelf_number || '',
        status: Number(total_quantity) > 0 ? 'available' : 'out_of_stock',
        book_cover: book_cover || 'https://images.unsplash.com/photo-1543002588-bfa74002ed7e?w=200',
        qr_code: `${ISBN || 'NO-ISBN'}-${shelf_number || 'NO-SHELF'}`
      };

      db.books.push(newBook);
      await writeDb(db);

      await logAdminActivity(req.user!.username!, 'Added Book', `Added book "${book_title}" by ${author} to shelf ${shelf_number}.`);

      res.status(201).json({ message: 'Book added successfully', book: newBook });
    } catch (error: any) {
      res.status(500).json({ message: error.message || 'Failed to add book' });
    }
  });

  // Edit book (Admin)
  app.put('/api/books/:id', authenticateToken, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const bookId = req.params.id;
      const { book_title, author, publisher, category, ISBN, total_quantity, shelf_number, book_cover } = req.body;

      const db = await readDb();
      const bookIndex = db.books.findIndex(b => b.book_id === bookId);

      if (bookIndex === -1) {
        res.status(404).json({ message: 'Book not found' });
        return;
      }

      const currentBook = db.books[bookIndex];
      const diffQuantity = Number(total_quantity) - currentBook.total_quantity;
      const newAvailable = currentBook.available_quantity + diffQuantity;

      if (newAvailable < 0) {
        res.status(400).json({ message: 'Cannot decrease total quantity below currently borrowed book count' });
        return;
      }

      const updatedBook: Book = {
        ...currentBook,
        book_title: book_title || currentBook.book_title,
        author: author || currentBook.author,
        publisher: publisher || currentBook.publisher,
        category: category || currentBook.category,
        ISBN: ISBN || currentBook.ISBN,
        total_quantity: Number(total_quantity),
        available_quantity: newAvailable,
        shelf_number: shelf_number || currentBook.shelf_number,
        status: newAvailable > 0 ? 'available' : 'out_of_stock',
        book_cover: book_cover || currentBook.book_cover
      };

      db.books[bookIndex] = updatedBook;
      await writeDb(db);

      await logAdminActivity(req.user!.username!, 'Edited Book', `Edited book details for "${updatedBook.book_title}" (ID: ${bookId}).`);

      res.json({ message: 'Book updated successfully', book: updatedBook });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to update book' });
    }
  });

  // Delete book (Admin)
  app.delete('/api/books/:id', authenticateToken, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const bookId = req.params.id;
      const db = await readDb();

      const hasActiveBorrows = db.borrowHistory.some(h => h.book_id === bookId && h.status === 'borrowed');
      if (hasActiveBorrows) {
        res.status(400).json({ message: 'Cannot delete book: students currently have active borrowings for this book' });
        return;
      }

      const book = db.books.find(b => b.book_id === bookId);
      db.books = db.books.filter(b => b.book_id !== bookId);
      // Clean up requests for this book
      db.borrowRequests = db.borrowRequests.filter(r => r.book_id !== bookId);
      await writeDb(db);

      await logAdminActivity(req.user!.username!, 'Deleted Book', `Deleted book "${book?.book_title || bookId}" from system.`);

      res.json({ message: 'Book deleted successfully' });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to delete book' });
    }
  });

  // --- Borrow Requests APIs ---

  // Get Borrow Requests (Admin sees all, Student sees their own)
  app.get('/api/requests', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const db = await readDb();
      let requests = db.borrowRequests;

      // Join metadata
      const joinedRequests = requests.map(reqItem => {
        const book = db.books.find(b => b.book_id === reqItem.book_id);
        const isStudentReq = reqItem.requester_role === 'student';
        const student = isStudentReq ? db.students.find(s => s.student_id === reqItem.requester_id) : undefined;
        const staff = !isStudentReq ? (db.staffs || []).find((s: any) => s.staff_id === reqItem.requester_id) : undefined;

        return {
          ...reqItem,
          student_name: student?.name || undefined,
          student_register: student?.register_number || undefined,
          staff_name: staff?.name || undefined,
          staff_email: staff?.email || undefined,
          book_title: book?.book_title || 'Unknown Book'
        };
      });

      if (req.user!.role === 'student') {
        const myRequests = joinedRequests.filter(r => r.requester_role === 'student' && r.requester_id === req.user!.userId);
        res.json(myRequests);
        return;
      }

      if (req.user!.role === 'staff') {
        const myRequests = joinedRequests.filter(r => r.requester_role === 'staff' && r.requester_id === req.user!.userId);
        res.json(myRequests);
        return;
      }

      res.json(joinedRequests);
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to retrieve borrowing requests' });
    }
  });


  // Request a Book (Student or Staff)
  app.post('/api/requests', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { book_id, borrow_date, return_date } = req.body;

      if (!req.user || (req.user.role !== 'student' && req.user.role !== 'staff')) {
        res.status(403).json({ message: 'Student or staff access required' });
        return;
      }

      // Store requests in the existing schema (borrow_requests.student_id)
      // using staff's userId as the student_id reference.
      // Admin UI/approvals will work unchanged.
      const requesterId = req.user!.userId;
      const requesterRole = req.user!.role; // 'student' | 'staff'

      if (!book_id || !borrow_date || !return_date) {
        res.status(400).json({ message: 'Book ID, borrow date, and return date are required' });
        return;
      }


      // Max borrow limit: 15 days
      const bDate = new Date(borrow_date);
      const rDate = new Date(return_date);
      const diffTime = rDate.getTime() - bDate.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      if (diffDays <= 0) {
        res.status(400).json({ message: 'Return date must be after the borrow date' });
        return;
      }

      if (diffDays > 15) {
        res.status(400).json({ message: 'Maximum borrowing period is 15 days' });
        return;
      }

      const db = await readDb();
      const book = db.books.find(b => b.book_id === book_id);
      if (!book) {
        res.status(404).json({ message: 'Book not found' });
        return;
      }

      if (book.available_quantity <= 0) {
        res.status(400).json({ message: 'This book is currently out of stock' });
        return;
      }

      // Check if requester has already requested this same book actively
      const alreadyRequested = db.borrowRequests.some(
        r => r.requester_role === requesterRole && r.requester_id === requesterId && r.book_id === book_id && r.status === 'pending'
      );

      // For borrow_history, your current DB has an FK to students(student_id),
      // so we only block “alreadyBorrowed” when the requester is a student.
      // (Staff borrow history would require a DB schema extension to fully support it.)
      const alreadyBorrowed =
        requesterRole === 'student'
          ? db.borrowHistory.some(
              h => h.student_id === requesterId && h.book_id === book_id && (h.status === 'borrowed' || h.status === 'overdue')
            )
          : false;



      if (alreadyRequested) {
        res.status(400).json({ message: 'You already have a pending request for this book' });
        return;
      }

      if (alreadyBorrowed) {
        res.status(400).json({ message: 'You currently have this book borrowed.' });
        return;
      }

      const newRequest: BorrowRequest = {
        student_id:requesterId,
        request_id: generateId('req'),
        requester_role: requesterRole,
        requester_id: requesterId,
        book_id,
        request_date: new Date().toISOString().split('T')[0],
        borrow_date,
        return_date,
        status: 'pending'
      };


      db.borrowRequests.push(newRequest);
      await writeDb(db);

      res.status(201).json({ message: 'Borrowing request submitted successfully', request: newRequest });
    } catch (error: any) {
      console.error('POST /api/requests failed:', error);
      res.status(500).json({ message: error?.message || error?.toString?.() || 'Failed to submit borrow request' });
    }
  });

  // Approve Borrow Request (Admin)
  app.post('/api/requests/:id/approve', authenticateToken, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const reqId = req.params.id;
      const db = await readDb();
      const requestIndex = db.borrowRequests.findIndex(r => r.request_id === reqId);

      if (requestIndex === -1) {
        res.status(404).json({ message: 'Request not found' });
        return;
      }

      const request = db.borrowRequests[requestIndex];

      if (request.status !== 'pending') {
        res.status(400).json({ message: 'This request has already been processed' });
        return;
      }

      const bookIndex = db.books.findIndex(b => b.book_id === request.book_id);
      if (bookIndex === -1) {
        res.status(404).json({ message: 'Book associated with request not found' });
        return;
      }

      const book = db.books[bookIndex];
      if (book.available_quantity <= 0) {
        res.status(400).json({ message: 'Book is currently out of stock' });
        return;
      }

      // Approve request
      request.status = 'approved';

      // Update book quantity
      book.available_quantity -= 1;
      if (book.available_quantity === 0) {
        book.status = 'out_of_stock';
      }

      // Create Borrow History
      const newBorrow: BorrowHistory = {
        student_id: request.requester_id,
        borrow_id: generateId('bor'),
        requester_role: request.requester_role,
        requester_id: request.requester_id,
        book_id: request.book_id,
        borrow_date: request.borrow_date,
        due_date: request.return_date,
        fine: 0,
        status: 'borrowed'
      };


      db.borrowHistory.push(newBorrow);
      await writeDb(db);

      await logAdminActivity(
        req.user!.username!,
        'Approved Request',
        `Approved borrow request ${reqId} for student ${request.student_id} on "${book.book_title}".`
      );

      // Send Email Notification
      const student = db.students.find(s => s.student_id === request.student_id);
      if (student) {
        const subject = 'Borrowing Request APPROVED - College Library';
        const body = `Hello ${student.name},\n\nGood news! Your borrowing request for the book "${book.book_title}" has been APPROVED.\n\nBorrow Date: ${request.borrow_date}\nDue Date (Return by): ${request.return_date}\n\nPlease collect the book from Shelf ${book.shelf_number} within 2 days.\n\nHappy reading!\nCollege Library Administration`;
        await sendNotificationEmail(student.email, subject, body, 'request_status');
      }

      res.json({ message: 'Request approved successfully', request });
    } catch (error: any) {
      res.status(500).json({ message: error.message || 'Failed to approve request' });
    }
  });

  // Reject Borrow Request (Admin)
  app.post('/api/requests/:id/reject', authenticateToken, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const reqId = req.params.id;
      const { remark } = req.body;

      const db = await readDb();
      const requestIndex = db.borrowRequests.findIndex(r => r.request_id === reqId);

      if (requestIndex === -1) {
        res.status(404).json({ message: 'Request not found' });
        return;
      }

      const request = db.borrowRequests[requestIndex];

      if (request.status !== 'pending') {
        res.status(400).json({ message: 'Request has already been processed' });
        return;
      }

      // Reject request
      request.status = 'rejected';
      request.admin_remark = remark || 'Rejected by Library Administration';
      await writeDb(db);

      await logAdminActivity(
        req.user!.username!,
        'Rejected Request',
        `Rejected borrow request ${reqId} for student ${request.student_id}. Remarks: ${request.admin_remark}`
      );

      // Send Email Notification
      const student = db.students.find(s => s.student_id === request.student_id);
      const book = db.books.find(b => b.book_id === request.book_id);
      if (student && book) {
        const subject = 'Borrowing Request REJECTED - College Library';
        const body = `Hello ${student.name},\n\nWe regret to inform you that your borrowing request for the book "${book.book_title}" has been rejected.\n\nReason/Remark: ${request.admin_remark}\n\nYou may request other available books, or contact the library front desk for assistance.\n\nRegards,\nCollege Library Administration`;
        await sendNotificationEmail(student.email, subject, body, 'request_status');
      }

      res.json({ message: 'Request rejected successfully', request });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to reject request' });
    }
  });

  // --- Borrow History & Returns APIs ---

  // Get Borrow History (Admin sees all, Student sees their own)
  app.get('/api/history', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {

    try {
      const db = await readDb();
      let history = db.borrowHistory;


      // Join requester and book metadata
      const joinedHistory = history.map(item => {
        const book = db.books.find(b => b.book_id === item.book_id);
        const isStudentReq = item.requester_role === 'student';
        const student = isStudentReq ? db.students.find(s => s.student_id === item.requester_id) : undefined;
        const staff = !isStudentReq ? (db.staffs || []).find((s: any) => s.staff_id === item.requester_id) : undefined;

        return {
          ...item,
          student_name: student?.name || undefined,
          student_register: student?.register_number || undefined,
          staff_name: staff?.name || undefined,
          staff_email: staff?.email || undefined,
          book_title: book?.book_title || 'Unknown Book'
        };
      });

      if (req.user!.role === 'student') {
        res.json(joinedHistory.filter(h => h.requester_role === 'student' && h.requester_id === req.user!.userId));
        return;
      }

      if (req.user!.role === 'staff') {
        res.json(joinedHistory.filter(h => h.requester_role === 'staff' && h.requester_id === req.user!.userId));
        return;
      }

      res.json(joinedHistory);

    } catch (error: any) {
      res.status(500).json({ message: 'Failed to retrieve borrow history' });
    }
  });

  // Return Request / Process Return (Student starts return, or Admin returns directly)
  // Lost / Damaged workflow (Student/Staff reports, Admin resolves with fine amount + apology)
  app.post('/api/history/:id/report-lost-damaged', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const borrowId = req.params.id;
      const { reason, damage_description, report_type } = req.body as {
        reason: string;
        damage_description?: string;
        report_type: 'lost' | 'damaged';
      };

      if (!req.user || (req.user.role !== 'student' && req.user.role !== 'staff')) {
        res.status(403).json({ message: 'Student or staff access required' });
        return;
      }

      if (!reason || !report_type || (report_type !== 'lost' && report_type !== 'damaged')) {
        res.status(400).json({ message: 'Reason and report_type (lost/damaged) are required' });
        return;
      }

      const db = await readDb();
      const historyIndex = db.borrowHistory.findIndex(h => h.borrow_id === borrowId);
      if (historyIndex === -1) {
        res.status(404).json({ message: 'Borrow record not found' });
        return;
      }

      const record = db.borrowHistory[historyIndex];

      // Only owner can report
      if (record.requester_id !== req.user!.userId) {
        res.status(403).json({ message: 'Unauthorized report action' });
        return;
      }

      if (record.status === 'returned' || record.status === 'lost_resolved' || record.status === 'damaged_resolved') {
        res.status(400).json({ message: 'This item is already settled/closed' });
        return;
      }

      // Only allow reporting while still active (borrowed/overdue)
      if (record.status !== 'borrowed' && record.status !== 'overdue') {
        res.status(400).json({ message: 'Lost/Damaged report can be submitted only for active loans' });
        return;
      }

      record.lost_or_damaged_reason = reason;
      record.damage_description = damage_description;

      record.settlement_amount = null as any;
      record.settlement_apology_message = null as any;

      record.status = report_type === 'lost' ? 'lost_pending_admin' : 'damaged_pending_admin';

      // Keep fine as-is for overdue; admin will set settlement later
      await writeDb(db);

      // Email to user with apology + next steps placeholder (fine amount later)
      const notifyTarget = record.requester_role === 'student'
        ? db.students.find(s => s.student_id === record.requester_id)
        : (db.staffs || []).find((s: any) => s.staff_id === record.requester_id);
      if (notifyTarget) {
        const subject = report_type === 'lost' ? 'Lost Book Report - College Library' : 'Damaged Book Report - College Library';
        const apology =
          'We are sorry for the trouble. Our library administration has received your report.';
        const body = `Hello ${notifyTarget.name},\n\n${apology}\n\nWe have received your LOST/DAMAGED report for the book "${(db.books.find(b => b.book_id === record.book_id)?.book_title) || 'Unknown Book'}".\n\nReason: ${reason}\n${damage_description ? `Damage Description: ${damage_description}\n` : ''}\n\nNext Step: The Admin will review your request and update the fine amount. You will receive an email once the settlement amount is confirmed.\n\nPlease wait for the admin update.\n\nRegards,\nCollege Library Administration`;
        await sendNotificationEmail(notifyTarget.email, subject, body, 'request_status');
      }

      return res.json({ message: 'Lost/Damaged report submitted successfully', record });
    } catch (error: any) {
      res.status(500).json({ message: error.message || 'Failed to submit lost/damaged report' });
    }
  });

  app.post('/api/history/:id/resolve-lost-damaged', authenticateToken, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const borrowId = req.params.id;
      const { settlement_amount, settlement_apology_message } = req.body as {
        settlement_amount: number;
        settlement_apology_message: string;
      };

      if (settlement_amount === undefined || settlement_amount === null || Number(settlement_amount) < 0) {
        res.status(400).json({ message: 'A valid settlement_amount is required' });
        return;
      }
      if (!settlement_apology_message || !settlement_apology_message.trim()) {
        res.status(400).json({ message: 'settlement_apology_message is required' });
        return;
      }

      const db = await readDb();
      const historyIndex = db.borrowHistory.findIndex(h => h.borrow_id === borrowId);
      if (historyIndex === -1) {
        res.status(404).json({ message: 'Borrow record not found' });
        return;
      }

      const record = db.borrowHistory[historyIndex];

      // Must be pending admin
      if (record.status !== 'lost_pending_admin' && record.status !== 'damaged_pending_admin') {
        res.status(400).json({ message: 'This lost/damaged request is not pending admin resolution' });
        return;
      }

      const isLost = record.status === 'lost_pending_admin';
      record.settlement_amount = Number(settlement_amount);
      record.settlement_apology_message = settlement_apology_message;
      record.fine = Number(settlement_amount);
      record.status = isLost ? 'lost_resolved' : 'damaged_resolved';

      await writeDb(db);

      const notifyTarget = record.requester_role === 'student'
        ? db.students.find(s => s.student_id === record.requester_id)
        : (db.staffs || []).find((s: any) => s.staff_id === record.requester_id);
      const book = db.books.find(b => b.book_id === record.book_id);

      if (notifyTarget && book) {
        const subject = isLost ? 'Lost Book Settlement Confirmed - College Library' : 'Damaged Book Settlement Confirmed - College Library';
        const body = `Hello ${notifyTarget.name},\n\n${settlement_apology_message}\n\nYour fine amount for the book "${book.book_title}" is ₹${record.settlement_amount}.\n\nPlease pay the amount at the College Fees Department and submit the payment receipt to the library.\n\nThank you.\n\nRegards,\nCollege Library Administration`;
        await sendNotificationEmail(notifyTarget.email, subject, body, 'request_status');
      }

      await logAdminActivity(
        req.user!.username!,
        'Resolved Lost/Damaged Report',
        `Resolved borrow ID ${borrowId} as ${isLost ? 'lost' : 'damaged'} with settlement ₹${record.settlement_amount}.`
      );

      return res.json({ message: 'Settlement resolved successfully', record });
    } catch (error: any) {
      res.status(500).json({ message: error.message || 'Failed to resolve lost/damaged report' });
    }
  });

  // Submit Payment Receipt (Student/Staff, after admin has set the settlement amount)
  // Accepts a base64-encoded photo of the receipt OR salary deduction request
  app.post('/api/history/:id/submit-payment-receipt', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const borrowId = req.params.id;
      const { receipt_photo, payment_method } = req.body as { receipt_photo?: string; payment_method?: string };

      if (!req.user || (req.user.role !== 'student' && req.user.role !== 'staff')) {
        res.status(403).json({ message: 'Student or staff access required' });
        return;
      }

      if (!payment_method || !['paid', 'salary_deduction', 'sem_fees'].includes(payment_method)) {
        res.status(400).json({ message: 'Please select a valid payment method' });
        return;
      }

      if (payment_method === 'salary_deduction' && req.user!.role !== 'staff') {
        res.status(400).json({ message: 'Salary deduction is only available to staff' });
        return;
      }

      if (payment_method === 'sem_fees' && req.user!.role !== 'student') {
        res.status(400).json({ message: 'Semester fees payment is only available to students' });
        return;
      }

      if (payment_method === 'paid' && (!receipt_photo || !receipt_photo.trim())) {
        res.status(400).json({ message: 'Please upload a photo of your payment receipt' });
        return;
      }

      const db = await readDb();
      const historyIndex = db.borrowHistory.findIndex(h => h.borrow_id === borrowId);
      if (historyIndex === -1) {
        res.status(404).json({ message: 'Borrow record not found' });
        return;
      }

      const record = db.borrowHistory[historyIndex];

      if (record.requester_id !== req.user!.userId) {
        res.status(403).json({ message: 'Unauthorized action' });
        return;
      }

      if (record.status !== 'lost_resolved' && record.status !== 'damaged_resolved') {
        res.status(400).json({ message: 'A payment receipt can only be submitted after the library has confirmed your settlement amount' });
        return;
      }

      // Store receipt data
      record.receipt_reference = payment_method === 'paid' ? receipt_photo!.trim() : payment_method;
      record.payment_method = payment_method as 'paid' | 'salary_deduction' | 'sem_fees';
      record.receipt_submitted_at = toMySQLDateTime();
      record.status = record.status === 'lost_resolved' ? 'lost_receipt_submitted' : 'damaged_receipt_submitted';

      await writeDb(db);

      const book = db.books.find(b => b.book_id === record.book_id);
      const methodLabel = payment_method === 'paid' ? 'receipt photo' : payment_method === 'salary_deduction' ? 'salary deduction request' : 'semester fees payment request';
      await logAdminActivity(
        'system',
        'Payment Receipt Submitted',
        `Borrower submitted ${methodLabel} for borrow ID ${borrowId}${book ? ` ("${book.book_title}")` : ''}. Awaiting admin verification.`
      );

      res.json({ message: 'Payment receipt submitted. The library will verify and finalize your return shortly.', record });
    } catch (error: any) {
      res.status(500).json({ message: error.message || 'Failed to submit payment receipt' });
    }
  });

  // Return Request / Process Return (Student starts return, or Admin returns directly)
  app.post('/api/history/:id/return', authenticateToken, async (req: AuthenticatedRequest, res: Response) => { 
    try {
      const borrowId = req.params.id;
      const db = await readDb();
      const historyIndex = db.borrowHistory.findIndex(h => h.borrow_id === borrowId);

      if (historyIndex === -1) {
        res.status(404).json({ message: 'Borrow record not found' });
        return;
      }

      const record = db.borrowHistory[historyIndex];

      if (record.status === 'returned') {
        res.status(400).json({ message: 'This book has already been returned' });
        return;
      }

      // Block return while a lost/damaged report is open but not yet paid.
      // The borrower must submit a payment receipt first; admin then finalizes it.
      const blockedUntilReceipt = ['lost_pending_admin', 'damaged_pending_admin', 'lost_resolved', 'damaged_resolved'];
      if (blockedUntilReceipt.includes(record.status)) {
        res.status(400).json({ message: 'This item has an active lost/damaged report. Please submit your payment receipt before it can be marked returned.' });
        return;
      }

      const isReceiptStage = record.status === 'lost_receipt_submitted' || record.status === 'damaged_receipt_submitted';

      // Only library administration can finalize a return once a receipt has been submitted
      if (isReceiptStage && req.user!.role !== 'admin') {
        res.status(403).json({ message: 'Only library administration can finalize this return after verifying your payment receipt.' });
        return;
      }

      // Ownership check applies to both students and staff on normal (non-admin) returns
      if (req.user!.role !== 'admin' && record.requester_id !== req.user!.userId) {
        res.status(403).json({ message: 'Unauthorized return action' });
        return;
      }

      const todayStr = new Date().toISOString().split('T')[0];
      const wasLost = record.status === 'lost_receipt_submitted';

      // For a settled lost/damaged item, the fine is the settlement amount already agreed on.
      // For a normal return, calculate the standard overdue fine.
      const fine = isReceiptStage && record.settlement_amount != null
        ? record.settlement_amount
        : calculateOverdueFine(record.due_date, todayStr);

      // Process Return
      record.returned_date = todayStr;
      record.fine = fine;
      record.status = 'returned';

      // Increment Book Quantity — but a LOST book never physically comes back, so skip restocking it.
      // A DAMAGED book (or a normal return) does come back physically.
      if (!wasLost) {
        const bookIndex = db.books.findIndex(b => b.book_id === record.book_id);
        if (bookIndex !== -1) {
          const book = db.books[bookIndex];
          book.available_quantity += 1;
          book.status = 'available';
        }
      }

      await writeDb(db);

      const actorName = req.user!.role === 'admin' ? req.user!.username! : `${record.requester_role} (${req.user!.userId})`;
      await logAdminActivity(
        req.user!.role === 'admin' ? req.user!.username! : 'system',
        wasLost ? 'Lost Book Settlement Finalized' : 'Book Returned',
        `Return processed for borrow ID ${borrowId} by ${actorName}. Amount charged: ₹${fine}.`
      );

      // Send Email receipt (works for both students and staff)
      const notifyTarget = record.requester_role === 'student'
        ? db.students.find(s => s.student_id === record.requester_id)
        : (db.staffs || []).find((s: any) => s.staff_id === record.requester_id);
      const book = db.books.find(b => b.book_id === record.book_id);
      if (notifyTarget && book) {
        const subject = wasLost ? 'Lost Book Settlement Finalized - College Library' : 'Book Returned Receipt - College Library';
        const body = `Hello ${notifyTarget.name},\n\nWe have successfully ${wasLost ? 'closed out the lost book settlement for' : 'received the returned copy of'} "${book.book_title}".\n\n${wasLost ? 'Settled' : 'Returned'} Date: ${todayStr}\nAmount Charged: ₹${fine}\n\nThank you.\n\nRegards,\nCollege Library Administration`;
        await sendNotificationEmail(notifyTarget.email, subject, body, 'request_status');
      }

      res.json({ message: 'Book returned successfully', record, fine });
    } catch (error: any) {
      res.status(500).json({ message: error.message || 'Failed to process return' });
    }
  });

  // --- Students APIs (Admin) ---
  app.get('/api/students', authenticateToken, requireAdmin, async (req: Request, res: Response) => {
    try {
      const db = await readDb();

      const studentDetails = db.students.map(std => {
        // Find total borrowings, active borrowings, overdue, and fines
        const stdHistory = db.borrowHistory.filter(h => h.student_id === std.student_id);
        const totalBorrowCount = stdHistory.length;
        const activeBorrowCount = stdHistory.filter(h => h.status === 'borrowed' || h.status === 'overdue').length;
        const totalFines = stdHistory.reduce((acc, h) => acc + h.fine, 0);

        const { password: _, ...studentData } = std;
        return {
          ...studentData,
          totalBorrowCount,
          activeBorrowCount,
          totalFines
        };
      });
      // --- Staff APIs (Admin) ---
  app.get('/api/staffs', authenticateToken, requireAdmin, async (req: Request, res: Response) => {
    try {
      const db = await readDb();
      const staffDetails = (db.staffs || []).map((stf: any) => {
        const { password: _, ...staffData } = stf;
        return staffData;
      });
      res.json(staffDetails);
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to retrieve staff list' });
    }
  });

      res.json(studentDetails);
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to retrieve students list' });
    }
  });

  // --- Stats and Reports ---
  app.get('/api/admin/stats', authenticateToken, requireAdmin, async (req: Request, res: Response) => {
    try {
      const stats = await getDashboardStats();
      res.json(stats);
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to compute dashboard stats' });
    }
  });

  app.get('/api/admin/reports', authenticateToken, requireAdmin, async (req: Request, res: Response) => {
    try {
      const db = await readDb();

      // Chart 1: Books Available by Category
      const booksByCategory: Record<string, number> = {};
      db.books.forEach(b => {
        booksByCategory[b.category] = (booksByCategory[b.category] || 0) + (b.available_quantity || 0);
      });

      const booksAvailableByCategory = Object.keys(booksByCategory).map(name => ({
        name,
        available: booksByCategory[name]
      }));

      // Chart 2: Students by Department
      const studentsByDepartmentMap: Record<string, number> = {};
      db.students.forEach(s => {
        const dep = s.department || 'Unknown';
        studentsByDepartmentMap[dep] = (studentsByDepartmentMap[dep] || 0) + 1;
      });

      const studentsByDepartment = Object.keys(studentsByDepartmentMap).map(dep => ({
        name: dep,
        count: studentsByDepartmentMap[dep]
      }));

      res.json({
        activityLogs: db.activityLogs.slice(0, 50), // Send last 50 activity logs
        emailLogs: db.emailLogs.slice(0, 50),
        chartsData: {
          booksAvailableByCategory,
          studentsByDepartment
        }
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to retrieve reports data' });
    }
  });

  // --- Reminder Scan / Check Trigger ---
  // Checks active loans. If close to due (within 5 days), send reminder. If past due date, mark overdue and alert.
  app.post('/api/reminders/trigger-check', authenticateToken, async (req: Request, res: Response) => {
    try {
      const db = await readDb();
      let remindersSentCount = 0;
      let overdueMarkedCount = 0;
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      for (let record of db.borrowHistory) {
        if (record.status === 'borrowed' || record.status === 'overdue') {
          const student = db.students.find(s => s.student_id === record.student_id);
          const book = db.books.find(b => b.book_id === record.book_id);

          if (!student || !book) continue;

          const dueDate = new Date(record.due_date);
          dueDate.setHours(0, 0, 0, 0);

          const timeDiff = dueDate.getTime() - today.getTime();
          const daysLeft = Math.ceil(timeDiff / (1000 * 60 * 60 * 24));

          if (daysLeft < 0) {
            // Overdue
            if (record.status !== 'overdue') {
              record.status = 'overdue';
              overdueMarkedCount++;
            }
            // Re-calculate fine accrued
            record.fine = calculateOverdueFine(record.due_date);

            const subject = 'OVERDUE NOTICE: College Library Book Return Immediate Action';
            const body = `Hello ${student.name},\n\nYour borrowed book "${book.book_title}" is OVERDUE. It was due on ${record.due_date}.\n\nAn overdue fine of ₹5 per day is actively accumulating. Current Accrued Fine: ₹${record.fine}.\n\nPlease return it immediately to avoid student record holds.\n\nCollege Library Administration`;


            await sendNotificationEmail(student.email, subject, body, 'reminder_overdue');
            remindersSentCount++;
          } else if (daysLeft <= 5 && daysLeft >= 0) {
            // Borrowed Days >= 10, meaning 5 or fewer days remaining
            const subject = 'Upcoming Due Date Reminder - College Library';
            const body = `Hello ${student.name},\n\nThis is an automated friendly reminder that your borrowed book "${book.book_title}" is due in ${daysLeft} days (Due Date: ${record.due_date}).\n\nPlease return it before the due date to avoid fine penalties.\n\nCollege Library Administration`;

            await sendNotificationEmail(student.email, subject, body, 'reminder_due');
            remindersSentCount++;
          }
        }
      }

      await writeDb(db);

      res.json({
        message: 'Reminder scan completed successfully',
        remindersSent: remindersSentCount,
        overdueMarked: overdueMarkedCount
      });
    } catch (error: any) {
      res.status(500).json({ message: error.message || 'Reminder scan failed' });
    }
  });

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
    // SPA Fallback
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[LMS SERVER] Full-stack library system listening on port ${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start LMS full-stack server:', err);
});