-- D4 password accounts (ADR-007, DL-66). Password hashes use versioned scrypt encoding.
CREATE TABLE password_credentials (
  student_id       uuid        PRIMARY KEY REFERENCES students (id) ON DELETE CASCADE,
  email_normalized text        NOT NULL UNIQUE
                              CHECK (email_normalized = lower(btrim(email_normalized)) AND btrim(email_normalized) <> ''),
  password_hash    text        NOT NULL,
  failed_attempts  integer     NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  locked_until     timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
