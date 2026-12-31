'use strict';
const { sendJson } = require('../lib/backend.js');

module.exports = async function handler(req, res) {
  return sendJson(res, 200, { ok: true, name: 'Roman Voice Cloning', version: '1.0.0' });
};
