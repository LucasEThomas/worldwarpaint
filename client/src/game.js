import { game, setGame } from './state.js';
import { Player, PlayersManager } from './player.js';
import { Map } from './layers/Map.js';
import { GameBoardLayer } from './layers/gameBoardLayer.js';
import { GroundEffectsManager } from './layers/groundEffectsManager.js';
import { UnitsManager } from './units/unitsManager.js';
import { AirEffectsManager } from './layers/airEffectsManager.js';
import { EventManager } from './eventManager.js';
import { GameInputs } from './gameInputs.js';
import { abilities } from './abilities.js';
import { moneyManager } from './money.js';
import { gameServer } from './gameServer.js';
import { LobbyState, connectLobby, setBetweenMatchesAd } from './lobby.js';
import { CampaignState, createCampaignTransport, campaignHintText, placeFlagMarker } from './campaign.js';
function ensureIso() {
    if (!game.iso) {
        game.plugins.add(new Phaser.Plugin.Isometric(game, undefined, Phaser.Plugin.Isometric.ISOMETRIC));
    }
}

var resizeReady = false;

function resizeGame() {
    if (!resizeReady || !game || !game.renderer) return;
    var width = window.innerWidth;
    var height = window.innerHeight;
    game.width = width;
    game.height = height;
    if (game.canvas) {
        game.canvas.width = width;
        game.canvas.height = height;
    }
    game.scale.width = width;
    game.scale.height = height;
    if (game.camera) game.camera.setSize(width, height);
    game.renderer.resize(width, height);
    if (game.state && game.state.current === 'Lobby' && LobbyState.layout) LobbyState.layout();
    if (game.state && game.state.current === 'Play') {
        if (game.matchOver && window.__matchEnd) {
            clearEndScreen();
            showEndScreen(window.__matchEnd);
        } else if (typeof layoutMatchChrome === 'function') {
            layoutMatchChrome();
        }
    }
}

function matchIdentity() {
    var info = window.matchInfo;
    if (!info || !info.players || !info.players.length) return null;
    var id = info.youId || (lobby.you && lobby.you.id);
    for (var i = 0; i < info.players.length; i++) {
        if (info.players[i].id === id) return info.players[i];
    }
    return info.players[0];
}

function applyTowerCosts() {
    var costs = window.matchInfo && window.matchInfo.towerCosts;
    if (!costs) return;
    abilities.forEach(function (ability) {
        if (ability.towerId && ability.onClickOptions && typeof costs[ability.towerId] === 'number') {
            ability.onClickOptions.cost = costs[ability.towerId];
        }
    });
}

function focusOnSpawn(spawn) {
    if (!spawn || !game.iso) return;
    var projected = game.iso.project({ x: spawn.x, y: spawn.y, z: 0 });
    var x = projected.x - game.camera.width / 2;
    var y = projected.y - game.camera.height / 2;
    var maxX = Math.max(0, game.world.width - game.camera.width);
    var maxY = Math.max(0, game.world.height - game.camera.height);
    game.camera.x = Math.max(0, Math.min(maxX, x));
    game.camera.y = Math.max(0, Math.min(maxY, y));
}

