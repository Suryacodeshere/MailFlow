# MailFlow - Full Stack Email Job Scheduler

MailFlow schedules email with BullMQ and stores delivery records in PostgreSQL.

## 🌐 Live Demo

> **⚠️ Free Tier Notice:** The backend is hosted on Render's free tier and will **spin down after 15 minutes of inactivity**. If the app seems unresponsive, please wait **30–60 seconds** for the backend to wake up, then refresh the page.

| Service | URL |
|---------|-----|
| **Frontend** | https://MailFlow-surya.vercel.app |
| **Backend API** | https://outbox-backend-6uoc.onrender.com |

---

## Features Implemented

### Backend
- **Scheduler**: Powered entirely by BullMQ delayed jobs (no OS cron or node-cron).
- **Persistence**: Relational DB (PostgreSQL via Prisma), Redis for queues, and Elasticsearch for sent-mail indexing. The worker requeues overdue scheduled records after Redis interruptions.
- **Rate Limiting**: Custom implementation using a Redis counter key (`rate_limit:user:hour`). If limit exceeded, it safely pushes jobs to the next hour without dropping.
- **Concurrency**: Configured via `WORKER_CONCURRENCY` in `.env`, safely processing multiple jobs in parallel.
- **Throttling** spaces planned deliveries by delayBetween seconds.
- **Slack Alert**: Worker fires an HTTP request to the user's saved Slack webhook when the hourly limit is hit.
- **Search** uses PostgreSQL for all folders. Elasticsearch receives a separate sent-message index.

### Frontend
- **Campaigns** groups each submission under its optional name or subject. Expand a campaign for recipient status filters, attempt counts, pause, resume and cancellation. Controls affect all pending recipients across every page, even with a filter active.
- **Analytics** refresh every 30 seconds while visible. Send success divides SMTP acceptances by acceptances plus confirmed failures. Uncertain results, cancellations and pending messages are excluded. Deleting mailbox records removes them from totals.
- **Login**: Real Google OAuth via NextAuth.
- **Overview** shows scheduled-date activity over 7, 14 or 30 days in UTC and the next five deliveries. Use Ctrl K or Cmd K for quick navigation, and choose a light, dark or system theme.
- **Mailbox** supports page selection, starring, archiving, restoring and deletion. Archived messages still send. Drafts and templates are stored in the current browser.
- **Compose** supports rich text, inline images, CSV lists and local delivery times.
- **CSV Upload**: Papaparse handles batch adding recipients and explicitly shows the number of addresses detected.
- **UX States**: Comprehensive loading states, empty states, and dismissible inline error toasts instead of alerts.
- **TypeScript**: Strict interfaces (`EmailJob`) used for all API responses and props.

---

## 🔑 Environment Variables

To run this project locally, you will need to set up your own environment variables. Create `.env` files in both the `backend` and `frontend` directories using the provided examples.

### Backend (`backend/.env`)

```env
MAILFLOW_API_SECRET="<same_random_secret_on_both_servers>"
BACKEND_URL="http://localhost:4000"
FRONTEND_URL="http://localhost:3000"
# Optional QUEUE_ADMIN_PASSWORD enables /admin/queues with username admin.

# Database & Queue
DATABASE_URL="postgresql://root:password@localhost:5432/scheduler_db"
REDIS_URL="redis://localhost:6379"
ELASTICSEARCH_NODE="http://localhost:9200"

# Mailer (e.g., Ethereal for testing)
SMTP_HOST="smtp.ethereal.email"
SMTP_PORT=587
SMTP_USER="<your_ethereal_username>"
SMTP_PASS="<your_ethereal_password>"

# Worker Configuration
WORKER_CONCURRENCY=5
MAX_EMAILS_PER_HOUR_PER_SENDER=200

# Slack OAuth (Optional for alerts)
SLACK_CLIENT_ID="<your_slack_client_id>"
SLACK_CLIENT_SECRET="<your_slack_client_secret>"
# Register BACKEND_URL/api/slack/callback with Slack.
```

### Frontend (`frontend/.env.local`)

```env
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="<generate_a_random_secret>"
BACKEND_URL="http://localhost:4000"
MAILFLOW_API_SECRET="<same_random_secret_on_both_servers>"

# Google OAuth
GOOGLE_CLIENT_ID="<your_google_client_id>"
GOOGLE_CLIENT_SECRET="<your_google_client_secret>"
```

---

## Compose and personalize

- **Drafts** save automatically after 450 ms of inactivity and when closing the composer. Reopen Compose to restore your latest draft, including recipients, imported CSV data, scheduling settings and inline image. Successful scheduling or Discard draft clears it.
- **Templates** store a named subject and rich-text message. Save again under the same name to update it. Using one replaces the subject and message while keeping the current recipients, campaign name, inline image and timing.
- **Storage** uses IndexedDB in your current browser profile, keyed by account email. Each account has one draft. Templates and drafts remain on that device after sign-out. Clearing site data removes them. Use a private browser profile on shared devices.
- **CSV** accepts up to 1,000 data rows, 64 columns and 1 MB. Use [the example CSV](frontend/public/mailflow-contacts.csv) or a list with one email per line. For personalized mail include an email header. Spaces in headings become underscores and names are lowercased. The first row wins for repeated addresses within one import.
- **Merge fields** work in subjects and message text. For example, enter `Hello {{first_name}}` in the subject and `Thanks for joining us from {{company}}.` in the message. Click a field to insert it where you are editing. Preview lets you switch recipients. Missing values block the entire batch before it is queued. Unused CSV columns stay local.
- **Rescheduling** is available in a scheduled message or an expanded campaign. Set a future time in your local time zone. Moving a campaign shifts the first pending delivery to that time and keeps the remaining offsets. Paused messages stay paused. In-flight and completed messages are unaffected.

