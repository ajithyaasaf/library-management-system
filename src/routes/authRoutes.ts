import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import {
  createStaff,
  createStudent,
  findAdminById,
  findAdminByUsername,
  findDefaultAdminForDev,
  findOrCreateDevStaff,
  findOrCreateDevStudent,
  findStaffByEmail,
  findStaffById,
  findStudentById,
  findStudentByRegisterNumber,
  findStudentByRegisterOrEmail,
  logAdminActivity,
  updateStaffDepartment,
} from '../db/dbManager';
import { ALL_VALID_DEPARTMENTS } from '../constants';
import {
  AuthenticatedRequest,
  authenticateToken,
  signAuthToken,
} from '../middleware/auth';

const router = Router();

router.post('/student/register', async (req: Request, res: Response) => {
  try {
    const { register_number, name, department, year, email, phone, password, profile_photo } =
      req.body;

    if (!register_number || !name || !department || !year || !email || !password) {
      res.status(400).json({ message: 'Missing required fields for student registration' });
      return;
    }

    const exists = await findStudentByRegisterOrEmail(register_number, email);
    if (exists) {
      res.status(400).json({ message: 'Student with this Register Number or Email already exists' });
      return;
    }

    const passwordHash = bcrypt.hashSync(password, bcrypt.genSaltSync(10));
    const newStudent = await createStudent({
      register_number,
      name,
      department,
      year,
      email,
      phone,
      passwordHash,
      profile_photo,
    });

    const token = signAuthToken({
      userId: newStudent.student_id,
      role: 'student',
      registerNumber: newStudent.register_number,
      name: newStudent.name,
      email: newStudent.email,
    });

    res.status(201).json({
      message: 'Registration successful',
      token,
      user: { ...newStudent, role: 'student' },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Registration failed' });
  }
});

router.post('/student/login', async (req: Request, res: Response) => {
  try {
    const { register_number, password } = req.body;
    if (!register_number || !password) {
      res.status(400).json({ message: 'Register number and password are required' });
      return;
    }

    const student = await findStudentByRegisterNumber(register_number);
    if (!student || !student.password || !bcrypt.compareSync(password, student.password)) {
      res.status(401).json({ message: 'Invalid Register Number or Password' });
      return;
    }

    const token = signAuthToken({
      userId: student.student_id,
      role: 'student',
      registerNumber: student.register_number,
      name: student.name,
      email: student.email,
    });

    const { password: _, ...studentData } = student;
    res.json({
      message: 'Login successful',
      token,
      user: { ...studentData, role: 'student' },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Login failed' });
  }
});

router.post('/staff/login', async (req: Request, res: Response) => {
  try {
    const { email, password, department } = req.body;
    if (!email || !password) {
      res.status(400).json({ message: 'Email and password are required' });
      return;
    }

    const emailStr = String(email).trim().toLowerCase();
    if (!emailStr.endsWith('@sankara.ac.in')) {
      res.status(401).json({ message: 'Staff email must be at @sankara.ac.in' });
      return;
    }

    let staff = await findStaffByEmail(emailStr);

    if (!staff) {
      if (!department || !ALL_VALID_DEPARTMENTS.includes(department)) {
        res
          .status(400)
          .json({ message: 'A valid department is required for first-time staff sign-up' });
        return;
      }

      const passwordHash = bcrypt.hashSync(password, bcrypt.genSaltSync(10));
      const derivedName = emailStr.split('@')[0].replace(/[._]/g, ' ');
      staff = await createStaff({
        email: emailStr,
        name: derivedName,
        passwordHash,
        department,
      });
    } else {
      // Verify password before updating department metadata
      if (!staff.password || !bcrypt.compareSync(password, staff.password)) {
        res.status(401).json({ message: 'Invalid Staff Credentials' });
        return;
      }

      if (department && ALL_VALID_DEPARTMENTS.includes(department) && staff.department !== department) {
        await updateStaffDepartment(staff.staff_id, department);
        staff.department = department;
      }
    }

    const token = signAuthToken({
      userId: staff.staff_id,
      role: 'staff',
      email: staff.email,
      name: staff.name,
    });

    res.json({
      message: 'Staff login successful',
      token,
      user: {
        staff_id: staff.staff_id,
        email: staff.email,
        name: staff.name || null,
        department: staff.department || null,
        role: 'staff',
      },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Staff login failed' });
  }
});

router.post('/admin/login', async (req: Request, res: Response) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      res.status(400).json({ message: 'Username and password are required' });
      return;
    }

    const admin = await findAdminByUsername(username);
    if (!admin || !admin.password || !bcrypt.compareSync(password, admin.password)) {
      res.status(401).json({ message: 'Invalid Admin Credentials' });
      return;
    }

    const token = signAuthToken({
      userId: admin.admin_id,
      role: 'admin',
      username: admin.username,
    });

    await logAdminActivity(admin.username, 'Admin Login', 'Admin logged into the portal securely.');

    res.json({
      message: 'Admin login successful',
      token,
      user: { username: admin.username, role: 'admin' },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Admin login failed' });
  }
});

router.post('/dev-login', async (req: Request, res: Response) => {
  if (process.env.NODE_ENV === 'production') {
    res.status(404).json({ message: 'Not found' });
    return;
  }

  try {
    const { role } = req.body as { role?: 'student' | 'staff' | 'admin' };

    if (role === 'admin') {
      const admin = await findDefaultAdminForDev();
      if (!admin) {
        res.status(404).json({ message: 'No admin account available for dev login' });
        return;
      }

      const token = signAuthToken({
        userId: admin.admin_id,
        role: 'admin',
        username: admin.username,
      });

      await logAdminActivity(admin.username, 'Admin Login', 'Dev quick login into admin portal.');
      res.json({
        message: 'Dev admin login successful',
        token,
        user: { username: admin.username, role: 'admin' },
      });
      return;
    }

    if (role === 'staff') {
      const staff = await findOrCreateDevStaff();
      const token = signAuthToken({
        userId: staff.staff_id,
        role: 'staff',
        email: staff.email,
        name: staff.name,
      });

      res.json({
        message: 'Dev staff login successful',
        token,
        user: { ...staff, department: staff.department || null, role: 'staff' },
      });
      return;
    }

    if (role === 'student') {
      const student = await findOrCreateDevStudent();
      const token = signAuthToken({
        userId: student.student_id,
        role: 'student',
        registerNumber: student.register_number,
        name: student.name,
        email: student.email,
      });

      res.json({
        message: 'Dev student login successful',
        token,
        user: { ...student, role: 'student' },
      });
      return;
    }

    res.status(400).json({ message: 'Invalid role for dev login' });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Dev login failed' });
  }
});

router.get('/me', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    if (!user) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }

    if (user.role === 'admin') {
      const admin = await findAdminById(user.userId);
      if (!admin) {
        res.status(404).json({ message: 'Admin account not found' });
        return;
      }
      res.json({ user: { username: admin.username, role: 'admin' } });
      return;
    }

    if (user.role === 'staff') {
      const staff = await findStaffById(user.userId);
      if (!staff) {
        res.status(404).json({ message: 'Staff profile not found' });
        return;
      }
      res.json({ user: { ...staff, department: staff.department || null, role: 'staff' } });
      return;
    }

    const student = await findStudentById(user.userId);
    if (!student) {
      res.status(404).json({ message: 'Student profile not found' });
      return;
    }
    res.json({ user: { ...student, role: 'student' } });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Failed to authenticate user session' });
  }
});

export default router;
