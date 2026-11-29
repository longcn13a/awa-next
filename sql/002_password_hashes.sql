-- Apply only to an explicitly approved AWA Next database, never automatically at startup.
CREATE TABLE public.awa_password_hashes (
  user_id integer PRIMARY KEY,
  password_hash text NOT NULL,
  legacy_fingerprint text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
