import { trace, errors, monitor, readiness, log } from './operations';
import express, { Request, Response } from 'express';
import { timingSafeEqual } from 'node:crypto';
import dotenv from 'dotenv';
import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';
import apiRoutes from './routes/api';
import { startRecovery } from './workers/recovery';
import { emailQueue } from './workers/emailQueue';
import { startWorker } from './workers/emailWorker';

dotenv.config();

const app = express();

app.disable('x-powered-by');
app.use(trace);
app.get('/ready', async (_req,res)=>{
  const checks = await readiness();
  const ready = checks.database && checks.redis;
  res.status(ready ? 200 : 503).json({ready,checks,revision:process.env.RENDER_GIT_COMMIT || 'local'});
});

// Bull Board setup
const serverAdapter = new ExpressAdapter();
serverAdapter.setBasePath('/admin/queues');
createBullBoard({
  queues: [new BullMQAdapter(emailQueue)],
  serverAdapter,
});
app.use('/admin/queues', (req, res, next) => {
  const password = process.env.QUEUE_ADMIN_PASSWORD;
  if (!password) return void res.sendStatus(404);
  const expected = Buffer.from('Basic ' + Buffer.from('admin:' + password).toString('base64'));
  const auth = Buffer.from(req.get('Authorization') || '');
  if (auth.length === expected.length && timingSafeEqual(auth, expected)) return next();
  res.set('WWW-Authenticate', 'Basic realm="MailFlow"').sendStatus(401);
}, serverAdapter.getRouter());

app.use('/api', apiRoutes);

app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', message: 'MailFlow Scheduler API is running' });
});

app.use(errors);

const PORT = process.env.PORT || 4000;

app.listen(PORT, () => {
  log('started',{port:PORT});
  monitor();
  startRecovery();
  startWorker();
});
