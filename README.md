# nodejstest

Pure Node.js (Express + built-in SQLite) full-stack test app for BF16 AI deployment. No PHP.

## Features

- Node.js backend (`server.js`, `src/`) using Express and built-in `node:sqlite`
- Static frontend served by Node (`public/index.html`, `app.js`, `style.css`)
- SQL migrations in `migrations/` applied automatically on startup (or via `npm run migrate`)
- Login page with session cookies (`scrypt` password hashing, SQLite session store)
- Health check at `GET /health`

## Default credentials (seeded by migration `001_create_users.sql`)

- Email: `admin@example.com`
- Password: `Admin@12345`

## Run locally

```bash
npm install
npm run migrate
npm start
# open http://localhost:3000
```

Environment variables:

- `PORT` - server port (default `3000`)
- `DB_PATH` - SQLite file path (default `data/app.db`)

## Docker

```bash
docker build -t nodejstest .
docker run -p 3000:3000 nodejstest
```
