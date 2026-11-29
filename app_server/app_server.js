"use strict";
//http stuff
var express = require('express');
var app = express();
//ws stuff
var Utility = require('./Utility.js');
var Room = require('./Room.js');
var WebSocketServer = require('ws').WebSocketServer;

// Reject oversized frames. Lobby messages are tiny; 1 MiB is plenty of headroom.
var MAX_PAYLOAD = 1024 * 1024;

//http stuff
app.use(express.static(__dirname + '/public'));

app.get('/externalip', function(req, res) {
	getExternalIp().then(function(body) {
		res.send(body);
	}).catch(function() {
		res.send('localhost');
	});
});

app.get('/listallservers', function(req, res) {
	res.send("db currently wip");
});

var httpServer = app.listen(8080, function() {
	console.log('app server listening on http://localhost:8080');
});
httpServer.on('error', function(err) {
	console.error('app server error:', err.message);
	process.exit(1);
});

//ws stuff
var rooms = [];
rooms[0] = new Room(); //for now just one room

var wss = new WebSocketServer({
	port: 8181,
	maxPayload: MAX_PAYLOAD
});
wss.on('listening', function() {
	console.log('lobby server listening on ws://localhost:8181');
});
wss.on('error', function(err) {
	console.error('lobby websocket server error:', err.message);
	if (err.code === 'EADDRINUSE') process.exit(1);
});
wss.on('connection', function connection(ws) {
	ws.on('error', function(err) {
		console.warn('lobby socket error:', err.message);
	});
	rooms[0].addNewPlayer(ws);
});

// In order to use websockets on a GCE instance, clients connect to the
// instance's public external IP from the metadata server. Anywhere else
// (local dev included) this falls back to localhost.
var METADATA_NETWORK_INTERFACE_URL = 'http://metadata/computeMetadata/v1/' +
	'instance/network-interfaces/0/access-configs/0/external-ip';

function getExternalIp() {
	return fetch(METADATA_NETWORK_INTERFACE_URL, {
		headers: {
			'Metadata-Flavor': 'Google'
		},
		signal: AbortSignal.timeout(1500)
	}).then(function(resp) {
		return resp.text().then(function(body) {
			body = (body || '').trim();
			if (!resp.ok || !/^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$/.test(body)) {
				console.log('Error while talking to metadata server, assuming localhost');
				return 'localhost';
			}
			return body;
		});
	}).catch(function() {
		console.log('Error while talking to metadata server, assuming localhost');
		return 'localhost';
	});
}
