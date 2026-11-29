"use strict";

// Two headless clients share one origin: lobby, start a match, and play.
// With PLAYTEST_URL set (http://host:port), talk to that server.
// Otherwise spawn scripts/server.js on a free port and stop it afterwards.

var http = require('http');
var path = require('path');
var spawn = require('child_process').spawn;
var WebSocket = require('ws');

var failures = [];

function fail(message) {
	failures.push(message);
}

function assert(condition, message) {
	if (!condition) fail(message);
}

function delay(ms) {
	return new Promise(function(resolve) {
		setTimeout(resolve, ms);
	});
}

function freePort() {
	return new Promise(function(resolve, reject) {
		var probe = http.createServer();
		probe.once('error', reject);
		probe.listen(0, '127.0.0.1', function() {
			var port = probe.address().port;
			probe.close(function() {
				resolve(port);
			});
		});
	});
}

function fetchText(url) {
	return fetch(url).then(function(res) {
		return res.text().then(function(body) {
			return { status: res.status, body: body };
		});
	});
}

function wsUrl(base, socketPath) {
	var url = new URL(base);
	url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
	url.pathname = socketPath;
	url.search = '';
	url.hash = '';
	return url.toString();
}

function connect(url) {
	return new Promise(function(resolve, reject) {
		var ws = new WebSocket(url);
		var messages = [];
		var opened = false;
		ws.on('message', function(data) {
			try {
				messages.push(JSON.parse(data.toString()));
			} catch (err) {
				fail('non-JSON message on ' + url + ': ' + err.message);
			}
		});
		ws.on('open', function() {
			opened = true;
			resolve({ ws: ws, messages: messages, url: url });
		});
		ws.on('error', function(err) {
			if (!opened) reject(new Error(url + ' failed: ' + err.message));
		});
	});
}

function waitFor(client, predicate, timeoutMs, label) {
	var deadline = Date.now() + timeoutMs;
	return new Promise(function(resolve, reject) {
		function check() {
			for (var i = 0; i < client.messages.length; i++) {
				if (predicate(client.messages[i])) {
					resolve(client.messages[i]);
					return;
				}
			}
			if (Date.now() >= deadline) {
				reject(new Error('timed out waiting for ' + label + ' on ' + client.url));
				return;
			}
			setTimeout(check, 25);
		}
		check();
	});
}

function closeSocket(client) {
	if (!client || !client.ws) return Promise.resolve();
	return new Promise(function(resolve) {
		if (client.ws.readyState === WebSocket.CLOSED) {
			resolve();
			return;
		}
		client.ws.once('close', function() {
			resolve();
		});
		client.ws.close();
		setTimeout(resolve, 500);
	});
}

function hasSprinkle(message, unitId) {
	if (!message || message.event !== 'scheduleEvents' || !Array.isArray(message.schedule)) return false;
	return message.schedule.some(function(bucket) {
		return Array.isArray(bucket) && bucket.some(function(event) {
			return event && event.type === 'sprinkle' && event.unitId === unitId;
		});
	});
}

function spawnServer(port) {
	var child = spawn(process.execPath, [path.join(__dirname, 'server.js')], {
		env: Object.assign({}, process.env, { PORT: String(port) }),
		stdio: ['ignore', 'pipe', 'pipe']
	});
	var logs = '';
	child.stdout.on('data', function(chunk) {
		logs += chunk.toString();
	});
	child.stderr.on('data', function(chunk) {
		logs += chunk.toString();
	});
	child.logs = function() {
		return logs;
	};
	return child;
}

function stopChild(child) {
	if (!child || child.exitCode !== null || child.signalCode) return Promise.resolve();
	return new Promise(function(resolve) {
		child.once('exit', function() {
			resolve();
		});
		child.kill('SIGTERM');
		setTimeout(function() {
			if (child.exitCode === null) child.kill('SIGKILL');
		}, 2000).unref();
	});
}

async function waitForHealth(base, child) {
	var deadline = Date.now() + 20000;
	var lastError = 'no response';
	while (Date.now() < deadline) {
		if (child && child.exitCode !== null) {
			throw new Error('server exited ' + child.exitCode + '\n' + child.logs());
		}
		try {
			var health = await fetchText(base + '/healthz');
			if (health.status === 200 && health.body.trim() === 'ok') return;
			lastError = 'status ' + health.status + ' body ' + health.body;
		} catch (err) {
			lastError = err.message;
		}
		await delay(100);
	}
	var extra = child ? '\n' + child.logs() : '';
	throw new Error('healthz not ready: ' + lastError + extra);
}

async function expectRejectedUpgrade(base) {
	var url = wsUrl(base, '/nope');
	await new Promise(function(resolve, reject) {
		var ws = new WebSocket(url);
		var settled = false;
		function finish(err) {
			if (settled) return;
			settled = true;
			if (err) reject(err);
			else resolve();
		}
		ws.on('open', function() {
			ws.close();
			finish(new Error('websocket path /nope accepted a connection'));
		});
		ws.on('error', function() {
			finish();
		});
		ws.on('close', function() {
			finish();
		});
		setTimeout(function() {
			finish(new Error('timed out waiting for /nope to be rejected'));
		}, 3000);
	});
}