## Operations and releases

The backend exposes /health for process liveness and /ready for PostgreSQL and Redis connectivity. Readiness checks are cached for five seconds. Structured logs include request IDs and dependency changes. Monitor SMTP separately. The default Ethereal configuration captures tests only. Set SMTP_FROM for a verified sender when using another provider.

For a sandbox on hosts that block outbound SMTP, set `ETHEREAL_DEMO=true` and the HTTPS `FRONTEND_URL` on the worker. Set `NEXT_PUBLIC_ETHEREAL_DEMO=true`, `ETHEREAL_USER` and `ETHEREAL_PASS` on the frontend before building. Both servers need the same random `MAILFLOW_API_SECRET`. The worker signs a short-lived request to the frontend, which submits the message only to Ethereal. Use synthetic data. Sent means the sandbox accepted the message. Leave both demo flags unset for direct SMTP. Free Render web services sleep after 15 idle minutes, so scheduled work can run late until the next wake-up.

The API enforces per-account limits each UTC minute of 120 reads, 40 normal writes, 10 schedule submissions and 1,000 submitted addresses. It returns 429 with Retry-After on exhaustion. Counters use Redis, with a process-local fallback if disconnected.

GitHub Actions tests pushes and pull requests against isolated PostgreSQL and Redis services. Manual releases on master require production secrets MAILFLOW_RENDER_HOOK and MAILFLOW_VERCEL_HOOK and variables MAILFLOW_BACKEND_URL and MAILFLOW_FRONTEND_URL. Each deployment must report the tested commit before proceeding. If using these hooks as the release gate, turn off independent host auto-deploys to avoid duplicate releases.

For a fresh database, set DATABASE_URL for the new instance and run npm run db:push in backend. Do not run the legacy upgrade SQL against a newly initialized database.

## Deployment changes

Deploy both services together. Generate one server-only key with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and set MAILFLOW_API_SECRET on both services. Keep NEXTAUTH_SECRET separate. Set NEXTAUTH_URL and FRONTEND_URL to the exact frontend origin, and BACKEND_URL to the backend origin. The API rejects requests without the shared key. Existing users must have a matching Google ID. Review legacy records before rollout.

### Upgrade existing PostgreSQL installations

1. Back up the database and stop old workers before switching versions. Do not mix old workers with campaign controls.
2. For the original MailFlow schema on PostgreSQL 12+, run `npx prisma db execute --file prisma/upgrade-campaigns.sql --schema prisma/schema.prisma` once from backend. This adds campaign and delivery fields, indexes and statuses. Each legacy message becomes a separate campaign because previous batch boundaries are unknown. For an empty database, use the local setup instructions instead.
3. Run `npm run db:generate` and `npm run build` in backend before starting the new service. The application does not migrate production data automatically. Slack state requires Redis 6.2 or later.
4. Keep the backend running continuously. Timers and queue workers cannot deliver while the host sleeps.

### Delivery and recovery

- The composer reuses the request ID on an unchanged retry, including a restored draft when storage is available. The server rejects a different payload using the same ID. A new submission with a new ID is a separate campaign.
- PostgreSQL commits the campaign and recipients together before queue publication. A recovery loop scans up to 500 overdue records every 15 seconds. A conditional database update prevents two workers from sending the same scheduled record.
- Explicit SMTP 4xx refusals retry after 30 and 60 seconds plus recovery latency. Permanent refusals become failed. Ambiguous SMTP failures and claims stuck for 15 minutes appear as **Needs review**. Check provider logs before sending again. SMTP cannot guarantee exactly-once delivery.
- Pausing or cancelling leaves in-flight sends alone. Resuming shifts overdue times together, preserving relative spacing.
- Run `npm test` in backend for offline tests. After building, set TEST_DATABASE_URL to an isolated 127.0.0.1 PostgreSQL database with the upgraded schema and run `node --test test/campaigns.integration.cjs`. Queue, SMTP and search adapters are simulated.

## Prerequisites
- Node.js 22
- Docker and Docker Compose (for local development only)
- Yarn or NPM

## How to Run Locally

### 1. Start Infrastructure Services
```bash
docker compose up -d
```
This spins up PostgreSQL on port 5432, Redis on 6379, and Elasticsearch on 9200.

### 2. Backend Setup
```bash
cd backend
yarn install
yarn db:push
yarn dev
```
*The BullMQ worker is embedded within the Express server and starts automatically when the backend boots.*
The queue console is disabled by default. Use HTTPS when enabling it outside localhost.

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Access the dashboard at `http://localhost:3000`.

---

## Architecture Overview
- **Scheduling** stores up to 1,000 unique recipients with createMany and enqueues their IDs with addBulk. A request is limited to 4 MB and the combined HTML across recipients to 32 MB.
- **Recovery** resumes automatically on startup and continues during normal operation.
- **Rate Limiting**: Enforced entirely via distributed locks/counters in Redis to remain safe across multi-instance deployments.
- **Hosting** uses Vercel for Next.js and Render for the API and worker. Configure PostgreSQL and a dedicated Redis-compatible instance with a no-eviction policy.

## Assumptions & Trade-offs
- **Authentication**: Email is used as the primary identifier connecting the Frontend session and Backend jobs.
- **Mailbox API** uses a signed-in NextAuth session through /api/mail. List requests require status=SCHEDULED or status=SENT and return items, total and pageSize. SENT includes failures.
- **Rate limiting** atomically reserves capacity in Redis. Excess jobs move to the next hourly window in PostgreSQL for recovery.
- **Spacing** offsets each planned delivery by its position in the batch times delayBetween seconds. Backlogs, retries and hourly limits can change actual delivery times.
