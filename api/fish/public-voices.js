'use strict';
const { wrapVercelHandler, handlePublicFishVoices } = require('../../lib/backend.js');
module.exports = wrapVercelHandler('GET', handlePublicFishVoices);
