"use strict";
var http = require('http');
var Game = require('./Game.js');
var WebSocketServer = require('ws').WebSocketServer;

// Census votes are the largest legitimate game payload and stay well under 1 MiB.
var MAX_PAYLOAD = 1024 * 1024;
var CONTROL_PORT = 8091;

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

var control = http.createServer(function (req, res) {
    if (req.method === 'POST' && req.url === '/match/start') {
        var chunks = [];
        req.on('data', function (chunk) { chunks.push(chunk); });
        req.on('end', function () {
            var body;
            try {
                body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
            } catch (err) {
                res.writeHead(400, { 'content-type': 'application/json' });
                res.end(JSON.stringify({ ok: false, error: 'Bad match payload.' }));
                return;
            }
            var result = startMatch(body);
            res.writeHead(result.ok ? 200 : 409, { 'content-type': 'application/json' });
            res.end(JSON.stringify(result));
        });
        return;
    }
    res.writeHead(404);
    res.end();
});
control.on('error', function (err) {
    console.error('match control error:', err.message);
    if (err.code === 'EADDRINUSE') process.exit(1);
});
control.listen(CONTROL_PORT, '127.0.0.1', function () {
    console.log('match control listening on http://127.0.0.1:' + CONTROL_PORT);
});

var wss = new WebSocketServer({
    port: 8081,
    maxPayload: MAX_PAYLOAD
});

wss.on('listening', function () {
    console.log('game server listening on ws://localhost:8081');
});

wss.on('error', function (err) {
    console.error('game websocket server error:', err.message);
    if (err.code === 'EADDRINUSE') process.exit(1);
});

wss.on('connection', function connection(ws) {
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
});

module.exports = { startMatch: startMatch };
