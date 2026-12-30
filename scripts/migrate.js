#!/usr/bin/env node
const { runMigrations, DB_PATH } = require('../src/db');

try {
  runMigrations();
  console.log(`[migrate] done (${DB_PATH})`);
} catch (err) {
  console.error(`[migrate] error: ${err.message}`);
  process.exit(1);
}
