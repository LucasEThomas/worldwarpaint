"use strict";
var Utility = require('./Utility.js');
var Game = require('./Game.js');

// Reject oversized frames. Census votes are the largest legitimate payload
// and stay well under 1 MiB; this blocks accidental or hostile huge messages.
var MAX_PAYLOAD = 1024 * 1024;

//for now we're just going to have one game and all players (clients) will join it
var games = [new Game()];

var WebSocketServer = require('ws').WebSocketServer;
var wss = new WebSocketServer({
    port: 8081,
    maxPayload: MAX_PAYLOAD
});

wss.on('listening', function() {
    console.log('game server listening on ws://localhost:8081');
});

wss.on('error', function(err) {
    console.error('game websocket server error:', err.message);
    if (err.code === 'EADDRINUSE') process.exit(1);
});

wss.on('connection', function connection(ws) {
    ws.on('error', function(err) {
        console.warn('game socket error:', err.message);
    });
    games[0].addNewPlayer(ws);
});
