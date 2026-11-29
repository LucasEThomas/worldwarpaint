"use strict";

var express = require('express');
var path = require('path');
var Room = require('./Room.js');

// Reject oversized frames. Lobby messages are tiny; 1 MiB is plenty of headroom.
var MAX_PAYLOAD = 1024 * 1024;

function createApp() {
	var app = express();

	app.get('/healthz', function(req, res) {
		res.status(200).type('text/plain').send('ok');
	});

	app.get('/listallservers', function(req, res) {
		res.send('db currently wip');
	});

	app.use(express.static(path.join(__dirname, 'public')));
	return app;
}

function attachLobby(wss) {
	var rooms = [];
	rooms[0] = new Room(); // for now just one room

	wss.on('connection', function connection(ws) {
		ws.on('error', function(err) {
			console.warn('lobby socket error:', err.message);
		});
		rooms[0].addNewPlayer(ws);
	});

	return rooms;
}

module.exports = {
	createApp: createApp,
	attachLobby: attachLobby,
	MAX_PAYLOAD: MAX_PAYLOAD
};

if (require.main === module) {
	var server = require('../scripts/server.js');
	server.start(server.listenPort());
}
