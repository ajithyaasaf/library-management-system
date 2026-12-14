import { Router, Response } from 'express';
import {
  findStaffById,
  findStudentById,
  getAdminReports,
  getDashboardStats,
  listEmailsByRecipient,
  listStaffsWithStats,
  listStudentsWithStats,
  scanAndUpdateOverdueLoans,
} from '../db/dbManager';
import {
  AuthenticatedRequest,
  authenticateToken,
  requireAdmin,
} from '../middleware/auth';
import { sendNotificationEmail } from '../utils/mailer';

const router = Router();

router.get('/students', authenticateToken, requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const students = await listStudentsWithStats();
    res.json(students);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to retrieve students list' });
  }
});

router.get('/staffs', authenticateToken, requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const staffs = await listStaffsWithStats();
    res.json(staffs);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to retrieve staff list' });
  }
});

router.get('/admin/stats', authenticateToken, requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const stats = await getDashboardStats();
    res.json(stats);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to compute dashboard stats' });
  }
});

router.get('/admin/reports', authenticateToken, requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const reports = await getAdminReports();
    res.json(reports);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to retrieve reports data' });
  }
});

router.get('/emails/my', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user!;
    let email = user.email || user.username;

    if (!email && user.role === 'student') {
      email = (await findStudentById(user.userId))?.email;
    } else if (!email && user.role === 'staff') {
      email = (await findStaffById(user.userId))?.email;
    }

    if (!email) {
      res.json([]);
      return;
    }

    const emails = await listEmailsByRecipient(email);
    res.json(emails);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to retrieve email notifications' });
  }
});

router.post(
  '/reminders/trigger-check',
  authenticateToken,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const scope =
        user.role === 'student' || user.role === 'staff'
          ? { role: user.role, userId: user.userId }
          : undefined;

      const { overdueMarked, notifications } = await scanAndUpdateOverdueLoans(scope);

      let remindersSent = 0;
      for (const item of notifications) {
        if (item.type === 'reminder_overdue') {
          const subject = 'OVERDUE NOTICE: College Library Book Return Immediate Action';
          const body = `Hello ${item.name},\n\nYour borrowed book "${item.bookTitle}" is OVERDUE. It was due on ${item.dueDate}.\n\nAn overdue fine of ₹5 per day is actively accumulating. Current Accrued Fine: ₹${item.fine}.\n\nPlease return it immediately to avoid student record holds.\n\nCollege Library Administration`;
          await sendNotificationEmail(item.email, subject, body, 'reminder_overdue');
        } else {
          const subject = 'Upcoming Due Date Reminder - College Library';
          const body = `Hello ${item.name},\n\nThis is an automated friendly reminder that your borrowed book "${item.bookTitle}" is due in ${item.daysLeft} days (Due Date: ${item.dueDate}).\n\nPlease return it before the due date to avoid fine penalties.\n\nCollege Library Administration`;
          await sendNotificationEmail(item.email, subject, body, 'reminder_due');
        }
        remindersSent += 1;
      }

      res.json({
        message: 'Reminder scan completed successfully',
        remindersSent,
        overdueMarked,
      });
    } catch (error: any) {
      res.status(500).json({ message: error.message || 'Reminder scan failed' });
    }
  }
);

export default router;
