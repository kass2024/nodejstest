const path = require('node:path');
const express = require('express');
const { runMigrations } = require('./src/db');
const {
  verifyPassword,
  createSession,
  destroySession,
  getUserFromRequest,
  setSessionCookie,
  clearSessionCookie,
  parseCookies,
  SESSION_COOKIE,
} = require('./src/auth');

runMigrations();

const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (req, res) => {
  res.json({ ok: true, uptime: process.uptime() });
});

app.post('/api/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  const user = require('./src/db')
    .getDb()
    .prepare('SELECT id, email, password_hash, name, role FROM users WHERE email = ?')
    .get(email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  const { token } = createSession(user.id);
  setSessionCookie(res, token);
  res.json({
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
  });
});

app.post('/api/logout', (req, res) => {
  const token = parseCookies(req)[SESSION_COOKIE];
  destroySession(token);
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/me', (req, res) => {
  const user = getUserFromRequest(req);
  if (!user) return res.status(401).json({ error: 'Not authenticated' });
  res.json({ user });
});

app.listen(port, () => {
  console.log(`Listening on ${port}`);
});
