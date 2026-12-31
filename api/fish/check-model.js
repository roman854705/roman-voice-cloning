'use strict';
const { wrapVercelHandler, handleCheckModel } = require('../../lib/backend.js');
module.exports = wrapVercelHandler('POST', handleCheckModel);
