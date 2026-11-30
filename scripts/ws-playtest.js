"use strict";

// Two headless clients lobby, start a match, and place towers on one origin.
// PLAYTEST_URL=http://host:port talks to a server that is already running.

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
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function freePort() {
    return new Promise(function (resolve, reject) {
        var probe = http.createServer();
        probe.once('error', reject);
        probe.listen(0, '127.0.0.1', function () {
            var port = probe.address().port;
            probe.close(function () { resolve(port); });
        });
    });
}

function fetchText(url) {
    return fetch(url).then(function (res) {
        return res.text().then(function (body) {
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
    return new Promise(function (resolve, reject) {
        var ws = new WebSocket(url);
        var messages = [];
        var opened = false;
        ws.on('message', function (data) {
            try {
                messages.push(JSON.parse(data.toString()));
            } catch (err) {
                fail('non-JSON message on ' + url + ': ' + err.message);
            }
        });
        ws.on('open', function () {
            opened = true;
            resolve({ ws: ws, messages: messages, url: url });
        });
        ws.on('error', function (err) {
            if (!opened) reject(new Error(url + ' failed: ' + err.message));
        });
    });
}

function waitFor(client, predicate, timeoutMs, label) {
    var deadline = Date.now() + timeoutMs;
    return new Promise(function (resolve, reject) {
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
    return new Promise(function (resolve) {
        if (client.ws.readyState === WebSocket.CLOSED) {
            resolve();
            return;
        }
        client.ws.once('close', function () { resolve(); });
        client.ws.close();
        setTimeout(resolve, 500);
    });
}

function hasSprinkle(message, unitId) {
    if (!message || message.event !== 'scheduleEvents' || !Array.isArray(message.schedule)) return false;
    return message.schedule.some(function (bucket) {
        return Array.isArray(bucket) && bucket.some(function (event) {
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
    child.stdout.on('data', function (chunk) { logs += chunk.toString(); });
    child.stderr.on('data', function (chunk) { logs += chunk.toString(); });
    child.logs = function () { return logs; };
    return child;
}

function stopChild(child) {
    if (!child || child.exitCode !== null || child.signalCode) return Promise.resolve();
    return new Promise(function (resolve) {
        child.once('exit', function () { resolve(); });
        child.kill('SIGTERM');
        setTimeout(function () {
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
    throw new Error('healthz not ready: ' + lastError + (child ? '\n' + child.logs() : ''));
}

async function play(base) {
    var index = await fetchText(base + '/');
    assert(index.status === 200, 'GET / status ' + index.status);
    assert(index.body.indexOf('between-matches-ad') !== -1, 'index missing ad slot');
    assert(index.body.indexOf('externalip') === -1, 'index still references externalip');

    var utility = await fetchText(base + '/js/utility.js');
    assert(utility.body.indexOf('wss:') !== -1, 'client does not derive wss URLs');
    var lobbyJs = await fetchText(base + '/js/lobby.js');
    assert(lobbyJs.body.indexOf("sameOriginWebSocket('/lobby')") !== -1, 'lobby client is not same-origin /lobby');
    assert(lobbyJs.body.indexOf('8181') === -1, 'lobby client still has port 8181');
    assert(lobbyJs.body.indexOf('externalip') === -1, 'lobby client still calls /externalip');
    var gameJs = await fetchText(base + '/js/gameServer.js');
    assert(gameJs.body.indexOf("sameOriginWebSocket('/game')") !== -1, 'game client is not same-origin /game');
    assert(gameJs.body.indexOf('8081') === -1, 'game client still has port 8081');

    var ada = await connect(wsUrl(base, '/lobby'));
    var grace = await connect(wsUrl(base, '/lobby'));
    var adaWelcome = await waitFor(ada, function (message) {
        return message.event === 'welcome' && message.you && message.you.id;
    }, 3000, 'Ada welcome');
    var graceWelcome = await waitFor(grace, function (message) {
        return message.event === 'welcome' && message.you && message.you.id;
    }, 3000, 'Grace welcome');
    assert(adaWelcome.you.host === true, 'first player is not the host');

    ada.ws.send(JSON.stringify({ event: 'setProfile', name: 'PlaytestAda', clrName: adaWelcome.you.clrName }));
    grace.ws.send(JSON.stringify({ event: 'setProfile', name: 'PlaytestGrace', clrName: graceWelcome.you.clrName }));
    await waitFor(ada, function (message) {
        return message.event === 'roster' && message.players && message.players.some(function (player) {
            return player.name === 'PlaytestGrace';
        });
    }, 3000, 'Ada to see Grace');

    ada.ws.send(JSON.stringify({ event: 'startMatch' }));
    var started = await waitFor(ada, function (message) {
        return message.event === 'startMatch' && message.matchId;
    }, 5000, 'match start');
    await waitFor(grace, function (message) {
        return message.event === 'startMatch' && message.matchId === started.matchId;
    }, 3000, 'Grace match start');

    var adaSlot = started.players.find(function (player) { return player.id === adaWelcome.you.id; });
    var graceSlot = started.players.find(function (player) { return player.id === graceWelcome.you.id; });
    assert(adaSlot && adaSlot.spawn && graceSlot && graceSlot.spawn, 'match roster missing spawns');
    assert(started.players.length === 2, 'two players should not gain a practice bot');
    assert(!started.players.some(function (player) { return player.bot; }), 'practice bot joined a two-player match');

    var adaGame = await connect(wsUrl(base, '/game'));
    var graceGame = await connect(wsUrl(base, '/game'));
    function join(client, id) {
        client.ws.send(JSON.stringify({
            event: 'initsyncClient',
            playerID: id,
            playerName: id === adaWelcome.you.id ? 'PlaytestAda' : 'PlaytestGrace',
            playerClrName: id === adaWelcome.you.id ? adaSlot.clrName : graceSlot.clrName
        }));
    }
    join(adaGame, adaWelcome.you.id);
    join(graceGame, graceWelcome.you.id);

    await waitFor(adaGame, function (message) { return message.event === 'initsyncServer'; }, 5000, 'Ada initsync');
    await waitFor(graceGame, function (message) { return message.event === 'initsyncServer'; }, 5000, 'Grace initsync');
    await waitFor(adaGame, function (message) {
        return message.event === 'syncMoney' && typeof message.amt === 'number' && message.amt >= 45;
    }, 3000, 'Ada money');

    adaGame.ws.send(JSON.stringify({
        event: 'new tower',
        x: adaSlot.spawn.x,
        y: adaSlot.spawn.y,
        type: 'sprinklerTower',
        owner: adaWelcome.you.id
    }));
    graceGame.ws.send(JSON.stringify({
        event: 'new tower',
        x: graceSlot.spawn.x,
        y: graceSlot.spawn.y,
        type: 'sprinklerTower',
        owner: graceWelcome.you.id
    }));

    var rejected = adaGame.messages.concat(graceGame.messages).find(function (message) {
        return message.event === 'actionRejected';
    });
    var adaTower = await waitFor(graceGame, function (message) {
        return message.event === 'sync-addUnit' && message.unit && message.unit.ownerId === adaWelcome.you.id;
    }, 3000, "Grace to see Ada's tower");
    var graceTower = await waitFor(adaGame, function (message) {
        return message.event === 'sync-addUnit' && message.unit && message.unit.ownerId === graceWelcome.you.id;
    }, 3000, "Ada to see Grace's tower");
    rejected = adaGame.messages.concat(graceGame.messages).find(function (message) {
        return message.event === 'actionRejected';
    });
    assert(!rejected, 'tower rejected: ' + (rejected && rejected.message));

    await waitFor(adaGame, function (message) {
        return hasSprinkle(message, adaTower.unit.id);
    }, 4000, "Ada's sprinkler to paint");
    await waitFor(graceGame, function (message) {
        return hasSprinkle(message, graceTower.unit.id);
    }, 4000, "Grace's sprinkler to paint");

    await closeSocket(ada);
    await closeSocket(grace);
    await closeSocket(adaGame);
    await closeSocket(graceGame);

    var solo = await connect(wsUrl(base, '/lobby'));
    var soloWelcome = await waitFor(solo, function (message) {
        return message.event === 'welcome' && message.you && message.you.id;
    }, 3000, 'solo welcome');
    solo.ws.send(JSON.stringify({ event: 'startMatch' }));
    var soloStart = await waitFor(solo, function (message) {
        return message.event === 'startMatch' && message.matchId;
    }, 5000, 'solo match start');
    assert(soloStart.players.length === 2, 'a one-player match should include a practice bot');
    var bot = soloStart.players.find(function (player) { return player.bot; });
    var human = soloStart.players.find(function (player) { return player.id === soloWelcome.you.id; });
    assert(bot && bot.name === 'Practice Bot', 'practice bot missing from the solo roster');
    assert(human && human.spawn, 'solo player missing a spawn');
    assert(bot.clrName !== human.clrName, 'practice bot took the player color');

    var soloGame = await connect(wsUrl(base, '/game'));
    soloGame.ws.send(JSON.stringify({
        event: 'initsyncClient',
        playerID: human.id,
        playerName: human.name,
        playerClrName: human.clrName
    }));
    var soloInit = await waitFor(soloGame, function (message) {
        return message.event === 'initsyncServer';
    }, 5000, 'solo initsync');
    assert((soloInit.players || []).some(function (player) { return player.id === bot.id; }), 'init sync missing the practice bot');
    var botTower = await waitFor(soloGame, function (message) {
        return message.event === 'sync-addUnit' && message.unit && message.unit.ownerId === bot.id;
    }, 8000, 'practice bot tower');
    assert(botTower.unit.type === 'sprinklerTower', 'practice bot built ' + (botTower.unit && botTower.unit.type));
    await closeSocket(solo);
    await closeSocket(soloGame);
}

async function main() {
    var base = process.env.PLAYTEST_URL;
    var child = null;
    if (!base) {
        var port = await freePort();
        base = 'http://127.0.0.1:' + port;
        child = spawnServer(port);
    }
    try {
        await waitForHealth(base, child);
        await play(base);
    } catch (err) {
        if (child) console.error(child.logs());
        throw err;
    } finally {
        await stopChild(child);
    }
    if (failures.length) {
        failures.forEach(function (message) { console.error('FAIL: ' + message); });
        process.exit(1);
    }
    console.log('ws playtest ok: two clients lobbied, started, and played at ' + base);
}

main().catch(function (err) {
    console.error(err && err.stack ? err.stack : err);
    process.exit(1);
});
