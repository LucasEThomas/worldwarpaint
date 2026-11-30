"use strict";

// Vite on 5173, with the existing Node server on 8080. The page, hot reload,
// and proxied /lobby and /game sockets are all reached through Vite.
var path = require('path');
var spawn = require('child_process').spawn;

var root = path.join(__dirname, '..');
var node = process.execPath;
var children = [];

function launch(args) {
    var child = spawn(node, args, { cwd: root, stdio: 'inherit', env: process.env });
    children.push(child);
    child.on('exit', function (code) {
        shutdown(code || 0);
    });
}

function shutdown(code) {
    children.forEach(function (child) {
        if (child.exitCode === null && !child.killed) child.kill('SIGTERM');
    });
    process.exit(code);
}

process.on('SIGINT', function () { shutdown(0); });
process.on('SIGTERM', function () { shutdown(0); });

launch([path.join(root, 'scripts/server.js')]);
launch([path.join(root, 'node_modules/vite/bin/vite.js')]);
