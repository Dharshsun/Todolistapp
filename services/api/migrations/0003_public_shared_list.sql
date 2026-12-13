UPDATE tasks SET account_subject = 'public';
UPDATE task_reminders SET account_subject = 'public';
DROP TABLE IF EXISTS login_attempts;
DROP TABLE IF EXISTS app_state;
