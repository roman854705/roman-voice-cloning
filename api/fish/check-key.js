'use strict';
const { wrapVercelHandler, handleCheckKey } = require('../../lib/backend.js');
module.exports = wrapVercelHandler('POST', handleCheckKey);
