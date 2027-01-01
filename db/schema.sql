-- Safe to run repeatedly.
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE, password_hash text NOT NULL, name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS circles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  person text NOT NULL, timezone text NOT NULL,
  owner_id uuid NOT NULL REFERENCES users,
  invite_token text UNIQUE, invite_expires timestamptz,
  plan text NOT NULL DEFAULT 'free' CHECK (plan IN ('free','family')),
  stripe_customer_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS members (
  circle_id uuid REFERENCES circles ON DELETE CASCADE, user_id uuid REFERENCES users ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (circle_id, user_id)
);
CREATE INDEX IF NOT EXISTS members_user ON members (user_id);
-- Days and times are wall-clock values in the circle's time zone.
CREATE TABLE IF NOT EXISTS tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), circle_id uuid NOT NULL REFERENCES circles ON DELETE CASCADE,
  what text NOT NULL, day date NOT NULL, at time,
  claimed_by uuid REFERENCES users ON DELETE SET NULL, done_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), alerted_at timestamptz
);
CREATE INDEX IF NOT EXISTS tasks_circle ON tasks (circle_id, day);
CREATE TABLE IF NOT EXISTS meds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), circle_id uuid NOT NULL REFERENCES circles ON DELETE CASCADE,
  name text NOT NULL, at time NOT NULL
);
CREATE INDEX IF NOT EXISTS meds_circle ON meds (circle_id);
-- The primary key means a dose can be recorded only once a day, even if two people tap together.
CREATE TABLE IF NOT EXISTS doses (
  med_id uuid REFERENCES meds ON DELETE CASCADE, day date, given_by uuid REFERENCES users ON DELETE SET NULL,
  given_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (med_id, day)
);
CREATE TABLE IF NOT EXISTS notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), circle_id uuid NOT NULL REFERENCES circles ON DELETE CASCADE,
  user_id uuid REFERENCES users ON DELETE SET NULL, body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notes_circle ON notes (circle_id, created_at DESC);
CREATE TABLE IF NOT EXISTS push_subs (
  endpoint text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, p256dh text NOT NULL, auth text NOT NULL
);
CREATE TABLE IF NOT EXISTS visits (user_id uuid REFERENCES users ON DELETE CASCADE, day date DEFAULT current_date, PRIMARY KEY (user_id, day));
CREATE TABLE IF NOT EXISTS attempts (key text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS attempts_key ON attempts (key, created_at);

-- Set the first time a circle is opened with payments on, so nobody's trial runs out before they could have paid.
ALTER TABLE circles ADD COLUMN IF NOT EXISTS trial_ends timestamptz;
CREATE TABLE IF NOT EXISTS password_resets (
  token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, expires_at timestamptz NOT NULL
);

-- iPhones with the App Store app installed (web browsers are in push_subs).
-- Tied to the login, so logging out in any way always stops that phone's alerts.
CREATE TABLE IF NOT EXISTS iphones (
  token text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  session_hash text NOT NULL REFERENCES sessions ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS iphones_session ON iphones (session_hash);
-- Reported words are copied, so deleting the original can't hide them from whoever runs the app.
CREATE TABLE IF NOT EXISTS reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reporter_id uuid REFERENCES users ON DELETE SET NULL,
  about_id uuid REFERENCES users ON DELETE CASCADE, note_id uuid REFERENCES notes ON DELETE SET NULL,
  body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), handled_at timestamptz
);
CREATE TABLE IF NOT EXISTS blocks (
  user_id uuid REFERENCES users ON DELETE CASCADE, blocked_id uuid REFERENCES users ON DELETE CASCADE, PRIMARY KEY (user_id, blocked_id)
);

-- For the owner's stats page. visits.seen_at shows who is on right now.
ALTER TABLE visits ADD COLUMN IF NOT EXISTS seen_at timestamptz NOT NULL DEFAULT 'epoch'; -- older visits aren't "right now"
ALTER TABLE visits ALTER COLUMN seen_at SET DEFAULT now();
-- Front page visitors. The code is scrambled with a random salt that is erased after the day ends, so it can't be traced back.
CREATE TABLE IF NOT EXISTS front_views (day date DEFAULT current_date, visitor text, PRIMARY KEY (day, visitor));
CREATE TABLE IF NOT EXISTS view_salts (day date PRIMARY KEY DEFAULT current_date, salt text NOT NULL);

-- Nightly backups that were saved and read back successfully.
CREATE TABLE IF NOT EXISTS backups (name text PRIMARY KEY, made_at timestamptz NOT NULL, bytes int NOT NULL);
