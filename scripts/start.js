"use strict";

// Boots the static/lobby server and the authoritative game server together.
var path = require('path');
var spawn = require('child_process').spawn;

var children = [];
var shuttingDown = false;

function start(label, script, cwd) {
    var child = spawn(process.execPath, [script], {
        cwd: cwd,
        stdio: 'inherit'
    });
    children.push(child);
    child.on('exit', function (code, signal) {
        if (shuttingDown) return;
        if (signal) {
            console.error(label + ' exited from signal ' + signal);
        } else if (code) {
            console.error(label + ' exited with code ' + code);
        }
        shutdown(code || 0);
    });
}

function shutdown(code) {
    if (shuttingDown) return;
    shuttingDown = true;
    children.forEach(function (child) {
        if (!child.killed) child.kill('SIGTERM');
    });
    setTimeout(function () {
        process.exit(code || 0);
    }, 50);
}

process.on('SIGINT', function () { shutdown(0); });
process.on('SIGTERM', function () { shutdown(0); });

console.log('Paint the World! — http://localhost:8080');
start('app server', 'app_server.js', path.join(__dirname, '..', 'app_server'));
start('game server', 'game_server.js', path.join(__dirname, '..', 'game_server'));
