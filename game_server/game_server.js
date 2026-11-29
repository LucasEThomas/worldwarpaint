"use strict";

var Game = require('./Game.js');

// Reject oversized frames. Census votes are the largest legitimate payload
// and stay well under 1 MiB; this blocks accidental or hostile huge messages.
var MAX_PAYLOAD = 1024 * 1024;

function attachGame(wss) {
	// for now we're just going to have one game and all players (clients) will join it
	var games = [new Game()];

	wss.on('connection', function connection(ws) {
		ws.on('error', function(err) {
			console.warn('game socket error:', err.message);
		});
		games[0].addNewPlayer(ws);
	});

	return games;
}

module.exports = {
	attachGame: attachGame,
	MAX_PAYLOAD: MAX_PAYLOAD
};

if (require.main === module) {
	var server = require('../scripts/server.js');
	server.start(server.listenPort());
}
