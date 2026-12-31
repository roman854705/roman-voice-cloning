'use strict';

const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, '..', 'lib', 'autotag.js');
const dest = path.join(__dirname, '..', 'public', 'js', 'autotag.js');

fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.copyFileSync(src, dest);
console.log('Synced lib/autotag.js -> public/js/autotag.js');
