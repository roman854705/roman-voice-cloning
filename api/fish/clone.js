'use strict';
const { wrapVercelHandler, handleCloneVoice } = require('../../lib/backend.js');
module.exports = wrapVercelHandler('POST', handleCloneVoice);
