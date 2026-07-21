import nodemailer from 'nodemailer';
import { readDb, writeDb, generateId } from '../db/dbManager';
import { EmailLog } from '../types';

/**
 * Sends a notification email.
 * Falls back to logging to database if SMTP environment variables are missing.
 */
export async function sendNotificationEmail(
  toEmail: string,
  subject: string,
  body: string,
  type: EmailLog['type']
): Promise<boolean> {
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;

  console.log(`[Email Alert] To: ${toEmail} | Subject: ${subject}`);
  console.log(`[Email Content] ${body}`);

  // Save the mail to local database outbox
  try {
    const db = await readDb();
    const newLog: EmailLog = {
      log_id: generateId('eml'),
      to_email: toEmail,
      subject,
      body,
      sent_date: new Date().toISOString(),
      type
    };
    db.emailLogs.unshift(newLog); // Put recent emails first
    await writeDb(db);
  } catch (error) {
    console.error('Failed to log email to database:', error);
  }

  // If credentials are configured, send the actual email
  if (smtpUser && smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        service: 'gmail',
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
      console.error('[SMTP ERROR] Failed to send actual email:', error);
      return false;
    }
  } else {
    console.log('[SMTP] Skipping actual SMTP send: SMTP_USER or SMTP_PASS not set in environment.');
    return true;
  }
}
