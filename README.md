# Personal Todo App

React + TypeScript frontend and a Cloudflare Worker API with D1 storage. The
app is public and has no sign-in or browser sessions: every visitor to the URL
uses the same shared task list. Anyone with the URL can view, add, edit,
complete, or delete tasks. Do not store sensitive or private information here.

The Worker checks due reminder emails every minute and sends them to the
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
RESEND_API_KEY="re_..."
REMINDER_FROM="Todo reminders <reminders@example.com>"
REMINDER_RECIPIENT="you@example.com"
```

The sender address must be verified with Resend. Start the app:

```text
npm --prefix services/api run dev
```

## Deploy for a public URL with GitHub

The GitHub Actions workflow in `.github/workflows/deploy.yml` runs tests and
builds the app, applies D1 migrations, deploys to Cloudflare, and configures
email Worker secrets whenever code is pushed to `main`. You can also start it
manually from the repository's **Actions** tab.

### One-time setup

1. Push this project to the `main` branch of a GitHub repository. Do not commit
   `.env`, `.dev.vars`, API keys, or other credentials.
2. Create a Cloudflare API token limited to this account with **Workers Scripts:
   Edit**, **D1: Edit**, and **Account Settings: Read** permissions.
3. In the GitHub repository, open **Settings → Secrets and variables → Actions**:
   - Add the repository **secret** `CLOUDFLARE_API_TOKEN`.
   - Add the repository **variable** `CLOUDFLARE_ACCOUNT_ID`, using the account
     ID shown by `npx wrangler whoami`.
   - To enable email reminders, add the **secrets** `RESEND_API_KEY`,
     `REMINDER_FROM`, and `REMINDER_RECIPIENT`.
4. Push to `main` or run **Actions → Test and deploy → Run workflow**. The first
   successful run publishes the public `workers.dev` URL in the workflow logs.
   Later pushes to `main` update that same URL.

The workflow uses the D1 database configured in `services/api/wrangler.jsonc`.

## Manual deployment

1. Create a Cloudflare account and authenticate Wrangler:

   ```text
   cd services/api
   npx wrangler login
   ```

2. Create the D1 database if needed:

   ```text
   npm run db:create
   ```

   Copy the returned database ID into `d1_databases[0].database_id` in
   `wrangler.jsonc`.
3. Apply the schema to the remote database:

   ```text
   npm run db:apply:remote
   ```
4. To enable email reminders, configure the secrets:

   ```text
   npx wrangler secret put RESEND_API_KEY
   npx wrangler secret put REMINDER_FROM
   npx wrangler secret put REMINDER_RECIPIENT
   ```

   Verify the sender address/domain with Resend before setting `REMINDER_FROM`.
5. Deploy:

   ```text
   npm run deploy
   ```

Wrangler prints the public `workers.dev` URL. The app and API use the same URL.
Anyone with the URL can change the shared task list. Email reminders, when
configured, are sent to the same configured recipient for all tasks.

## Tests and checks

```text
npm --prefix services/api run build
npm --prefix services/api test
npm --prefix services/web run lint
npm --prefix services/web run build
```
