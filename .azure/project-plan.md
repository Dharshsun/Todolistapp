# Personal Todo App

**Status**: Approved
**Created**: 2026-11-24
**Mode**: Guided

## 1. Project Overview

Build a production-ready personal todo application hosted on Azure. The application provides a responsive single-page task interface, a secure personal account, task completion history, recurring tasks, and configurable email reminders.

## 2. Architecture

The solution uses a React TypeScript single-page application served as the frontend and Azure Functions written in TypeScript for the application API and scheduled reminder processing. Azure Database for PostgreSQL is the system of record. Azure Storage supports Azure Functions hosting and runtime operations.

The scheduled reminder processor runs on a timer trigger, identifies reminders that are due or approaching their configured notification time, prevents duplicate delivery, and invokes the external email provider. Recurrence processing creates the next task instance according to its recurrence rule after completion or according to the configured recurrence behavior.

## 3. Services

### frontend

- React single-page application
- TypeScript
- Task creation and editing
- Title, notes, due date, priority, recurrence, and per-task reminder controls
- Active tasks and completed tasks views
- Sign-in experience and authenticated API access

### backend

- Azure Functions HTTP API written in TypeScript
- Task CRUD and completion operations
- Recurrence rules and next-instance generation
- Reminder configuration and delivery-state tracking
- Timer-triggered scheduled reminder processor
- External SMTP/email-provider integration

## 4. Data Stores

- **Azure Database for PostgreSQL**: accounts, tasks, recurrence rules, reminder configuration, and reminder delivery state
- **Azure Storage**: Azure Functions runtime/hosting storage and AzureWebJobsStorage

No user file or media upload storage is specified.

## 5. Authentication & Authorization

The application requires single personal-account sign-in before any task API operation is available. The implementation must authenticate the signed-in user, authorize access to that account's tasks, and reject unauthenticated or unauthorized requests.

## 6. Design System & UI

**Component Library**: Fluent UI v9

- Responsive, accessible React interface
- Primary views: task list, task editor, active/completed task filters, and sign-in
- Clear due-date, priority, recurrence, and reminder indicators
- Confirmation and validation feedback for destructive or mutating actions
- Mobile and desktop layouts

## 7. API & Integrations

HTTP endpoints must support authenticated task CRUD, completion and restoration, recurrence configuration, and reminder configuration.

The reminder integration uses an external SMTP or email provider. A timer-triggered Functions process checks reminder records and due times, sends eligible notifications once, records delivery success or failure, and applies bounded retry behavior. Reminder delivery must be idempotent so repeated timer executions do not send duplicate email.

Reminders may be configured per task for at due time and before due time; the selected lead time and timezone behavior must be stored explicitly.

## 8. Security & Secrets

- Do not hard-code SMTP hostnames, usernames, passwords, API keys, or other credentials.
- Store SMTP credentials and provider configuration in Azure-managed secure configuration or Key Vault-backed application settings.
- Use managed identity and least-privilege access where supported by Azure resources.
- Keep PostgreSQL credentials and connection details out of source code and use TLS.
- Configure CORS only for the approved frontend origin.
- Return generic error responses and log structured operational events without email addresses or secret values.
- Apply input validation, parameterized database access, authorization checks, and appropriate API throttling.

## 9. Deployment & Configuration

- Deploy the React frontend and TypeScript Azure Functions API to Azure.
- Provision Azure Database for PostgreSQL and Azure Storage.
- Configure `AzureWebJobsStorage` for the Functions runtime.
- Configure the database connection, application URL, authentication settings, SMTP host/port, sender identity, provider credentials, and reminder schedule through deployment configuration or Key Vault references.
- Run database migrations through a controlled deployment step.
- Use environment-specific settings for development and production.

## 10. Testing & Quality

- Unit tests for task validation, recurrence calculation, reminder scheduling, delivery deduplication, and authorization rules
- Integration tests for Azure Functions HTTP and timer triggers
- PostgreSQL integration tests for task and reminder persistence
- Email-provider integration tests using a sandbox or mocked SMTP service
- Frontend tests for task workflows, completed views, and reminder controls
- Verify secret-free source configuration and TLS/database settings

## 11. Implementation Risks & Assumptions

- The external SMTP/email provider supports the required authentication and sender verification.
- Due-time, reminder lead-time, and recurrence behavior are defined with an explicit timezone policy.
- A single personal account is sufficient; no multi-tenant role model is required.
- Azure Functions timeout, retry, and scheduling limits are accounted for by small batched reminder processing and persistent delivery state.
