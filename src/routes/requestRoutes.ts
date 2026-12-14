import { Router, Response } from 'express';
import {
  approveRequest,
  calculateDateDiffDays,
  createRequest,
  listRequests,
  rejectRequest,
} from '../db/dbManager';
import { MAX_BORROW_DAYS } from '../constants';
import {
  AuthenticatedRequest,
  authenticateToken,
  requireAdmin,
  requireRole,
} from '../middleware/auth';
import { sendNotificationEmail } from '../utils/mailer';

const router = Router();

router.get('/', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user!;
    const scope =
      user.role === 'student' || user.role === 'staff'
        ? { role: user.role, userId: user.userId }
        : undefined;
    const requests = await listRequests(scope);
    res.json(requests);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to retrieve borrowing requests' });
  }
});

router.post(
  '/',
  authenticateToken,
  requireRole('student', 'staff'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { book_id, borrow_date, return_date } = req.body;
      if (!book_id || !borrow_date || !return_date) {
        res.status(400).json({ message: 'Book ID, borrow date, and return date are required' });
        return;
      }

      const diffDays = calculateDateDiffDays(borrow_date, return_date);
      if (diffDays <= 0) {
        res.status(400).json({ message: 'Return date must be after the borrow date' });
        return;
      }
      if (diffDays > MAX_BORROW_DAYS) {
        res.status(400).json({ message: `Maximum borrowing period is ${MAX_BORROW_DAYS} days` });
        return;
      }

      const requesterRole = req.user!.role as 'student' | 'staff';
      const result = await createRequest({
        requesterRole,
        requesterId: req.user!.userId,
        bookId: book_id,
        borrowDate: borrow_date,
        returnDate: return_date,
      });

      if (result.status === 'book_not_found') {
        res.status(404).json({ message: 'Book not found' });
        return;
      }
      if (result.status === 'out_of_stock') {
        res.status(400).json({ message: 'This book is currently out of stock' });
        return;
      }
      if (result.status === 'already_requested') {
        res.status(400).json({ message: 'You already have a pending request for this book' });
        return;
      }
      if (result.status === 'already_borrowed') {
        res.status(400).json({ message: 'You currently have this book borrowed.' });
        return;
      }

      res.status(201).json({
        message: 'Borrowing request submitted successfully',
        request: result.request,
      });
    } catch (error: any) {
      console.error('POST /api/requests failed:', error);
      res.status(500).json({ message: error?.message || 'Failed to submit borrow request' });
    }
  }
);

router.post(
  '/:id/approve',
  authenticateToken,
  requireAdmin,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await approveRequest(req.params.id, req.user!.username!);

      if (result.status === 'not_found') {
        res.status(404).json({ message: 'Request not found' });
        return;
      }
      if (result.status === 'already_processed') {
        res.status(400).json({ message: 'This request has already been processed' });
        return;
      }
      if (result.status === 'book_not_found') {
        res.status(404).json({ message: 'Book associated with request not found' });
        return;
      }
      if (result.status === 'out_of_stock') {
        res.status(400).json({ message: 'Book is currently out of stock' });
        return;
      }

      if (result.borrower?.email && result.request) {
        const subject = 'Borrowing Request APPROVED - College Library';
        const body = `Hello ${result.borrower.name},\n\nGood news! Your borrowing request for the book "${result.bookTitle}" has been APPROVED.\n\nBorrow Date: ${result.request.borrow_date}\nDue Date (Return by): ${result.request.return_date}\n\nPlease collect the book from Shelf ${result.shelfNumber} within 2 days.\n\nHappy reading!\nCollege Library Administration`;
        await sendNotificationEmail(result.borrower.email, subject, body, 'request_status');
      }

      res.json({ message: 'Request approved successfully', request: result.request });
    } catch (error: any) {
      res.status(500).json({ message: error.message || 'Failed to approve request' });
    }
  }
);

router.post(
  '/:id/reject',
  authenticateToken,
  requireAdmin,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { remark } = req.body;
      const result = await rejectRequest(req.params.id, remark || '', req.user!.username!);

      if (result.status === 'not_found') {
        res.status(404).json({ message: 'Request not found' });
        return;
      }
      if (result.status === 'already_processed') {
        res.status(400).json({ message: 'Request has already been processed' });
        return;
      }

      if (result.borrower?.email && result.request) {
        const subject = 'Borrowing Request REJECTED - College Library';
        const body = `Hello ${result.borrower.name},\n\nWe regret to inform you that your borrowing request for the book "${result.bookTitle}" has been rejected.\n\nReason/Remark: ${result.request.admin_remark}\n\nYou may request other available books, or contact the library front desk for assistance.\n\nRegards,\nCollege Library Administration`;
        await sendNotificationEmail(result.borrower.email, subject, body, 'request_status');
      }

      res.json({ message: 'Request rejected successfully', request: result.request });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to reject request' });
    }
  }
);

export default router;
