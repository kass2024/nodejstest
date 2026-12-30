CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'user',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Default login credentials (seeded by migration):
--   email:    admin@example.com
--   password: Admin@12345
INSERT OR IGNORE INTO users (email, password_hash, name, role)
VALUES (
  'admin@example.com',
  'scrypt$61969c3ab54a738d9f465308c5a7100f$92722940c90388a305398bc4044244ce9120836a639c4bfd3921393da52c1c114e85eec8eae40049ffb8fbb83ec513282498d5e544b025e40f1d8353f51aa969',
  'Default Admin',
  'admin'
);
