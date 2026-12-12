import {guest} from '../controllers/guestController';
import {limit} from '../operations';
import { campaigns, recipients, changeCampaign } from '../controllers/campaignController';
import { json, Router, Request, Response } from 'express';
import { scheduleEmails, previewEmail } from '../controllers/scheduleController';
import { analytics, bulkEmails, getEmails, getEmailById, deleteEmail, deleteAllEmails, updateEmail } from '../controllers/emailController';
import prisma from '../config/prisma';

import axios from 'axios';
import { randomUUID } from 'node:crypto';
import connection from '../config/redis';
import { requireServer } from './requireServer';

const router = Router();

router.get('/slack/callback', async (req: Request, res: Response): Promise<void> => {
  const { code, state } = req.query;
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
  
  if (typeof state !== 'string' || typeof code !== 'string') {
    res.redirect(frontendUrl + '/dashboard?slack=error');
    return;
  }
  try {
    const email = await connection.getdel('slack:state:' + state);
    if (!email) {
      res.redirect(frontendUrl + '/dashboard?slack=error');
      return;
    }
    const response = await axios.post('https://slack.com/api/oauth.v2.access', null, {
      params: {
        client_id: process.env.SLACK_CLIENT_ID,
        client_secret: process.env.SLACK_CLIENT_SECRET,
        code,
        redirect_uri: `${process.env.BACKEND_URL || 'http://localhost:4000'}/api/slack/callback`
      }
    });

    if (response.data.ok && response.data.incoming_webhook) {
      const webhookUrl = response.data.incoming_webhook.url;
      await prisma.user.update({
        where: { email: email },
        data: { slackWebhook: webhookUrl }
      });
      res.redirect(`${frontendUrl}/dashboard?slack=success`);
    } else {
      console.error('Slack OAuth Error:', response.data.error);
      res.redirect(`${frontendUrl}/dashboard?slack=error`);
    }
  } catch (err) {
    console.error('Slack OAuth request failed');
    res.redirect(`${frontendUrl}/dashboard?slack=error`);
  }
});

router.use(requireServer);
router.use(json({limit:'4mb'}));
router.use(limit);
router.route('/guest').get(guest).post(guest);
router.use((_req,res,next)=>{
  if(res.locals.account.guestId || String(res.locals.account.googleId).startsWith('guest:'))return void res.sendStatus(403);
  next();
});
router.use((req,res,next)=>{
  if (['POST','PATCH'].includes(req.method) && (!req.body || Array.isArray(req.body))) {
    return void res.status(400).json({error:'Expected JSON object.'});
  }
  next();
});
router.use(async (req, res, next) => {
  const { email, googleId, name, avatar } = res.locals.account;
  const select = { id: true, googleId: true, slackWebhook: true };
  const user = await prisma.user.findUnique({where:{email},select}) ?? await prisma.user.upsert({
    where:{email}, create:{email,googleId,name,avatar}, update:{name}, select,
  });
  if (user.googleId !== googleId) {
    res.sendStatus(403);
    return;
  }
  res.locals.userId = user.id;
  res.locals.slackConnected = Boolean(user.slackWebhook);
  next();
});

router.get('/profile', (_req, res) => {
  res.json({ slackConnected: res.locals.slackConnected });
});

router.get('/campaigns', campaigns);
router.get('/campaigns/:id', recipients);
router.patch('/campaigns/:id', changeCampaign);
router.post('/preview', previewEmail);
router.post('/schedule', scheduleEmails);
router.get('/analytics', analytics);
router.post('/bulk', bulkEmails);
router.get('/emails', getEmails);
router.delete('/emails', deleteAllEmails);
router.get('/emails/:id', getEmailById);
router.delete('/emails/:id', deleteEmail);
router.patch('/emails/:id', updateEmail);

router.get('/slack/auth', async (_req, res) => {
  const state = randomUUID();
  await connection.set('slack:state:' + state, res.locals.account.email, 'EX', 600);
  const params = new URLSearchParams({
    client_id: process.env.SLACK_CLIENT_ID || '',
    redirect_uri: (process.env.BACKEND_URL || 'http://localhost:4000') + '/api/slack/callback',
    scope: 'incoming-webhook',
    state,
  });
  res.redirect('https://slack.com/oauth/v2/authorize?' + params);
});

router.post('/slack/disconnect', async (_req, res) => {
  await prisma.user.update({ where: { id: res.locals.userId }, data: { slackWebhook: null } });
  res.json({ success: true });
});

export default router;
