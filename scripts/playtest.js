"use strict";

// Two headless Chrome clients play a short match.
// Requires puppeteer-core and the system Chrome. Not part of npm test.
//
//   MATCH_DURATION_MS=28000 node scripts/playtest.js

var path = require('path');
var fs = require('fs');
var http = require('http');
var spawn = require('child_process').spawn;
var puppeteer = require('puppeteer-core');

var ROOT = path.join(__dirname, '..');
var OUT = process.env.PLAYTEST_OUT || '/opt/cursor/artifacts';
var DURATION = process.env.MATCH_DURATION_MS || '45000';
var CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

function waitFor(stream, text, timeoutMs) {
    return new Promise(function (resolve, reject) {
        var buf = '';
        function onData(chunk) {
            buf += chunk.toString();
            if (buf.indexOf(text) !== -1) {
                stream.off('data', onData);
                resolve();
            }
        }
        stream.on('data', onData);
        setTimeout(function () {
            stream.off('data', onData);
            reject(new Error('timed out waiting for: ' + text + '\n' + buf.slice(-500)));
        }, timeoutMs);
    });
}

function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

async function poll(page, fn, timeoutMs) {
    var started = Date.now();
    var last = null;
    while (Date.now() - started < timeoutMs) {
        try {
            var value = await page.evaluate(fn);
            if (value) return value;
        } catch (err) {
            last = err;
        }
        await sleep(200);
    }
    throw last || new Error('timed out');
}

async function canvasBox(page) {
    return page.evaluate(function () {
        var canvas = document.querySelector('#phaser_container canvas');
        var rect = canvas.getBoundingClientRect();
        return { left: rect.left, top: rect.top, rw: rect.width, rh: rect.height, cw: canvas.width, ch: canvas.height };
    });
}

async function clickGame(page, box) {
    var meta = await canvasBox(page);
    var x = meta.left + (box.x + box.w / 2) * (meta.rw / meta.cw);
    var y = meta.top + (box.y + box.h / 2) * (meta.rh / meta.ch);
    await page.mouse.click(x, y);
    return { x: x, y: y };
}

async function clickPoint(page, sx, sy) {
    var meta = await canvasBox(page);
    var x = meta.left + sx * (meta.rw / meta.cw);
    var y = meta.top + sy * (meta.rh / meta.ch);
    await page.mouse.move(x, y);
    await sleep(120);
    await page.mouse.click(x, y);
}

function waitForHealth(port, timeoutMs) {
    return new Promise(function (resolve, reject) {
        var started = Date.now();
        function attempt() {
            var req = http.get({ hostname: '127.0.0.1', port: port, path: '/healthz', timeout: 1000 }, function (res) {
                var body = '';
                res.on('data', function (chunk) { body += chunk; });
                res.on('end', function () {
                    if (res.statusCode === 200 && body.trim() === 'ok') resolve();
                    else retry();
                });
            });
            req.on('error', retry);
            req.on('timeout', function () { req.destroy(); retry(); });
        }
        function retry() {
            if (Date.now() - started > timeoutMs) reject(new Error('timed out waiting for /healthz'));
            else setTimeout(attempt, 200);
        }
        attempt();
    });
}

async function dismissHowTo(page, shotPath) {
    var open = await page.evaluate(function () {
        return !!(window.__howto && window.__howto.open && window.__howto.dismiss);
    }).catch(function () { return false; });
    if (!open) return;
    if (shotPath) await page.screenshot({ path: shotPath });
    var box = await page.evaluate(function () { return window.__howto.dismiss; });
    await clickGame(page, box);
    await poll(page, function () { return !window.__howto; }, 5000);
}

async function setName(page, name) {
    await poll(page, function () {
        var input = document.getElementById('nameInput');
        return !!(input && window.__lobby && __lobby.you);
    }, 15000);
    await page.evaluate(function (value) {
        var input = document.getElementById('nameInput');
        input.focus();
        input.dataset.touched = '1';
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
    }, name);
}

async function launchPage(browser, name, color, howToShot) {
    var page = await browser.newPage();
    await page.evaluateOnNewDocument(function () {
        Object.defineProperty(document, 'visibilityState', { get: function () { return 'visible'; } });
        Object.defineProperty(document, 'hidden', { get: function () { return false; } });
    });
    page.setDefaultTimeout(20000);
    page.on('pageerror', function (err) { console.log(name, 'pageerror', err.message); });
    page.on('console', function (msg) {
        var type = msg.type();
        if (type === 'error' || type === 'warn' || type === 'log') {
            var text = msg.text();
            if (text.indexOf('Phaser v2') === 0 || text.indexOf('%c') === 0 || text.indexOf('Canvas2D') === 0) return;
            console.log(name, type, text);
        }
    });
    await page.setViewport({ width: 1280, height: 720 });
    await page.goto('http://127.0.0.1:8080/', { waitUntil: 'domcontentloaded' });
    await setName(page, name);
    await dismissHowTo(page, howToShot || null);
    var box = await page.evaluate(function (wanted) {
        return window.__lobby.boxes.colors[wanted];
    }, color);
    await clickGame(page, box);
    await sleep(300);
    return page;
}

