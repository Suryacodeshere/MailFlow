import { createHmac, timingSafeEqual } from 'node:crypto';
import smtp from 'mailflow-smtp';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Only the worker can submit test messages. The SMTP destination is fixed.
export async function POST(request: Request) {
  const secret = process.env.MAILFLOW_API_SECRET;
  const user = process.env.ETHEREAL_USER;
  const pass = process.env.ETHEREAL_PASS;
  if (process.env.NEXT_PUBLIC_ETHEREAL_DEMO !== 'true' || !secret || !user || !pass) {
    return new Response(null, { status: 404 });
  }
  const time = request.headers.get('x-mailflow-time') ?? '';
  const signature = request.headers.get('x-mailflow-signature') ?? '';
  if (!/^\d{13}$/.test(time) || Math.abs(Date.now() - Number(time)) > 60000 ||
      !/^[a-f0-9]{64}$/.test(signature)) return new Response(null, { status: 401 });

  const raw = await request.text();
  if (Buffer.byteLength(raw) > 4194304) return new Response(null, { status: 413 });
  const expected = createHmac('sha256', secret).update('ethereal/v1:' + time + ':' + raw).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature, 'hex'))) {
    return new Response(null, { status: 401 });
  }

  const data = JSON.parse(raw);
  const { id, to, subject, html } = data ?? {};
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id) ||
      typeof to !== 'string' || !/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(to) ||
      typeof subject !== 'string' || /[\r\n]/.test(subject) || typeof html !== 'string') {
    return new Response(null, { status: 400 });
  }
  const transport = smtp.createTransport({
    host: 'smtp.ethereal.email', port: 587, secure: false, requireTLS: true,
    auth: { user, pass }, disableFileAccess: true, disableUrlAccess: true,
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 25000,
  });
  try {
    const info = await transport.sendMail({ from: user, to, subject, html, messageId: '<' + id + '@mailflow.ai>' });
    return Response.json({ captured: true, preview: smtp.getTestMessageUrl(info) || null });
  } catch (error) {
    const code = Number((error as { responseCode?: number })?.responseCode);
    return Response.json({ smtpCode: code >= 400 && code < 600 ? code : null }, { status: 502 });
  }
}
