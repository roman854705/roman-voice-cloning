'use strict';
const { wrapVercelHandler, handleEdgeTts } = require('../../lib/backend.js');
module.exports = wrapVercelHandler('POST', handleEdgeTts);
