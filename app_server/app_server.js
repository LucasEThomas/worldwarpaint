"use strict";
var path = require('path');
var express = require('express');
var Room = require('./Room.js');

var MAX_PAYLOAD = 1024 * 1024;

function createApp() {
    var app = express();

    app.get('/healthz', function (req, res) {
        res.status(200).type('text/plain').send('ok');
    });

    app.use('/shared', express.static(path.join(__dirname, '..', 'shared')));
    // Vite's production build. In dev, Vite serves the client and proxies here.
    app.use(express.static(path.join(__dirname, 'dist')));
    app.use(express.static(path.join(__dirname, 'public')));
    return app;
}

function attachLobby(wss, onStartMatch) {
    var room = new Room({ onStartMatch: onStartMatch });
    wss.on('connection', function connection(ws) {
        ws.on('error', function (err) {
            console.warn('lobby socket error:', err.message);
        });
        room.addConnection(ws);
    });
    return room;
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
