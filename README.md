# Personal Todo App

React + TypeScript frontend and a Cloudflare Worker API with D1 storage. The
app has no sign-in screen: each browser profile gets a private task list using
a locally stored browser ID and a signed, HttpOnly session cookie. Tasks do not
sync between browsers or devices. The
Worker checks due reminder emails every minute and sends them to the
server-configured `REMINDER_RECIPIENT`.

## Run locally

Install Node.js, then install both sets of dependencies:

```text
npm --prefix services/web install
npm --prefix services/api install
```

Apply the local D1 migrations and create `services/api/.dev.vars`:

```text
npm --prefix services/api run db:apply:local
```

Example `.dev.vars` (replace every placeholder; never commit this file):

```text
SESSION_SECRET="use-a-random-secret-at-least-32-characters-long"
RESEND_API_KEY="re_..."
REMINDER_FROM="Todo reminders <reminders@example.com>"
REMINDER_RECIPIENT="you@example.com"
```

The sender address must be verified with Resend. Start the app:

```text
npm --prefix services/api run dev
```

Open the local URL printed by Wrangler. The browser session is initialized
automatically. Keep the browser's site data to retain access to its task list;
clearing it creates a new, empty list. The local scheduler is available for
testing with Wrangler's scheduled-event support.

## Deploy for a public URL with GitHub

The GitHub Actions workflow in `.github/workflows/deploy.yml` runs tests and
builds the app, applies D1 migrations, deploys to Cloudflare, and configures
Worker secrets whenever code is pushed to `main`. You can also start it
manually from the repository's **Actions** tab.

### One-time setup

1. Create a GitHub repository and push this project to its `main` branch.
   Do not commit `.env`, `.dev.vars`, API keys, or other credentials.
2. Create a Cloudflare API token limited to this account with **Workers Scripts:
   Edit**, **D1: Edit**, and **Account Settings: Read** permissions.
3. In the GitHub repository, open **Settings → Secrets and variables → Actions**:
   - Add the repository **secret** `CLOUDFLARE_API_TOKEN`.
   - Add these repository **secrets**: `SESSION_SECRET`, `RESEND_API_KEY`,
     `REMINDER_FROM`, and `REMINDER_RECIPIENT`.
   - Add the repository **variable** `CLOUDFLARE_ACCOUNT_ID`, using the account
     ID shown by `npx wrangler whoami`.
4. Generate a random `SESSION_SECRET` of at least 32 characters. Create a Resend
   account, verify a sender address/domain, and create its API key. Use these
   values for the matching GitHub secrets. The workflow sends them to Cloudflare
   as Worker secrets without printing them in logs.
5. Push to `main` or run **Actions → Test and deploy → Run workflow**. The first
   successful run publishes the public `workers.dev` URL in the workflow logs.
   Later pushes to `main` update that same URL.

The workflow uses the D1 database configured in `services/api/wrangler.jsonc`.

## Manual deployment

1. Create a Cloudflare account and authenticate Wrangler:

   ```text
   cd services/api
   npx wrangler login
   ```

2. Create the D1 database:

   ```text
   npm run db:create
   ```

   Copy the returned database ID into `d1_databases[0].database_id` in
   `wrangler.jsonc`.
3. Apply the schema to the remote database:

   ```text
   npm run db:apply:remote
   ```
4. Configure secrets without putting them in source control:

   ```text
   npx wrangler secret put SESSION_SECRET
   npx wrangler secret put RESEND_API_KEY
   npx wrangler secret put REMINDER_FROM
   npx wrangler secret put REMINDER_RECIPIENT
   ```

   Use a random session secret of at least 32 characters. Verify the sender
   domain/address with Resend before setting `REMINDER_FROM`.
5. Deploy:

   ```text
   npm run deploy
   ```

Wrangler prints the public `workers.dev` URL. The app and its API use that same
URL; reminders are sent to the configured recipient independently of whether
the browser is open. Because the URL is public and does not require sign-in,
anyone can create a separate browser-scoped list and schedule email reminders
to the configured recipient. Share the URL accordingly and monitor email
provider usage.

## Browser session and existing tasks

Each browser profile has a separate task list. Its local browser ID and session
cookie are used to return to that list; clearing browser site data or switching
browsers creates a different list. On first access after the anonymous-session
migration, the first browser profile to initialize claims any existing tasks
from the former single-account list.

## Tests and checks

```text
npm --prefix services/api run build
npm --prefix services/api test
npm --prefix services/web run lint
npm --prefix services/web run build
```
