-- Apply only to an explicitly approved AWA Next database; legacy sessions remain unassociated.
ALTER TABLE dbo.awa_auth_sessions
  ADD COLUMN user_id integer NULL;

CREATE INDEX IF NOT EXISTS idx_awa_auth_sessions_user_id
  ON dbo.awa_auth_sessions (user_id);
