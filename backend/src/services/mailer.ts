import { createHmac } from 'node:crypto';
import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
dotenv.config();

export const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.ethereal.email',
  port: Number(process.env.SMTP_PORT) || 587,
  secure: Number(process.env.SMTP_PORT) === 465,
  requireTLS: true,
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 30000,
  disableFileAccess: true,
  disableUrlAccess: true,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});

export const sendEmail = async (to: string, subject: string, html: string, id: string, sandboxOnly = false) => {
  if (sandboxOnly && process.env.ETHEREAL_DEMO !== 'true') throw new Error('Guest transport disabled');
  if (process.env.ETHEREAL_DEMO === 'true') {
    const secret = process.env.MAILFLOW_API_SECRET;
    const url = new URL('/api/ethereal', process.env.FRONTEND_URL);
    if (!secret || (url.protocol !== 'https:' && url.hostname !== '127.0.0.1')) {
      throw new Error('Invalid test transport configuration');
    }
    const time = String(Date.now());
    const body = JSON.stringify({ id, to, subject, html });
    const signature = createHmac('sha256', secret).update('ethereal/v1:' + time + ':' + body).digest('hex');
    const result = await fetch(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(55000), body,
      headers: { 'content-type': 'application/json', 'x-mailflow-time': time, 'x-mailflow-signature': signature },
    });
    const receipt = await result.json() as { captured?: boolean, preview?: string, smtpCode?: number };
    if (!result.ok || receipt.captured !== true) {
      throw Object.assign(new Error('Test transport failed'), { responseCode: receipt.smtpCode });
    }
    return receipt;
  }
  const info = await transporter.sendMail({
    from: process.env.SMTP_FROM || '"MailFlow Scheduler" <noreply@MailFlow.ai>',
    messageId: `<${id}@mailflow.ai>`,
    to,
    subject,
    html,
  });
  return info;
};
