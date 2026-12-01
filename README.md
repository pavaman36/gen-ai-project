# Dayline — private notes and reminders

Dayline is a small personal dashboard for notes, reminders, and upcoming Google Calendar events. Notes and reminders are stored in Upstash Redis. A reminder can also create a Google Calendar event, and due reminders are sent only to the Telegram chat linked by the workspace owner. Nothing is automatically broadcast to bot subscribers.

The optional AI summary uses Gemini to summarize your notes, open reminders, and upcoming Calendar events. It displays the result on the dashboard only. It is never sent to subscribers; only due reminders are sent to your linked Telegram chat.

## Deploy and configure

1. Deploy this repository to Vercel. Add the environment variables below under **Project → Settings → Environment Variables**.
2. Create an Upstash Redis database and add its REST URL and token. Redis stores notes, reminders, subscriber IDs, Google tokens, and imported events.
3. In Google Cloud, enable **Google Calendar API**, configure the OAuth consent screen, and create a **Web application** OAuth client. Add `https://YOUR_DOMAIN/api/google/callback` to authorized redirect URIs. Set `GOOGLE_REDIRECT_URI` to that same exact URL. For local development, use `http://localhost:3000/api/google/callback` instead.
4. Create a Telegram bot with `@BotFather`, then set its token and a random webhook secret. After deployment, configure its webhook at `https://YOUR_DOMAIN/api/telegram/webhook` with that secret as Telegram's `secret_token`.
5. Open the deployed dashboard and enter `API_KEY` when prompted. Choose **Connect Google** and grant Calendar access. Then choose **Link my Telegram** and open the generated one-time link in your own Telegram account. The link expires after 10 minutes. Reminders require this link.
6. In GitHub, open **Settings → Secrets and variables → Actions** and add repository secrets `DAYLINE_URL` (for example, `https://gen-ai-project-snowy.vercel.app`) and `CRON_SECRET` (the same value set in Vercel). The workflow in `.github/workflows/reminder-dispatch.yml` checks for due reminders every five minutes. GitHub scheduled jobs can be delayed; use **Actions → Send Dayline reminders → Run workflow** to trigger a run manually.

Google authorization grants Calendar event read/write access so the app can display upcoming events and create/delete Calendar entries for reminders. If the Google OAuth consent screen is in testing mode, add your Google account as a test user. If you previously authorized the old read-only scope, reconnect Google after deployment and approve the updated access.

## Environment variables

| Variable | Purpose |
|---|---|
| `API_KEY` | Long random key protecting dashboard data APIs |
| `CRON_SECRET` | Different long random key authorizing the reminder dispatcher |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Redis persistence |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Google OAuth web client |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | Bot messaging and webhook validation |
| `GEMINI_API_KEY` | Optional AI summaries |
| `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` | Optional legacy WhatsApp webhook verification |

All values in `.env.example` are placeholders. Never commit `.env` or share credentials in screenshots. Rotate credentials that have been exposed.

## Use the dashboard

- Add, edit, and delete private workspace notes.
- Create reminders after linking your Telegram chat. Reminders go only to that chat; they are not sent to all subscribers. If Google is connected, each reminder is also added to your primary Calendar.
- Mark reminders complete or delete them. Deleting a reminder also removes its linked Calendar event when possible.
- View events from the next seven days in the primary Calendar.
- Create a Gemini summary. It is shown in the dashboard only and is not sent to Telegram.
- WhatsApp integration is optional and not required for notes, reminders, Google Calendar, or Telegram delivery.

## Local development

Copy `.env.example` to `.env`, fill in credentials, run `npm install`, and start with `npx vercel dev`. Leave Vercel's Development Command blank; setting it to `vercel dev` causes recursive invocation.

## API overview

Protected endpoints use `Authorization: Bearer <API_KEY>`.

- `GET /api/health`, `GET /api/stats`: public health and aggregate dashboard status.
- `GET|POST|PATCH|DELETE /api/notes`: private notes CRUD. PATCH/DELETE take `?id=...`.
- `GET|POST|PATCH|DELETE /api/reminders`: private reminder CRUD. PATCH/DELETE take `?id=...`.
- `GET /api/google/login`, `GET /api/google/callback`, `GET /api/google/events`: Google connection and upcoming events.
- `POST /api/telegram/link`, `GET /api/telegram/subscribers`: create a one-time owner-link URL and view aggregate subscription status.
- `POST /api/digest`: generate and return a summary without sending it.
- `POST /api/reminders-run`: GitHub Actions only; requires `Authorization: Bearer <CRON_SECRET>`.
- `POST /api/telegram/webhook`: Telegram updates. `/start` subscribes; opening the one-time link binds that chat as the private reminder destination. `/unsubscribe` removes the subscription and owner link.
- `GET|POST /api/whatsapp/webhook`: optional legacy WhatsApp webhook.