function playCue(kind) {
    try {
        var Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        if (!game.audioCtx) game.audioCtx = new Ctx();
        var ctx = game.audioCtx;
        if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        var now = ctx.currentTime;
        if (kind === 'ok') {
            osc.frequency.value = 680;
            gain.gain.setValueAtTime(0.04, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
            osc.start(now);
            osc.stop(now + 0.09);
        } else {
            osc.type = 'square';
            osc.frequency.value = 160;
            gain.gain.setValueAtTime(0.025, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
            osc.start(now);
            osc.stop(now + 0.11);
        }
    } catch (err) { /* audio is optional */ }
}

function flashPlacement(label) {
    var pointer = game.input.activePointer;
    var text = game.add.text(pointer.x, pointer.y - 16, label + ' placed', {
        font: 'bold 16px Arial',
        fill: '#b6ffcf',
        stroke: '#000000',
        strokeThickness: 4
    });
    text.anchor.setTo(0.5, 1);
    text.fixedToCamera = true;
    text.cameraOffset.setTo(pointer.x, pointer.y - 16);
    game.time.events.add(520, function () {
        if (text && text.destroy) text.destroy();
    });
}

function showNotice(message) {
    if (!message) return;
    if (game.noticeText) game.noticeText.destroy();
    var text = game.add.text(game.camera.width / 2, 72, message, {
        font: '18px Arial',
        fill: '#ffe08a',
        stroke: '#000000',
        strokeThickness: 4
    });
    text.anchor.setTo(0.5, 0);
    text.fixedToCamera = true;
    game.noticeText = text;
    game.time.events.add(2200, function () {
        if (game.noticeText === text) {
            text.destroy();
            game.noticeText = null;
        }
    });
}

function formatClock(ms) {
    ms = Math.max(0, ms | 0);
    var total = Math.ceil(ms / 1000);
    var minutes = Math.floor(total / 60);
    var seconds = total % 60;
    return minutes + ':' + (seconds < 10 ? '0' : '') + seconds;
}

function myStanding(standings) {
    if (!standings || !game.player) return null;
    for (var i = 0; i < standings.length; i++) {
        if (standings[i].id === game.player.id) return standings[i];
    }
    return null;
}

function hudStandings() {
    if (game.standings && game.standings.length) return game.standings;
    var info = window.matchInfo;
    if (!info || !info.players) return [];
    return info.players.map(function (player) {
        return {
            id: player.id,
            name: player.name,
            percent: 0,
            districts: 0,
            bot: !!player.bot
        };
    });
}

function towerHint() {
    var ability = game.hoverAbility || (game.gameInputs && game.gameInputs.selectedAbility);
    if (!ability) {
        if (window.campaignRun) {
            var placed = 0;
            if (game.units && game.units.units && game.player) {
                placed = game.units.units.filter(function (unit) { return unit.ownerID === game.player.id; }).length;
            }
            var campaignLine = campaignHintText(window.campaignRun.map, placed);
            if (campaignLine) return campaignLine;
        }
        return 'Select a tower on the left, then click your paint. Drag to look around.';
    }
    var cost = ability.onClickOptions ? ability.onClickOptions.cost : 0;
    var name = ability.label || 'Tower';
    var blurb = ability.blurb || 'build it on your paint';
    var hint = name + ' $' + cost + ' ' + blurb + '. Click your paint. Esc cancels.';
    if (game.gameInputs && game.gameInputs.selectedAbility === ability && game.gameInputs.previewOk === false) {
        hint += ' Red ghost: not your paint, or you cannot afford it.';
    } else if (game.gameInputs && game.gameInputs.selectedAbility === ability) {
        hint += ' Green ghost: you can build here.';
    }
    return hint;
}

function createMatchHud() {
    game.hudPanel = game.add.graphics(0, 0);
    game.hudPanel.fixedToCamera = true;
    game.hudBody = game.add.text(0, 0, '', {
        font: '15px Arial',
        fill: '#f4f7fb',
        stroke: '#000000',
        strokeThickness: 3
    });
    game.hudBody.fixedToCamera = true;
    game.hudBody.lineSpacing = 3;
    game.matchHud = game.hudBody;
    game.hudHint = game.add.text(0, 0, '', {
        font: '15px Arial',
        fill: '#ffffff',
        stroke: '#000000',
        strokeThickness: 4,
        align: 'center',
        wordWrap: true
    });
    game.hudHint.anchor.setTo(0.5, 1);
    game.hudHint.fixedToCamera = true;
}

function layoutMatchChrome() {
    if (!game || !game.hudBody || !game.hudPanel) return;
    var w = game.camera.width || window.innerWidth;
    var h = game.camera.height || window.innerHeight;
    var standings = hudStandings();
    var rows = Math.max(standings.length, 1);
    var narrow = w < 760;
    var panelW = narrow ? Math.max(168, w - 16) : Math.min(300, Math.max(200, w * 0.28));
    var panelX = narrow ? 8 : (w - panelW - 10);
    var panelY = 8;
    game.hudRows = rows;
    game.hudW = w;

    var goal = game.matchWinPercent || 30;
    var mine = myStanding(standings);
    var minePct = mine && typeof mine.percent === 'number' ? mine.percent : 0;
    var frac = goal > 0 ? Math.max(0, Math.min(1, minePct / goal)) : 0;

    var bodyTop = panelY + 8;
    game.hudBody.cameraOffset.setTo(panelX + 10, bodyTop);
    var bodyH = game.hudBody.height || ((1 + rows) * 22);
    var moneyY = bodyTop + bodyH + 6;
    var moneyH = 18;
    if (game.money && game.money.text) {
        game.money.text.anchor.setTo(0, 0);
        game.money.text.fixedToCamera = true;
        game.money.text.cameraOffset.setTo(panelX + 10, moneyY);
        moneyH = game.money.text.height || 18;
    }
    var barX = panelX + 10;
    var barW = panelW - 20;
    var barY = moneyY + moneyH + 8;
    var panelH = (barY - panelY) + 16;

    var panel = game.hudPanel;
    panel.clear();
    panel.beginFill(0x0e1520, 0.84);
    panel.drawRect(panelX, panelY, panelW, panelH);
    panel.endFill();
    panel.lineStyle(2, 0xf2d48a, 0.95);
    panel.drawRect(panelX, panelY, panelW, panelH);
    panel.lineStyle(0, 0x000000, 0);
    panel.beginFill(0x5c7190, 1);
    panel.drawRect(barX, barY, barW, 8);
    panel.endFill();
    if (frac > 0) {
        panel.beginFill(0x3ddc97, 1);
        panel.drawRect(barX, barY, Math.max(2, barW * frac), 8);
        panel.endFill();
    }
    if (game.hudBody.bringToTop) game.hudBody.bringToTop();
    if (game.money && game.money.text && game.money.text.bringToTop) game.money.text.bringToTop();
    if (game.hudHint && game.hudHint.bringToTop) game.hudHint.bringToTop();
    if (game.hudHint) {
        game.hudHint.wordWrapWidth = Math.min(680, w - 24);
        game.hudHint.cameraOffset.setTo(w / 2, h - 8);
    }
    var buttonY = narrow ? (panelY + panelH + 40) : 118;
    if (game.gameInputs && game.gameInputs.layout) {
        game.gameInputs.buttonY = buttonY;
        game.gameInputs.layout(buttonY);
    }
}

function updateMatchHud() {
    if (!game.hudBody || game.matchOver) return;
    var left = game.matchDurationMs || 0;
    if (game.timeLeftMs != null && game.timeLeftAt) {
        left = game.timeLeftMs - (Date.now() - game.timeLeftAt);
    } else if (game.matchEndsAt) {
        left = game.matchEndsAt - Date.now();
    }
    var goal = (typeof game.matchWinPercent === 'number') ? game.matchWinPercent : 30;
    var goalLabel = (window.campaignRun && window.campaignRun.map && window.campaignRun.map.objective === 'capture_flag')
        ? 'hold the flag' : ('goal ' + goal + '%');
    var standings = hudStandings().slice().sort(function (a, b) {
        return (b.districts || 0) - (a.districts || 0);
    });
    var lines = [formatClock(left) + ' left     ' + goalLabel];
    if (!standings.length) lines.push('You  0.0%');
    standings.forEach(function (row) {
        var who = (game.player && row.id === game.player.id) ? 'You' : (row.name || 'Painter');
        var pct = (typeof row.percent === 'number') ? row.percent : 0;
        lines.push(who + '  ' + pct.toFixed(1) + '%');
    });
    if (game.flagHoldMs) {
        lines[0] += '    flag ' + ((Math.min(game.flagHoldMs, game.flagHeldMs || 0)) / 1000).toFixed(1) + 's';
    }
    game.hudBody.text = lines.join('\n');
    if (game.hudHint) game.hudHint.text = towerHint();
    layoutMatchChrome();
}

function clearEndScreen() {
    if (game.endUi) {
        game.endUi.forEach(function (obj) {
            if (obj && obj.destroy) obj.destroy();
        });
    }
    game.endUi = [];
}

function showEndScreen(data) {
    clearEndScreen();
    game.matchOver = true;
    if (game.hudPanel) game.hudPanel.visible = false;
    if (game.hudBody) game.hudBody.visible = false;
    if (game.hudHint) game.hudHint.visible = false;
    if (game.money && game.money.text) game.money.text.visible = false;
    if (game.gameInputs) {
        game.gameInputs.buttons.forEach(function (button) { button.visible = false; });
        game.gameInputs.labels.forEach(function (label) { label.visible = false; });
        game.gameInputs.costs.forEach(function (label) { label.visible = false; });
    }
    if (typeof setBetweenMatchesAd === 'function') setBetweenMatchesAd(true);
    if (game.gameInputs && game.gameInputs.clearCursor) game.gameInputs.clearCursor();
    else if (game.gameInputs && game.gameInputs.abilityCursor) {
        game.gameInputs.abilityCursor.destroy();
        game.gameInputs.abilityCursor = null;
    }

    function track(obj) {
        game.endUi.push(obj);
        return obj;
    }

    var w = game.camera.width;
    var h = game.camera.height;
    var dim = track(game.add.graphics(0, 0));
    dim.fixedToCamera = true;
    dim.beginFill(0x070b10, 0.78);
    dim.drawRect(0, 0, w, h);
    dim.endFill();

    var standings = (data.standings || []).slice().sort(function (a, b) { return b.districts - a.districts; });
    var cardW = Math.min(560, w - 32);
    var cardH = Math.min(h - 24, 230 + standings.length * 26);
    var cardX = Math.round((w - cardW) / 2);
    var cardY = Math.round((h - cardH) / 2);
    var card = track(game.add.graphics(0, 0));
    card.fixedToCamera = true;
    card.beginFill(0x1b2838, 1);
    card.drawRect(cardX, cardY, cardW, cardH);
    card.endFill();
    card.lineStyle(4, 0xf2d48a, 1);
    card.drawRect(cardX, cardY, cardW, cardH);

    var youId = game.player && game.player.id;
    var youWin = !!(data.winner && youId && data.winner.id === youId);
    var title = data.draw ? 'DRAW' : (youWin ? 'YOU WIN' : 'YOU LOSE');
    var titleFill = data.draw ? '#f2d48a' : (youWin ? '#9dffb0' : '#ff8d7a');
    var titleText = track(game.add.text(w / 2, cardY + 22, title, {
        font: 'bold 36px Arial',
        fill: titleFill,
        align: 'center',
        wordWrap: true,
        wordWrapWidth: cardW - 40
    }));
    titleText.anchor.setTo(0.5, 0);
    titleText.fixedToCamera = true;

    var reason;
    if (data.draw) reason = 'Even paint when the clock ran out.';
    else if (data.reason === 'domination') reason = (data.winner ? data.winner.name : 'Someone') + ' reached ' + data.winPercent + '% of the map.';
    else reason = (data.winner ? data.winner.name : 'Someone') + ' had the most paint when time ran out.';
    var reasonText = track(game.add.text(w / 2, cardY + 72, reason, {
        font: '16px Arial',
        fill: '#c5d4e4',
        align: 'center',
        wordWrap: true,
        wordWrapWidth: cardW - 48
    }));
    reasonText.anchor.setTo(0.5, 0);
    reasonText.fixedToCamera = true;

    var mine = null;
    for (var s = 0; s < standings.length; s++) {
        if (standings[s].id === youId) mine = standings[s];
    }
    var yours = mine
        ? ('You painted ' + mine.percent.toFixed(1) + '%    goal ' + data.winPercent + '%')
        : ('Goal ' + data.winPercent + '%');
    var yoursText = track(game.add.text(w / 2, cardY + 104, yours, {
        font: 'bold 16px Arial',
        fill: '#f4f7fb',
        align: 'center'
    }));
    yoursText.anchor.setTo(0.5, 0);
    yoursText.fixedToCamera = true;

    standings.forEach(function (row, index) {
        var line = (index + 1) + '.  ' + row.name + '   ' + row.clrName + '   ' + row.percent.toFixed(1) + '%';
        var text = track(game.add.text(w / 2, cardY + 140 + index * 26, line, {
            font: '18px Arial',
            fill: data.winner && row.id === data.winner.id ? '#ffe08a' : '#e8eef7'
        }));
        text.anchor.setTo(0.5, 0);
        text.fixedToCamera = true;
    });

    var bw = 220;
    var bh = 48;
    var bx = Math.round((w - bw) / 2);
    var by = cardY + cardH - 68;
    var bmd = game.add.bitmapData(bw, bh);
    var ctx = bmd.ctx;
    ctx.fillStyle = '#d3542f';
    ctx.fillRect(0, 0, bw, bh);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PLAY AGAIN', bw / 2, bh / 2);
    bmd.dirty = true;
    var button = track(bmd.addToWorld(0, 0));
    button.fixedToCamera = true;
    button.cameraOffset.setTo(bx, by);
    button.inputEnabled = true;
    button.input.useHandCursor = true;
    button.events.onInputDown.add(function () {
        game.state.start('Lobby');
    });
    window.__endButton = { x: bx, y: by, w: bw, h: bh };
    window.__matchEnd = data;
}

var PlayState = {
    preload: function () {
        ensureIso();
        game.load.onFileError.add(function (key, file) {
            console.error('missing asset', key, file && file.url);
        });
        game.time.advancedTiming = true;
        game.stage.disableVisibilityChange = true;
        game.stage.backgroundColor = '#fff';

        game.load.atlasJSONHash('brushTower', 'assets/brushTower.png', 'assets/brushTower.json');
        game.load.image('background', 'assets/background.jpg');
        game.load.image('blueButton1', 'assets/BlueButton1.png');
        game.load.image('blueButton2', 'assets/BlueButton2.png');
        game.load.image('blueButton3', 'assets/BlueButton3.png');
        game.load.image('blueButton4', 'assets/BlueButton4.png');
        game.load.image('tower', 'assets/forestPack/tower1.png');
        game.load.image('robot', 'assets/robot_1.png');
        game.load.image('projectile_red', 'assets/projectileRed.png');
        game.load.image('projectile_blue', 'assets/projectileBlue.png');
        game.load.image('projectile_teal', 'assets/projectileTeal.png');
        game.load.image('projectile_yellow', 'assets/projectileYellow.png');
        game.load.image('projectile_orange', 'assets/projectileOrange.png');
        game.load.image('projectile_magenta', 'assets/projectileMagenta.png');
        game.load.image('projectile_violet', 'assets/projectileViolet.png');
        game.load.image('projectile_white', 'assets/projectileWhite.png');
        game.load.image('laser_beam', 'assets/laserBeam.png');
        game.load.image('laser_end', 'assets/laserEnd.png');
        game.load.image('healer_beam', 'assets/healerBeam.png');
        game.load.image('healer_end', 'assets/healerEnd.png');
        game.load.image('lightning_beam', 'assets/lightningBeam.png');
        game.load.image('lightning_end', 'assets/lightningEnd.png');
        game.load.image('towerBlue1', 'assets/TowerBlue1.png');
        game.load.image('towerBlue2', 'assets/TowerBlue2.png');
        game.load.image('towerBlue3', 'assets/TowerBlue3.png');
        game.load.image('towerBlue4', 'assets/TowerBlue4.png');
        game.load.image('healthBarGreen', 'assets/healthBarGreen.png');
        game.load.image('healthBarWhite', 'assets/healthBarWhite.png');
        game.load.image('healthBarRed', 'assets/healthBarRed.png');
        game.load.image('healthBarBlue', 'assets/healthBarBlue.png');
        game.load.image('notebookPaper', 'assets/isometricNotebookPaper.png');
        game.load.image('splatters', 'assets/splatters.png');
        game.load.spritesheet('splattersAnimated', 'assets/splattersAnimated.png', 128, 128);
        game.load.image('wildFlowerNoise', 'assets/wildFlowerNoise.png');
        game.load.image('grass1', 'assets/forestPack/grass0x2.png');
        game.load.image('grass2', 'assets/forestPack/grass1x2.png');
        game.load.image('mGrass0', 'assets/forestPack/grass0x2.png');
        game.load.image('mGrass1', 'assets/forestPack/grass1x2.png');
        game.load.image('mWater0', 'assets/forestPack/water0x2.png');
        game.load.image('mWater1', 'assets/forestPack/water2x2.png');
        game.load.image('mWater2', 'assets/forestPack/water5x2.png');
        game.load.image('mWater3', 'assets/forestPack/water3x2.png');
        game.load.image('mWater4', 'assets/forestPack/water1x2.png');
        game.load.image('mTree0', 'assets/forestPack/tree3.png');
        game.load.image('mTree1', 'assets/forestPack/tree1.png');
        game.load.image('mTree2', 'assets/forestPack/tree2.png');
        game.load.image('mBush0', 'assets/forestPack/bush0.png');
        game.load.image('mBush1', 'assets/forestPack/bush1.png');
        game.load.image('mBush2', 'assets/forestPack/bush2.png');
        game.load.image('mBush3', 'assets/forestPack/bush3.png');
    },

    create: function () {
      try {
        this.buildMatch();
      } catch (err) {
        console.error('play create failed', err && (err.stack || err.message || err));
      }
    },

    buildMatch: function () {
        var me = matchIdentity();
        game.matchOver = false;
        game.standings = [];
        game.timeLeftMs = null;
        game.timeLeftAt = null;
        window.__endButton = null;
        window.__matchEnd = null;
        applyTowerCosts();

        game.player = new Player('Commander', me && me.id);
        if (me) {
            game.player.name = me.name;
            game.player.clrName = me.clrName;
            game.player.spawn = me.spawn;
            game.player.clr = me.rgb || { r: 0, g: 0, b: 0 };
        }
        game.players = new PlayersManager();
        game.eventQueue = new EventManager();

        game.world.setBounds(0, 0, 3548, 2048);
        game.camera.y = 200;
        game.camera.x = 1020;
        if (game.player.spawn) focusOnSpawn(game.player.spawn);

        game.terrainRenderTexture = new Map(game, 3548, 2048, 'terrainBackground');
        game.gameBoardLayer = new GameBoardLayer(game);
        game.groundEffects = new GroundEffectsManager(game);
        game.units = new UnitsManager();
        game.airEffects = new AirEffectsManager(game);
        game.gameInputs = new GameInputs(abilities);
        createMatchHud();
        game.money = new moneyManager();
        game.matchDurationMs = window.matchInfo && window.matchInfo.durationMs;
        game.matchWinPercent = window.matchInfo && window.matchInfo.winPercent;
        layoutMatchChrome();

        game.campaignSettled = false;
        game.flagMarker = null;
        game.flagHeldMs = 0;
        game.flagHoldMs = window.campaignRun && window.campaignRun.map && window.campaignRun.map.flag
            ? window.campaignRun.map.flag.holdMs : 0;
        if (window.campaignRun) game.gameServer = new gameServer(createCampaignTransport(window.campaignRun));
        else game.gameServer = new gameServer();
    },

    update: function () {
        if (window.campaignRun) placeFlagMarker();
        if (game.eventQueue) game.eventQueue.update();
        if (game.gameInputs) game.gameInputs.update();
        if (game.units) game.units.update();
        if (game.money) game.money.update();
        updateMatchHud();
    },

    render: function () {
        if (!game.gameBoardLayer) return;
        game.gameBoardLayer.render();
    },

    shutdown: function () {
        if (game.gameBoardLayer && game.gameBoardLayer.censusInterval) {
            clearInterval(game.gameBoardLayer.censusInterval);
            game.gameBoardLayer.censusInterval = null;
        }
        if (game.gameServer && game.gameServer.ws) {
            var socket = game.gameServer.ws;
            game.gameServer.ws = null;
            socket.onclose = null;
            socket.onmessage = null;
            try { socket.close(); } catch (err) { /* already closed */ }
        }
    }
};

function bootPaint() {
    setGame(new Phaser.Game(window.innerWidth, window.innerHeight, Phaser.CANVAS, 'phaser_container'));
    game.state.add('Lobby', LobbyState);
    game.state.add('Campaign', CampaignState);
    game.state.add('Play', PlayState);
    game.state.start('Lobby');
    window.addEventListener('resize', resizeGame);
    connectLobby();
    setTimeout(function () { resizeReady = true; }, 400);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootPaint);
else bootPaint();
export { showNotice, playCue, flashPlacement, focusOnSpawn, showEndScreen, bootPaint };