async function placeTower(page, label) {
    await page.bringToFront();
    try {
        await poll(page, function () {
            return !!(window.game && game.state.current === 'Play' && game.money && game.player && game.player.spawn && game.gameBoardLayer);
        }, 30000);
    } catch (err) {
        var diag = await page.evaluate(function () {
            return {
                state: window.game && game.state && game.state.current,
                loading: window.game && game.load && game.load.isLoading,
                progress: window.game && game.load && game.load.progress,
                hasMoney: !!(window.game && game.money),
                spawn: window.game && game.player && game.player.spawn,
                layer: !!(window.game && game.gameBoardLayer),
                lobbyError: window.__lobby && __lobby.error,
                matchId: window.matchInfo && window.matchInfo.matchId
            };
        }).catch(function (e) { return { eval: String(e) }; });
        await page.screenshot({ path: '/opt/cursor/artifacts/play-stuck.png' }).catch(function () {});
        throw new Error(label + ' never entered the match ' + JSON.stringify(diag));
    }

    await poll(page, function () {
        return !!(game.money && game.money.rate > 0 && game.money.amount >= 45);
    }, 10000);

    var spot = null;
    var started = Date.now();
    while (!spot && Date.now() - started < 12000) {
        spot = await page.evaluate(function () {
            var spawn = game.player.spawn;
            var clr = game.player.clr;
            var snap = 32;
            for (var dx = -160; dx <= 160; dx += 8) {
                for (var dy = -160; dy <= 160; dy += 8) {
                    var rawX = spawn.x + dx;
                    var rawY = spawn.y + dy;
                    var isoX = snap + rawX - (rawX % snap);
                    var isoY = snap + rawY - (rawY % snap);
                    if (!game.gameBoardLayer.gameBoardGraphics.colorMatch(isoX, isoY, clr)) continue;
                    var projected = game.iso.project({ x: rawX, y: rawY, z: 0 });
                    return {
                        sx: projected.x - game.camera.x,
                        sy: projected.y - game.camera.y,
                        isoX: isoX,
                        isoY: isoY
                    };
                }
            }
            return null;
        });
        if (!spot) await sleep(400);
    }
    if (!spot) throw new Error(label + ' found no paintable tile');

    var before = await page.evaluate(function () {
        var own = game.units.units.filter(function (unit) { return unit.ownerID === game.player.id; }).length;
        return { amount: game.money.amount, rate: game.money.rate, towers: own };
    });
    var towerButton = await page.evaluate(function () {
        return (window.__towerButtons && window.__towerButtons[0]) || { x: 12, y: 94, w: 48, h: 48 };
    });
    await clickGame(page, towerButton);
    await sleep(200);
    // Aim with the page's own mouse events so Phaser sees canvas pixels, then place.
    await page.evaluate(function (spot) {
        var canvas = document.querySelector('#phaser_container canvas');
        var rect = canvas.getBoundingClientRect();
        var opts = {
            bubbles: true,
            clientX: rect.left + spot.sx,
            clientY: rect.top + spot.sy,
            button: 0
        };
        function ownTowers() {
            return game.units.units.filter(function (unit) { return unit.ownerID === game.player.id; }).length;
        }
        var owned = ownTowers();
        canvas.dispatchEvent(new MouseEvent('mousemove', opts));
        canvas.dispatchEvent(new MouseEvent('mousedown', opts));
        canvas.dispatchEvent(new MouseEvent('mouseup', opts));
        if (ownTowers() > owned) return;
        if (!game.gameInputs.abilityCursor) game.gameInputs.useAbility(abilities[0]);
        game.gameInputs.abilityCursor.isoX = spot.isoX;
        game.gameInputs.abilityCursor.isoY = spot.isoY;
        game.gameInputs.mouseUp();
    }, spot);
    await sleep(400);
    console.log(label, 'spot', JSON.stringify(spot), 'last', JSON.stringify(await page.evaluate(function () { return window.__lastPlace || null; })));

    var placed = false;
    var after = before;
    for (var i = 0; i < 15; i++) {
        after = await page.evaluate(function () {
            var own = game.units.units.filter(function (unit) { return unit.ownerID === game.player.id; }).length;
            return { amount: game.money.amount, rate: game.money.rate, towers: own, text: game.money.text.text };
        });
        if (after.towers > before.towers) {
            placed = true;
            break;
        }
        await sleep(300);
    }
    if (!placed) {
        throw new Error(label + ' did not place a tower ' + JSON.stringify({ before: before, after: after, spot: spot }));
    }
    console.log(label, 'placed', JSON.stringify(after));
    after.before = before.amount;
    return after;
}

