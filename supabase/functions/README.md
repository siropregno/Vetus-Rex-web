# Supabase Edge Functions

Every email looks like the game, same as the website: `_shared/email.ts` builds the pieces (`gameWindow`,
`card`, `button`, `tag`) with tables, and each function has its own content in `email.ts`. The colors and
sizes are in `_shared/game_ui.ts` and the images in `public/game-ui/email-*`: `npm run game-ui` writes both
from the game, so don't edit them by hand.

- Tests: `npx vitest run supabase`. `npm run eval:emails` draws every email as Apple Mail, Gmail and Outlook
  show it, and with images blocked (`-- --shots folder` saves the pictures).
- After changing the look: publish the website first (the emails load their images from it), check them with
  `npm run eval:emails -- --live`, then deploy both functions and paste the reset password email again
  (`supabase/templates/README.md`).

Only the database webhooks can call the functions. `supabase/config.toml` turns on `verify_jwt` (Supabase checks
the signature of the key) and `_shared/webhook.ts` takes service keys only. Never deploy with `--no-verify-jwt`:
anyone could email every subscriber. `npm run eval:emails -- --live` checks it without sending anything. To see
what the last webhooks got back: `select status_code, content, created from net._http_response order by id desc`.

## send-news-notification

Triggered by a Database Webhook on `INSERT` into the `news` table.

Sends a styled email notification to all users who have `email_notifications = true` in their profile, in their
language. Resend rejects a whole batch over one bad address, so `send.ts` leaves out test domains (`example.com`)
and splits a rejected batch until the bad address is alone. The answer counts them: `{ sent, skipped, failed }`.

### Setup

1. **Run the migration** in Supabase SQL Editor:
   ```sql
   ALTER TABLE profiles ADD COLUMN IF NOT EXISTS email_notifications BOOLEAN DEFAULT true;
   ```

2. **Set the Resend API key** as a secret:
   ```bash
   npx supabase secrets set RESEND_API_KEY=re_xxxxx
   ```

3. **Deploy the function**:
   ```bash
   npx supabase functions deploy send-news-notification
   ```

4. **Create a Database Webhook** in Supabase Dashboard:
   - Go to **Database → Webhooks**
   - Create new webhook
   - Table: `news`, Event: `INSERT`
   - Type: **Supabase Edge Function**
   - Function: `send-news-notification`

### Environment

- `RESEND_API_KEY` — Resend API key (set via `supabase secrets set`)
- `SUPABASE_URL` — Auto-injected by Supabase
- `SUPABASE_SERVICE_ROLE_KEY` — Auto-injected by Supabase

---

## send-ticket-notification

Sends an email to `support@vetusrex.online` when a new support ticket is created.

Triggered in two ways:
- **Direct invocation** from the frontend via `supabase.functions.invoke()` (already wired in `createTicket()`)
- **Optional Database Webhook** on `INSERT` into `support_tickets` (backup)

### Setup

1. **Deploy the function**:
   ```bash
   npx supabase functions deploy send-ticket-notification
   ```

2. **(Optional) Create a Database Webhook** in Supabase Dashboard:
   - Go to **Database → Webhooks**
   - Create new webhook
   - Table: `support_tickets`, Event: `INSERT`
   - Type: **Supabase Edge Function**
   - Function: `send-ticket-notification`

### Environment

- `RESEND_API_KEY` — Same key as news notifications (already set)
- `SUPABASE_URL` — Auto-injected by Supabase
- `SUPABASE_SERVICE_ROLE_KEY` — Auto-injected by Supabase
