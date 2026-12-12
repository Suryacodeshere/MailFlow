import type { RequestHandler } from 'express';

export const requireServer: RequestHandler = (req, res, next) => {
  const secret = process.env.MAILFLOW_API_SECRET;
  if (!secret || req.get('Authorization') !== 'Bearer ' + secret) {
    res.sendStatus(401);
    return;
  }
  try {
    const account = JSON.parse(Buffer.from(req.get('X-Mailflow-Account') || '', 'base64').toString());
    if (!account.email || !account.googleId) throw new Error();
    res.locals.account = account;
  } catch {
    res.sendStatus(400);
    return;
  }
  next();
};