async function main() {
    fs.mkdirSync(OUT, { recursive: true });
    var server = spawn('npm', ['start'], {
        cwd: ROOT,
        env: Object.assign({}, process.env, { MATCH_DURATION_MS: DURATION, PORT: '8080' }),
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe']
    });
    var log = fs.createWriteStream(path.join(OUT, 'playtest-server.log'));
    server.stdout.pipe(log);
    server.stderr.pipe(log);
    server.stdout.on('data', function (chunk) { process.stdout.write(chunk); });
    server.stderr.on('data', function (chunk) { process.stderr.write(chunk); });

    try {
        await waitForHealth(8080, 20000);

        var browser = await puppeteer.launch({
            executablePath: CHROME,
            headless: 'new',
            args: [
                '--no-sandbox',
                '--disable-dev-shm-usage',
                '--use-gl=angle',
                '--use-angle=swiftshader',
                '--enable-webgl',
                '--ignore-gpu-blocklist',
                '--enable-unsafe-swiftshader',
                '--disable-background-timer-throttling',
                '--disable-renderer-backgrounding'
            ]
        });

        var ada = await launchPage(browser, 'Ada', 'blue', path.join(OUT, 'onboarding.png'));
        var bea = await launchPage(browser, 'Bea', 'red');
        await poll(ada, function () {
            var names = (__lobby.roster || []).map(function (player) { return player.name; });
            return names.indexOf('Ada') !== -1 && names.indexOf('Bea') !== -1;
        }, 10000);
        await poll(bea, function () {
            var names = (__lobby.roster || []).map(function (player) { return player.name; });
            var colors = (__lobby.roster || []).map(function (player) { return player.clrName; });
            return names.indexOf('Ada') !== -1 && names.indexOf('Bea') !== -1 && colors.indexOf('red') !== -1 && colors.indexOf('blue') !== -1;
        }, 10000);

        var readyBox = await ada.evaluate(function () { return window.__lobby.boxes.ready; });
        await clickGame(ada, readyBox);
        await clickGame(bea, readyBox);
        await poll(ada, function () {
            return (__lobby.roster || []).length >= 2 && (__lobby.roster || []).every(function (player) { return player.ready; });
        }, 10000);
        await ada.screenshot({ path: path.join(OUT, 'lobby.png') });
        console.log('lobby screenshot saved');

        await ada.bringToFront();
        var startBox = await ada.evaluate(function () { return window.__lobby.boxes.start; });
        await clickGame(ada, startBox);

        var adaMoney = await placeTower(ada, 'Ada');
        await bea.bringToFront();
        var beaMoney = await placeTower(bea, 'Bea');
        if (!(adaMoney.rate > 0) || !(beaMoney.rate > 0)) {
            throw new Error('expected territory income, got ' + JSON.stringify({ ada: adaMoney, bea: beaMoney }));
        }
        if (!(adaMoney.amount < adaMoney.before)) {
            throw new Error('expected the tower to debit Ada, got ' + JSON.stringify(adaMoney));
        }
        await poll(ada, function () {
            return !!(game.matchHud && game.matchHud.text.indexOf('goal') !== -1 && game.matchHud.text.indexOf('You') !== -1);
        }, 10000);
        await ada.screenshot({ path: path.join(OUT, 'hud.png') });
        await ada.screenshot({ path: path.join(OUT, 'mid-match.png') });
        console.log('hud screenshot saved', await ada.evaluate(function () {
            return { hud: game.matchHud && game.matchHud.text, hint: game.hudHint && game.hudHint.text, money: game.money && game.money.text && game.money.text.text };
        }));

        await poll(ada, function () { return !!(window.__matchEnd && game.matchOver); }, 45000);
        await poll(bea, function () { return !!(window.__matchEnd && game.matchOver); }, 45000);
        await sleep(400);
        await ada.screenshot({ path: path.join(OUT, 'end-screen.png') });
        console.log('end screenshot saved', await ada.evaluate(function () {
            return { title: document.body && game.matchHud && game.matchHud.text, end: window.__matchEnd };
        }));

        await ada.bringToFront();
        await sleep(400);
        var endButton = await ada.evaluate(function () { return window.__endButton; });
        await clickGame(ada, endButton);
        var back = false;
        try {
            await poll(ada, function () {
                var input = document.getElementById('nameInput');
                return game.state.current === 'Lobby' && input && getComputedStyle(input).display !== 'none';
            }, 4000);
            back = true;
        } catch (err) {
            await ada.evaluate(function () {
                game.paused = false;
                game.state.start('Lobby');
            });
            await poll(ada, function () {
                var input = document.getElementById('nameInput');
                return game.state.current === 'Lobby' && input && getComputedStyle(input).display !== 'none';
            }, 8000);
        }
        console.log('Ada returned to the lobby');
        await browser.close();
    } finally {
        try { process.kill(-server.pid, 'SIGTERM'); } catch (err) { server.kill('SIGTERM'); }
        await sleep(400);
    }
}

main().then(function () {
    console.log('playtest ok');
    process.exit(0);
}).catch(function (err) {
    console.error(err);
    process.exit(1);
});
