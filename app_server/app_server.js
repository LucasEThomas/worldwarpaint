"use strict";
var path = require('path');
var express = require('express');
var app = express();
var Room = require('./Room.js');
var WebSocketServer = require('ws').WebSocketServer;

var MAX_PAYLOAD = 1024 * 1024;
var GAME_CONTROL_URL = 'http://127.0.0.1:8091/match/start';

app.use('/shared', express.static(path.join(__dirname, '..', 'shared')));
app.use(express.static(__dirname + '/public'));

app.get('/externalip', function (req, res) {
    getExternalIp().then(function (body) {
        res.type('text/plain').send(body);
    }).catch(function () {
        res.type('text/plain').send('localhost');
    });
});

var httpServer = app.listen(8080, function () {
    console.log('app server listening on http://localhost:8080');
});
httpServer.on('error', function (err) {
    console.error('app server error:', err.message);
    process.exit(1);
});

function postMatch(roster) {
    return fetch(GAME_CONTROL_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ players: roster }),
        signal: AbortSignal.timeout(3000)
    }).then(function (res) {
        return res.json().then(function (body) {
            if (!res.ok || !body || !body.ok) {
                return { ok: false, error: (body && body.error) || 'Could not start the match.' };
            }
            return body;
        });
    }).catch(function () {
        return { ok: false, error: 'Game server is not reachable.' };
    });
}

var room = new Room({ onStartMatch: postMatch });

var wss = new WebSocketServer({
    port: 8181,
    maxPayload: MAX_PAYLOAD
});
wss.on('listening', function () {
    console.log('lobby server listening on ws://localhost:8181');
});
wss.on('error', function (err) {
    console.error('lobby websocket server error:', err.message);
    if (err.code === 'EADDRINUSE') process.exit(1);
});
wss.on('connection', function connection(ws) {
    ws.on('error', function (err) {
        console.warn('lobby socket error:', err.message);
    });
    room.addConnection(ws);
});

var METADATA_NETWORK_INTERFACE_URL = 'http://metadata/computeMetadata/v1/' +
    'instance/network-interfaces/0/access-configs/0/external-ip';

function getExternalIp() {
    return fetch(METADATA_NETWORK_INTERFACE_URL, {
        headers: { 'Metadata-Flavor': 'Google' },
        signal: AbortSignal.timeout(1500)
    }).then(function (resp) {
        return resp.text().then(function (body) {
            body = (body || '').trim();
            if (!resp.ok || !/^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$/.test(body)) {
                console.log('Error while talking to metadata server, assuming localhost');
                return 'localhost';
            }
            return body;
        });
    }).catch(function () {
        console.log('Error while talking to metadata server, assuming localhost');
        return 'localhost';
    });
}
