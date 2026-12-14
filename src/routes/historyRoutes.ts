import { Router, Response } from 'express';
import {
  listHistory,
  processBookReturn,
  reportLostOrDamaged,
  resolveLostOrDamaged,
  submitPaymentReceipt,
} from '../db/dbManager';
import { PaymentMethod } from '../types';
import {
  AuthenticatedRequest,
  authenticateToken,
  requireAdmin,
  requireRole,
} from '../middleware/auth';
import { sendNotificationEmail } from '../utils/mailer';
import { getStorageProvider, StoredMedia } from '../utils/storage';

const router = Router();

router.get('/', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user!;
    const scope =
      user.role === 'student' || user.role === 'staff'
        ? { role: user.role, userId: user.userId }
        : undefined;
    const history = await listHistory(scope);
    res.json(history);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to retrieve borrow history' });
  }
});

router.post(
  '/:id/report-lost-damaged',
  authenticateToken,
  requireRole('student', 'staff'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { reason, damage_description, report_type } = req.body as {
        reason: string;
        damage_description?: string;
        report_type: 'lost' | 'damaged';
      };

      if (!reason || (report_type !== 'lost' && report_type !== 'damaged')) {
        res.status(400).json({ message: 'Reason and report_type (lost/damaged) are required' });
        return;
      }

      const result = await reportLostOrDamaged({
        borrowId: req.params.id,
        requesterId: req.user!.userId,
        reportType: report_type,
        reason,
        damageDescription: damage_description,
      });

      if (result.status === 'not_found') {
        res.status(404).json({ message: 'Borrow record not found' });
        return;
      }
      if (result.status === 'forbidden') {
        res.status(403).json({ message: 'Unauthorized report action' });
        return;
      }
      if (result.status === 'already_settled') {
        res.status(400).json({ message: 'This item is already settled/closed' });
        return;
      }
      if (result.status === 'not_active') {
        res.status(400).json({ message: 'Lost/Damaged report can be submitted only for active loans' });
        return;
      }

      if (result.borrower?.email) {
        const subject =
          report_type === 'lost'
            ? 'Lost Book Report - College Library'
            : 'Damaged Book Report - College Library';
        const apology =
          'We are sorry for the trouble. Our library administration has received your report.';
        const body = `Hello ${result.borrower.name},\n\n${apology}\n\nWe have received your LOST/DAMAGED report for the book "${result.bookTitle}".\n\nReason: ${reason}\n${damage_description ? `Damage Description: ${damage_description}\n` : ''}\n\nNext Step: The Admin will review your request and update the fine amount. You will receive an email once the settlement amount is confirmed.\n\nPlease wait for the admin update.\n\nRegards,\nCollege Library Administration`;
        await sendNotificationEmail(result.borrower.email, subject, body, 'request_status');
      }

      res.json({ message: 'Lost/Damaged report submitted successfully', record: result.record });
    } catch (error: any) {
      res.status(500).json({ message: error.message || 'Failed to submit lost/damaged report' });
    }
  }
);

router.post(
  '/:id/resolve-lost-damaged',
  authenticateToken,
  requireAdmin,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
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

      const result = await resolveLostOrDamaged({
        borrowId: req.params.id,
        settlementAmount: Number(settlement_amount),
        apologyMessage: settlement_apology_message.trim(),
        adminUsername: req.user!.username!,
      });

      if (result.status === 'not_found') {
        res.status(404).json({ message: 'Borrow record not found' });
        return;
      }
      if (result.status === 'not_pending') {
        res.status(400).json({ message: 'This lost/damaged request is not pending admin resolution' });
        return;
      }

      if (result.borrower?.email && result.record) {
        const subject = result.isLost
          ? 'Lost Book Settlement Confirmed - College Library'
          : 'Damaged Book Settlement Confirmed - College Library';
        const body = `Hello ${result.borrower.name},\n\n${settlement_apology_message}\n\nYour fine amount for the book "${result.bookTitle}" is ₹${result.record.settlement_amount}.\n\nPlease pay the amount at the College Fees Department and submit the payment receipt to the library.\n\nThank you.\n\nRegards,\nCollege Library Administration`;
        await sendNotificationEmail(result.borrower.email, subject, body, 'request_status');
      }

      res.json({ message: 'Settlement resolved successfully', record: result.record });
    } catch (error: any) {
      res.status(500).json({ message: error.message || 'Failed to resolve lost/damaged report' });
    }
  }
);

