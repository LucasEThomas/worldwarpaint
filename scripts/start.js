"use strict";

// Historical entry point (`node scripts/start.js`). `npm start` runs
// scripts/server.js directly. Either way, one process serves the game.
var server = require('./server.js');
server.start(server.listenPort());
