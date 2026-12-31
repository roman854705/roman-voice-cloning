'use strict';

const { createAppServer } = require('../lib/backend.js');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';

const server = createAppServer();
server.listen(PORT, HOST, () => {
  console.log(`Roman Voice Cloning running at http://${HOST}:${PORT}`);
});