async function play(base) {
	await waitForHealth(base, null);

	var index = await fetchText(base + '/');
	assert(index.status === 200, 'GET / status ' + index.status);
	assert(index.body.indexOf('World War Paint') !== -1, 'index missing title');
	assert(index.body.indexOf('between-matches-ad') !== -1, 'index missing ad slot');
	assert(index.body.indexOf('externalip') === -1, 'index still references externalip');

	var utility = await fetchText(base + '/js/utility.js');
	assert(utility.status === 200, 'utility.js not served');
	assert(utility.body.indexOf('wss:') !== -1, 'client does not derive wss URLs');
	assert(utility.body.indexOf('sameOriginWebSocket') !== -1, 'sameOriginWebSocket missing');

	var roomJs = await fetchText(base + '/js/roomServer.js');
	assert(roomJs.body.indexOf("sameOriginWebSocket('/lobby')") !== -1, 'lobby client is not same-origin /lobby');
	assert(roomJs.body.indexOf('8181') === -1, 'lobby client still has port 8181');
	assert(roomJs.body.indexOf('externalip') === -1, 'lobby client still calls /externalip');

	var gameJs = await fetchText(base + '/js/gameServer.js');
	assert(gameJs.body.indexOf("sameOriginWebSocket('/game')") !== -1, 'game client is not same-origin /game');
	assert(gameJs.body.indexOf('8081') === -1, 'game client still has port 8081');

	await expectRejectedUpgrade(base);

	var ada = await connect(wsUrl(base, '/lobby'));
	var grace = await connect(wsUrl(base, '/lobby'));

	await waitFor(ada, function(message) {
		return message.event === 'setMutliPlayersData' && Array.isArray(message.players);
	}, 3000, 'Ada lobby roster');
	await waitFor(grace, function(message) {
		return message.event === 'setMutliPlayersData' && Array.isArray(message.players);
	}, 3000, 'Grace lobby roster');

	ada.ws.send(JSON.stringify({
		event: 'setPlayerData',
		name: 'PlaytestAda',
		clr: '#4186EF',
		type: 'Commander',
		ready: true
	}));
	grace.ws.send(JSON.stringify({
		event: 'setPlayerData',
		name: 'PlaytestGrace',
		clr: '#EB4D4D',
		type: 'Champion',
		ready: true
	}));

	await waitFor(ada, function(message) {
		return message.event === 'setPlayerData' && message.player && message.player.name === 'PlaytestGrace';
	}, 3000, 'Ada to see Grace');
	await waitFor(grace, function(message) {
		return message.event === 'setPlayerData' && message.player && message.player.name === 'PlaytestAda';
	}, 3000, 'Grace to see Ada');

	var adaGame = await connect(wsUrl(base, '/game'));
	var graceGame = await connect(wsUrl(base, '/game'));

	adaGame.ws.send(JSON.stringify({
		event: 'initsyncClient',
		playerType: 'champion',
		playerID: null,
		playerClr: null,
		playerClrName: null
	}));
	graceGame.ws.send(JSON.stringify({
		event: 'initsyncClient',
		playerType: 'champion',
		playerID: null,
		playerClr: null,
		playerClrName: null
	}));

	var adaInit = await waitFor(adaGame, function(message) {
		return message.event === 'initsyncServer';
	}, 5000, 'Ada initsync');
	var graceInit = await waitFor(graceGame, function(message) {
		return message.event === 'initsyncServer';
	}, 5000, 'Grace initsync');

	assert(adaInit.playerID && graceInit.playerID && adaInit.playerID !== graceInit.playerID, 'players did not get distinct ids');
	assert(Array.isArray(adaInit.players) && adaInit.players.length >= 2, 'Ada joined a match with fewer than 2 players');
	assert(Array.isArray(graceInit.players) && graceInit.players.length >= 2, 'Grace joined a match with fewer than 2 players');
	assert(adaInit.terrainMap, 'match did not send a terrain map');

	await waitFor(adaGame, function(message) {
		return message.event === 'syncMoney' && message.amt === 100;
	}, 3000, 'Ada starting money');
	await waitFor(graceGame, function(message) {
		return message.event === 'syncMoney' && message.amt === 100;
	}, 3000, 'Grace starting money');

	adaGame.ws.send(JSON.stringify({
		event: 'new tower',
		x: 1024,
		y: 1024,
		type: 'sprinklerTower',
		owner: adaInit.playerID
	}));
	graceGame.ws.send(JSON.stringify({
		event: 'new tower',
		x: 1100,
		y: 1024,
		type: 'sprinklerTower',
		owner: graceInit.playerID
	}));

	var adaTower = await waitFor(graceGame, function(message) {
		return message.event === 'sync-addUnit' && message.unit && message.unit.ownerId === adaInit.playerID && message.unit.type === 'sprinklerTower';
	}, 3000, "Grace to see Ada's tower");
	var graceTower = await waitFor(adaGame, function(message) {
		return message.event === 'sync-addUnit' && message.unit && message.unit.ownerId === graceInit.playerID && message.unit.type === 'sprinklerTower';
	}, 3000, "Ada to see Grace's tower");

	await waitFor(adaGame, function(message) {
		return hasSprinkle(message, adaTower.unit.id);
	}, 4000, "Ada's sprinkler to paint");
	await waitFor(graceGame, function(message) {
		return hasSprinkle(message, graceTower.unit.id);
	}, 4000, "Grace's sprinkler to paint");

	await closeSocket(ada);
	await closeSocket(grace);
	await closeSocket(adaGame);
	await closeSocket(graceGame);
}

async function main() {
	var base = process.env.PLAYTEST_URL;
	var child = null;
	if (!base) {
		var port = await freePort();
		base = 'http://127.0.0.1:' + port;
		child = spawnServer(port);
		try {
			await waitForHealth(base, child);
		} catch (err) {
			await stopChild(child);
			throw err;
		}
	}

	try {
		await play(base);
	} finally {
		await stopChild(child);
	}

	if (failures.length) {
		failures.forEach(function(message) {
			console.error('FAIL: ' + message);
		});
		process.exit(1);
	}
	console.log('playtest ok: two clients lobbied, started, and played at ' + base);
}

main().catch(function(err) {
	console.error(err && err.stack ? err.stack : err);
	process.exit(1);
});
