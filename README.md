# MailFlow

Schedule individual emails and personalized campaigns. MailFlow stores the schedule in PostgreSQL, queues delivery with BullMQ, and tracks each recipient through SMTP acceptance or failure.

**[Try the guest demo](https://mailflow-surya.vercel.app/demo)** · [Sign in with Google](https://mailflow-surya.vercel.app/) · [Service readiness](https://outbox-backend-6uoc.onrender.com/ready) · [CI checks](https://github.com/Suryacodeshere/MailFlow/actions/workflows/mailflow.yml)

## Try a real delivery

1. Open the guest demo. No account or personal address is required.
2. Choose a sample message, then select **Send in 30 sec** or **Send in 1 min**.
3. Watch the countdown in **My test emails**. Open a message to read it and follow its status. Once sent, the Ethereal link opens the captured original when available.

The hosted app uses **Ethereal** for both guest and signed-in tests. It captures messages without forwarding them to recipients. Use fictional data. Each guest message goes through the actual queue and worker.

The free backend can sleep between visits. A cold start can delay scheduling or delivery. The countdown shows when a job becomes eligible, and **Sent** means SMTP accepted it.

## Architecture

```mermaid
flowchart LR
    Browser["Browser"] --> Web["Next.js on Vercel"]
    Web -->|Google session or signed guest cookie| API["Express on Render"]
    API -->|Commit campaign and jobs| DB[("Neon PostgreSQL")]
    API -->|Enqueue job IDs| Queue[("Redis / BullMQ")]
    Queue --> Worker["Delivery worker"]
    Worker -->|Claim job and store result| DB
    DB -->|Overdue jobs| Recovery["Recovery task"]
    Recovery --> Queue
    Worker -->|Signed test request| Capture["Vercel sandbox route"]
    Capture -->|SMTP with TLS| Inbox["Ethereal"]
```

| Concern | Implementation |
| --- | --- |
| Duplicate submissions | A per-user request ID identifies each campaign. Reusing it with different content fails. |
| Worker races | A conditional update claims a pending job before SMTP. Ambiguous outcomes go to **Needs review**. |
| Queue interruptions | The recovery task requeues overdue PostgreSQL records every 15 seconds while the process runs. |
| Pacing | Per-recipient offsets, Redis hourly limits, and configurable worker concurrency control delivery. |
| Guest isolation | A signed HTTP-only cookie scopes each session. The server fixes the recipient and enforces five tests per session. Guest data bypasses search indexing. |
| Cleanup | Guest sessions expire after 30 minutes. The worker sweeps expired records at startup and every minute. Ethereal has its own retention policy. |

## Signed-in workspace

- Import a CSV with up to 1,000 unique recipients. Preview merge fields using the [sample contacts](frontend/public/mailflow-contacts.csv).
- Compose rich text, keep drafts and templates in the browser, and schedule in local time.
- Pause, resume, cancel, or reschedule pending deliveries. Search and archive mail in bulk.
- Inspect delivery counts and trends across 7, 14, or 30 days. Use Ctrl K or Cmd K for navigation.

## Run locally

Use Node.js 22, npm and Docker Compose. Follow [configuration and operations](docs/operations.md) to prepare `backend/.env` and `frontend/.env.local`. Use an isolated development database and the same random `MAILFLOW_API_SECRET` on both servers.

```sh
docker compose up -d postgres redis
cd backend
npm ci
npm run db:generate
npm run db:push
npm run dev
```

In a second terminal, start the frontend from the repository root.

```sh
cd frontend
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). To enable guest sends, set `ETHEREAL_DEMO=true` and `FRONTEND_URL=http://127.0.0.1:3000` on the backend. Use the same loopback origin for `NEXTAUTH_URL` and open [127.0.0.1:3000/demo](http://127.0.0.1:3000/demo). Set `NEXT_PUBLIC_ETHEREAL_DEMO=true`, `ETHEREAL_USER` and `ETHEREAL_PASS` on the frontend. Guests cannot use direct SMTP. Elasticsearch and Slack are optional integrations.

## Verification

| Working directory | Command | Scope |
| --- | --- | --- |
| `backend` | `npm test` | Compile and run offline checks |
| `backend` | `node --test test/campaigns.integration.cjs test/guest.integration.cjs` | Campaigns, guest isolation, concurrent quotas, recovery and cleanup with a separate local `TEST_DATABASE_URL` |
| `frontend` | `npm run lint && npm run build` | Lint, types and production build |
| `frontend` | `npm run test:ui` | Playwright checks for desktop, tablet and phone layouts after a production build |
| `frontend` | `node scripts/benchmark.mjs` | Local production server only, 60 requests per page with six concurrent clients |

The browser suite starts a local server on port 3521 with isolated test fixtures. It uses Edge on Windows and Chromium on other systems. Install the latter with `npx playwright install chromium` if needed. Set `UI_CAPTURES=1` to save screenshots in `frontend/.next/captures`.

Start the production frontend with `npm run start` before benchmarking. The benchmark targets `127.0.0.1` and uses `PORT` or 3000. It measures HTML responses, excludes browser rendering and never schedules mail.

See [deployment, migrations and recovery](docs/operations.md) for the environment variables, release checks, upgrade path and failure handling.
