import nodemailer from 'nodemailer';
import { Resend } from 'resend';
import { createEmailLog } from '../db/dbManager';
import { EmailLog } from '../types';

/**
 * Sends a notification email and records it in the PostgreSQL email_logs outbox.
 * Delivery priority:
 * 1. Resend API (RESEND_API_KEY)
 * 2. Gmail SMTP via Nodemailer (SMTP_USER / SMTP_PASS or EMAIL_USER / EMAIL_PASSWORD)
 * 3. Database outbox + console log only
 */
export async function sendNotificationEmail(
  toEmail: string,
  subject: string,
  body: string,
  type: EmailLog['type']
): Promise<boolean> {
  console.log(`[Email Alert] To: ${toEmail} | Subject: ${subject}`);

  try {
    await createEmailLog({ to_email: toEmail, subject, body, type });
  } catch (error) {
    console.error('[Email Outbox] Failed to log email to PostgreSQL:', error);
  }

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    try {
      const resend = new Resend(resendKey);
      const from = process.env.RESEND_FROM?.trim() || 'College Library <onboarding@resend.dev>';
      const { error } = await resend.emails.send({
        from,
        to: [toEmail],
        subject,
        text: body,
      });

      if (error) {
        console.error('[Resend] API returned error:', error.message);
        return false;
      }
      console.log(`[Resend] Sent email to ${toEmail}`);
      return true;
    } catch (error) {
      console.error('[Resend] Failed to dispatch email:', error);
      return false;
    }
  }

  const smtpUser = process.env.SMTP_USER || process.env.EMAIL_USER;
  const smtpPass = process.env.SMTP_PASS || process.env.EMAIL_PASSWORD;

  if (smtpUser && smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });

      await transporter.sendMail({
        from: `"College Library" <${smtpUser}>`,
        to: toEmail,
        subject,
        text: body,
      });
      console.log(`[SMTP] Successfully sent email to ${toEmail}`);
      return true;
    } catch (error) {
      console.error('[SMTP] Failed to send email:', error);
      return false;
    }
  }

  console.log('[Mailer] No RESEND_API_KEY or SMTP credentials configured; logged to DB outbox only.');
  return true;
}
