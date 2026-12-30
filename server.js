const express = require('express');
const app = express();
const port = process.env.PORT || 3000;

app.get('/', (req, res) => {
  res.send(`<!doctype html>
<html>
<head><meta charset="utf-8"><title>Node.js Test</title></head>
<body style="font-family:system-ui;text-align:center;padding:60px">
  <h1>Hello from Node.js on BF16</h1>
  <p>Deployed at ${new Date().toISOString()}</p>
  <p>Node ${process.version}</p>
</body>
</html>`);
});

app.get('/health', (req, res) => {
  res.json({ ok: true, uptime: process.uptime() });
});

app.listen(port, () => {
  console.log(`Listening on ${port}`);
});
