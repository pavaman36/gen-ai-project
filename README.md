# Dayline — AI Daily Briefing

Dayline collects incoming WhatsApp Cloud API messages and the next 24 hours of Google Calendar events plus events imported from an `.ics` file or added manually, asks Gemini to summarize them, and delivers the briefing to Telegram users who have opted in with `/start`.

## What it does

- Responsive dashboard with source and subscriber status.
- Google Calendar read-only OAuth integration, with `.ics` import and manual event entry as alternatives.
- WhatsApp Cloud API webhook intake for incoming text messages. Messages are retained for seven days.
- Telegram bot subscriptions with `/start`, `/unsubscribe` and `/help` commands.
- Gemini-generated digest delivered to all current bot subscribers.
- Daily Vercel Cron at 07:00 UTC, plus an authenticated manual digest endpoint.
- JSON APIs and health endpoint. Secrets are read from environment variables.

WhatsApp only sends messages delivered to the configured business number after the webhook is subscribed to `messages`; it cannot retrieve a person's existing WhatsApp history. Telegram bots cannot enumerate channel members or initiate a conversation with people who have not started the bot. This app uses explicit opt-in bot subscriptions.

## Deploy on Vercel

1. Create a free Upstash Redis database and copy its REST URL and token.
2. In Google Cloud, enable **Google Calendar API**, configure the OAuth consent screen, and create an OAuth client with application type **Web application**. Add `http://localhost:3000/api/google/callback` as an authorized redirect URI for local use. For deployment, also add `https://YOUR_DOMAIN/api/google/callback`. Copy the client ID and secret to the environment variables below.
3. Create a Telegram bot with `@BotFather`; keep the bot token private.
4. Create a Meta app with WhatsApp Cloud API and configure a webhook for `messages` at `https://YOUR_DOMAIN/api/whatsapp/webhook`.
5. Import this folder into Vercel. Add the variables listed below in Project Settings → Environment Variables. Use separate long random values for `API_KEY`, `CRON_SECRET`, and the webhook verify secrets.
6. Deploy. Configure the Telegram webhook using the Bot API `setWebhook`, with URL `https://YOUR_DOMAIN/api/telegram/webhook` and `secret_token` equal to `TELEGRAM_WEBHOOK_SECRET`.
7. Open the site, connect Google Calendar, import an `.ics` calendar file or add events manually, then share your Telegram bot and ask subscribers to send `/start`.

Vercel Cron calls the configured path at 07:00 UTC daily. Vercel supplies the `CRON_SECRET` bearer header when that environment variable is set. Confirm the cron is enabled in the Vercel project after deployment. On plans that do not include Cron, call `POST /api/digest` from an external scheduler with the API key.

For local work, copy `.env.example` to `.env`, fill in credentials, then run `npm install` followed by `npx vercel dev`. Leave the Vercel Development Command blank; it must not be set to `vercel dev`. Connect Google Calendar from the dashboard, or import an `.ics` calendar file/add events manually. Recurring events are expanded by Google Calendar; `.ics` recurrence rules are not expanded.

## Environment variables

| Variable | Purpose |
|---|---|
| `API_KEY` | Bearer key for protected API calls and manual digest runs |
| `CRON_SECRET` | Bearer secret for scheduled digest runs |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Durable storage for WhatsApp messages, subscribers, Calendar tokens and imported events |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Google Calendar OAuth web client |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | Telegram bot and webhook validation |
| `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` | WhatsApp webhook challenge and request signature validation |
| `GEMINI_API_KEY` | Gemini summarization API |

`WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` are reserved for a future outbound WhatsApp integration. This version only receives messages via webhook.

## API reference

Protected endpoints accept `Authorization: Bearer <API_KEY>` unless noted. Responses use JSON and standard HTTP status codes.

### `GET /api/health`

Public health check. Returns application status and integration names.

### `GET /api/stats`

Public, aggregate-only dashboard counters. Does not expose message text, chat IDs, or tokens.

### `GET /api/google/login`

Starts Google OAuth. Requires the Google client variables and a matching authorized redirect URI.

### `GET /api/google/events`

Protected. Returns the connected primary calendar events for the next 24 hours.

### `GET|POST /api/calendar/events`

Protected. Reads or replaces the imported/manual calendar event list. `POST` accepts `{"events":[{"title":"Study group","start":"2026-12-01T09:00:00.000Z","location":"Library"}]}`.

### `POST /api/digest`

Protected. Generates a Gemini summary from the recent WhatsApp webhook messages and next 24 hours of calendar events, then sends it to opted-in Telegram subscribers. Optional JSON body: `{"chat_ids":["123456"]}` to target specific chat IDs; leave out `chat_ids` to broadcast to current subscribers. Returns `{digest, recipients, sent, failed}`.

### `GET|POST /api/whatsapp/webhook`

Meta webhook challenge and incoming message receiver. The GET verification token must match `WHATSAPP_VERIFY_TOKEN`; POST signatures are checked against `WHATSAPP_APP_SECRET` when configured.

### `POST /api/telegram/webhook`

Telegram update receiver. Validate with the configured webhook secret header. `/start` or `/subscribe` opts a chat in; `/unsubscribe` or `/stop` opts it out; `/help` lists commands.

## Data and security notes

- Keep `.env` private. Never commit real credentials or OAuth tokens.
- The app stores incoming WhatsApp message text for up to seven days and calendar events until they are removed from Redis.
- Redis keys: `wa:*`, `wa:recent`, `telegram:subscribers`, `calendar:manual`, and `google:token`.
- Use HTTPS for deployed webhooks. Rotate any credential that is exposed.
- Set `WHATSAPP_APP_SECRET` so POST requests require Meta's signature. Keep the webhook verify token secret.
- Gemini receives message text and event details to create the summary. Obtain appropriate consent before processing or distributing personal information.

## Suggested project report summary

**Title:** Dayline — GenAI Daily Briefing from WhatsApp and calendar imports. **Objective:** Consolidate incoming WhatsApp updates and upcoming calendar events into a concise Gemini-generated briefing delivered to opted-in Telegram subscribers. **Technologies:** JavaScript, Vercel serverless functions, Google Calendar OAuth, calendar `.ics` imports, WhatsApp Cloud API webhooks, Telegram Bot API, Upstash Redis, Gemini API. **Security:** Environment-based secrets, API-key authentication, webhook validation, read-only Google Calendar scope, and Telegram opt-in subscriptions.
