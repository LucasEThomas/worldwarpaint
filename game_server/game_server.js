"use strict";
var Game = require('../shared/sim/Game.js').Game;

// Census votes are the largest legitimate game payload and stay well under 1 MiB.
var MAX_PAYLOAD = 1024 * 1024;

var match = null;

function readMessage(data) {
    try {
        var text = typeof data === 'string' ? data : (Buffer.isBuffer(data) ? data.toString('utf8') : String(data));
        var parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object') return null;
        return parsed;
    } catch (err) {
        return null;
    }
}

function send(ws, payload) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(payload));
}

function startMatch(body) {
    var players = body && (body.players || body);
    if (match && match.state === 'playing') {
        return { ok: false, error: 'A match is already in progress.' };
    }
    var next = null;
    try {
        next = new Game();
        var result = next.begin(players);
        if (!result.ok) {
            next.dispose();
            return result;
        }
        if (match) match.dispose();
        match = next;
        return result;
    } catch (err) {
        console.error('match start failed:', err);
        if (next) {
            try { next.dispose(); } catch (ignore) { /* already broken */ }
        }
        return { ok: false, error: 'Could not build the map.' };
    }
}

function handleConnection(ws) {
    ws.on('error', function (err) {
        console.warn('game socket error:', err.message);
    });

    function onFirst(data) {
        var message = readMessage(data);
        if (!message) {
            console.warn('ignoring malformed game message');
            return;
        }
        if (message.event !== 'initsyncClient') return;
        ws.removeListener('message', onFirst);

        if (!match || match.state !== 'playing') {
            send(ws, { event: 'matchClosed', message: 'No match is running.' });
            ws.close();
            return;
        }
        var player = match.bindSocket(ws, message.playerID);
        if (!player) {
            send(ws, { event: 'matchClosed', message: 'You are not in this match.' });
            ws.close();
            return;
        }
        try {
            player.messageRxvd(message);
        } catch (err) {
            console.warn('error handling game message:', err && err.message);
        }
    }

    ws.on('message', onFirst);
}

function attachGame(wss) {
    wss.on('connection', handleConnection);
}

module.exports = {
    startMatch: startMatch,
    attachGame: attachGame,
    MAX_PAYLOAD: MAX_PAYLOAD
};

if (require.main === module) {
    var server = require('../scripts/server.js');
    server.start(server.listenPort());
}