router.post(
  '/:id/submit-payment-receipt',
  authenticateToken,
  requireRole('student', 'staff'),
  async (req: AuthenticatedRequest, res: Response) => {
    let uploadedMedia: StoredMedia | null = null;
    try {
      const borrowId = req.params.id;
      const { receipt_photo, payment_method } = req.body as {
        receipt_photo?: string;
        payment_method?: string;
      };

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

      let receiptReference = payment_method;
      if (payment_method === 'paid') {
        uploadedMedia = await getStorageProvider().uploadImage(receipt_photo!, {
          folder: 'receipts',
          publicIdPrefix: borrowId,
        });
        receiptReference = uploadedMedia.url;
      }

      const result = await submitPaymentReceipt({
        borrowId,
        requesterId: req.user!.userId,
        paymentMethod: payment_method as PaymentMethod,
        receiptReference,
        receiptPublicId: uploadedMedia?.key,
      });

      if (result.status !== 'ok') {
        // Clean up uploaded media if DB update did not succeed
        if (uploadedMedia) {
          await getStorageProvider().deleteImage(uploadedMedia.key).catch(() => undefined);
        }
        if (result.status === 'not_found') {
          res.status(404).json({ message: 'Borrow record not found' });
          return;
        }
        if (result.status === 'forbidden') {
          res.status(403).json({ message: 'Unauthorized action' });
          return;
        }
        res.status(400).json({
          message:
            'A payment receipt can only be submitted after the library has confirmed your settlement amount',
        });
        return;
      }

      res.json({
        message: 'Payment receipt submitted. The library will verify and finalize your return shortly.',
        record: result.record,
      });
    } catch (error: any) {
      if (uploadedMedia) {
        await getStorageProvider().deleteImage(uploadedMedia.key).catch(() => undefined);
      }
      res.status(500).json({ message: error.message || 'Failed to submit payment receipt' });
    }
  }
);

router.post('/:id/return', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = await processBookReturn({
      borrowId: req.params.id,
      actorRole: req.user!.role,
      actorId: req.user!.userId,
      actorUsername: req.user!.username,
    });

    if (result.status === 'not_found') {
      res.status(404).json({ message: 'Borrow record not found' });
      return;
    }
    if (result.status === 'already_returned') {
      res.status(400).json({ message: 'This book has already been returned' });
      return;
    }
    if (result.status === 'blocked_lost_damaged') {
      res.status(400).json({
        message:
          'This item has an active lost/damaged report. Please submit your payment receipt before it can be marked returned.',
      });
      return;
    }
    if (result.status === 'admin_only_receipt') {
      res.status(403).json({
        message:
          'Only library administration can finalize this return after verifying your payment receipt.',
      });
      return;
    }
    if (result.status === 'forbidden') {
      res.status(403).json({ message: 'Unauthorized return action' });
      return;
    }

    if (result.borrower?.email) {
      const subject = result.wasLost
        ? 'Lost Book Settlement Finalized - College Library'
        : 'Book Returned Receipt - College Library';
      const body = `Hello ${result.borrower.name},\n\nWe have successfully ${result.wasLost ? 'closed out the lost book settlement for' : 'received the returned copy of'} "${result.bookTitle}".\n\n${result.wasLost ? 'Settled' : 'Returned'} Date: ${result.todayStr}\nAmount Charged: ₹${result.fine}\n\nThank you.\n\nRegards,\nCollege Library Administration`;
      await sendNotificationEmail(result.borrower.email, subject, body, 'request_status');
    }

    res.json({ message: 'Book returned successfully', record: result.record, fine: result.fine });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Failed to process return' });
  }
});

export default router;
