import fs from 'node:fs';
fs.mkdirSync('dist/db', { recursive: true });
fs.copyFileSync('src/db/schema.sqlite', 'dist/db/schema.sqlite');

