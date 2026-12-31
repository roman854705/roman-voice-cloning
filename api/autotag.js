'use strict';
const { wrapVercelHandler, handleAutoTag } = require('../lib/backend.js');
module.exports = wrapVercelHandler('POST', handleAutoTag);
