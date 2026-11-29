"use strict";

// One process, one port: the client over HTTP, and the lobby and match
// sockets as upgrades on /lobby and /game. PORT defaults to 8080.
var http = require('http');
var WebSocketServer = require('ws').WebSocketServer;
var appServer = require('../app_server/app_server.js');
var gameServer = require('../game_server/game_server.js');

var MAX_PAYLOAD = Math.max(appServer.MAX_PAYLOAD, gameServer.MAX_PAYLOAD);

function websocketPath(url) {
    if (!url) return '/';
    var pathOnly = url.split('?')[0];
    if (pathOnly.length > 1 && pathOnly.charAt(pathOnly.length - 1) === '/') {
        pathOnly = pathOnly.slice(0, -1);
    }
    return pathOnly;
}

function createServer() {
    var app = appServer.createApp();
    var server = http.createServer(app);
    var lobbyWss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD });
    var gameWss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD });

    appServer.attachLobby(lobbyWss, function (roster) {
        return gameServer.startMatch({ players: roster });
    });
    gameServer.attachGame(gameWss);

    server.on('upgrade', function (request, socket, head) {
        var pathOnly = websocketPath(request.url);
        var wss = null;
        if (pathOnly === '/lobby') wss = lobbyWss;
        else if (pathOnly === '/game') wss = gameWss;
        if (!wss) {
            socket.destroy();
            return;
        }
        wss.handleUpgrade(request, socket, head, function (ws) {
            wss.emit('connection', ws, request);
        });
    });

    return server;
}

function listenPort() {
    var port = Number(process.env.PORT);
    if (!port || port < 0) return 8080;
    return port;
}

function start(port) {
    var server = createServer();
    var shuttingDown = false;

    server.on('error', function (err) {
        console.error('server error:', err.message);
        if (err.code === 'EADDRINUSE') process.exit(1);
    });

    server.listen(port, '0.0.0.0', function () {
        var bound = server.address().port;
        console.log('Paint the World! — http://localhost:' + bound);
        console.log('lobby ws://localhost:' + bound + '/lobby');
        console.log('game  ws://localhost:' + bound + '/game');
    });

    function shutdown() {
        if (shuttingDown) return;
        shuttingDown = true;
        server.close(function () {
            process.exit(0);
        });
        setTimeout(function () {
            process.exit(0);
        }, 1500).unref();
    }

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
    return server;
}

if (require.main === module) {
    start(listenPort());
}

module.exports = {
    createServer: createServer,
    start: start,
    listenPort: listenPort
};
