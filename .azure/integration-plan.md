# Integration Plan

- Backend: `services/api`, build `npm --prefix services/api run build`, run `npm --prefix services/api start`, port 7071, health probe `/api/tasks` (authenticated).
- Frontend: `services/web`, build `npm --prefix services/web run build`, dev `npm --prefix services/web run dev`, API seam `src/api/mockClient.ts` and future `src/api/client.ts`.
- Replace mock: delete or stop using `src/api/mockClient.ts`; replace it with a live authenticated API client. Keep mock datasets only for development; remove before production.
- API routes:
  - `GET /api/tasks`
  - `POST /api/tasks`
  - `PATCH /api/tasks/{id}`
  - `DELETE /api/tasks/{id}`
  - `PATCH|POST /api/tasks/{id}/complete`
- Database: PostgreSQL; migration `services/api/migrations/001_initial.sql`; connection `DATABASE_URL`; TLS required in production. No seed data.
- Timer: `processReminders`, schedule every 5 minutes.
- SMTP: external SMTP settings listed in `local.settings.json.example`; credentials via Azure App Settings/Key Vault.
- Services: Essential: frontend, HTTP API, timer reminder worker, PostgreSQL, Azure Storage. Enhancement: no additional service specified.
