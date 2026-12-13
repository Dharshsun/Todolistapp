# Personal Todo App

React + TypeScript frontend and a Cloudflare Worker API with D1 storage. The Worker serves the frontend and API on the same URL, protects the single-user account with a signed session cookie, and checks for due reminder emails every minute.

## Run locally

Install Node.js, then install both sets of dependencies:

```text
npm --prefix services/web install
npm --prefix services/api install
```

Apply the local D1 migration and create `services/api/.dev.vars`:

```text
npm --prefix services/api run db:apply:local
```

Example `.dev.vars` (replace every placeholder; never commit this file):

```text
APP_PASSWORD="use-a-long-unique-password"
SESSION_SECRET="use-a-random-secret-at-least-32-characters-long"
RESEND_API_KEY="re_..."
REMINDER_FROM="Todo reminders <reminders@example.com>"
REMINDER_RECIPIENT="you@example.com"
```

The sender address must be verified with Resend. Start the app:

```text
npm --prefix services/api run dev
```

Open the local URL printed by Wrangler. Use the password from `.dev.vars` to sign in. The local scheduler is available for testing with Wrangler's scheduled-event support.

## Deploy for a public URL with GitHub

The GitHub Actions workflow in `.github/workflows/deploy.yml` runs tests and
builds the app, applies D1 migrations, and deploys to Cloudflare whenever code
is pushed to `main`. You can also start it manually from the repository's
**Actions** tab.

### One-time setup

1. Create a GitHub repository and push this project to its `main` branch.
   Do not commit `.env`, `.dev.vars`, API keys, passwords, or other credentials.
2. Create a Cloudflare API token limited to this account with **Workers Scripts:
   Edit**, **D1: Edit**, and **Account Settings: Read** permissions.
3. In the GitHub repository, open **Settings → Secrets and variables → Actions**:
   - Add the repository **secret** `CLOUDFLARE_API_TOKEN`, limited to Workers
     Scripts: Edit, D1: Edit, and Account Settings: Read on this account.
   - Add these repository **secrets**: `APP_PASSWORD`, `SESSION_SECRET`,
     `RESEND_API_KEY`, `REMINDER_FROM`, and `REMINDER_RECIPIENT`.
   - Add the repository **variable** `CLOUDFLARE_ACCOUNT_ID`, using the account ID
     shown by `npx wrangler whoami`.
4. Choose a unique `APP_PASSWORD` of at least 16 characters, and generate a
   random `SESSION_SECRET` of at least 32 characters. Create a Resend account,
   verify a sender address/domain, and create its API key. Use these values for
   the matching GitHub secrets. The workflow sends them to Cloudflare as Worker
   secrets; it never prints them in the logs.
5. Push to `main` or run **Actions → Test and deploy → Run workflow**. The first
   successful run publishes the public `workers.dev` URL in the workflow logs.
   Later pushes to `main` update that same URL.

The workflow needs the Cloudflare database configured in `wrangler.jsonc`. The
current project configuration already includes its D1 database ID.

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

   Copy the returned database ID into `d1_databases[0].database_id` in `wrangler.jsonc`.

3. Apply the schema to the remote database:

   ```text
   npm run db:apply:remote
   ```

4. Configure secrets without putting them in source control:

   ```text
   npx wrangler secret put APP_PASSWORD
   npx wrangler secret put SESSION_SECRET
   npx wrangler secret put RESEND_API_KEY
   npx wrangler secret put REMINDER_FROM
   npx wrangler secret put REMINDER_RECIPIENT
   ```

   Use a unique password of at least 16 characters and a random session secret of at least 32 characters. Verify the sender domain/address with Resend before setting `REMINDER_FROM`.

5. Deploy:

   ```text
   npm run deploy
   ```

Wrangler prints the public `workers.dev` URL. The app and its API use that same URL; the scheduled Worker checks due reminders independently of whether the browser is open. Free plans have usage and provider limits, and email delivery can be delayed by the scheduler or email service.

## Tests and checks

```text
npm --prefix services/api run build
npm --prefix services/api test
npm --prefix services/web run lint
npm --prefix services/web run build
```
