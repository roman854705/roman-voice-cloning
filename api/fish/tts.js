'use strict';
const { wrapVercelHandler, handleTts } = require('../../lib/backend.js');
module.exports = wrapVercelHandler('POST', handleTts);
