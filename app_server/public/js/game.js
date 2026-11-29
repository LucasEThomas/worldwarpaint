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
    if (!costs || typeof abilities === 'undefined') return;
    var names = {
        'new sprinkler tower': 'sprinklerTower',
        'new sniper tower': 'sniperTower',
        'new healer tower': 'healerTower'
    };
    abilities.forEach(function (ability) {
        var key = names[ability.name];
        if (key && ability.onClickOptions && typeof costs[key] === 'number') {
            ability.onClickOptions.cost = costs[key];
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

function updateMatchHud() {
    if (!game.matchHud) return;
    var left = game.matchDurationMs || 0;
    if (game.timeLeftMs != null && game.timeLeftAt) {
        left = game.timeLeftMs - (Date.now() - game.timeLeftAt);
    } else if (game.matchEndsAt) {
        left = game.matchEndsAt - Date.now();
    }
    var mine = myStanding(game.standings);
    var leader = (game.standings || []).slice().sort(function (a, b) { return b.districts - a.districts; })[0];
    var mineText = mine ? (mine.percent.toFixed(1) + '%') : '0%';
    var leadText = leader ? (leader.name + ' ' + leader.percent.toFixed(1) + '%') : '—';
    game.matchHud.text = formatClock(left) + '    you ' + mineText + '    lead ' + leadText;
}

function showEndScreen(data) {
    game.matchOver = true;
    if (typeof setBetweenMatchesAd === 'function') setBetweenMatchesAd(true);
    if (game.gameInputs && game.gameInputs.abilityCursor) {
        game.gameInputs.abilityCursor.destroy();
        game.gameInputs.abilityCursor = null;
    }

    var w = game.camera.width;
    var h = game.camera.height;
    var dim = game.add.graphics(0, 0);
    dim.fixedToCamera = true;
    dim.beginFill(0x070b10, 0.78);
    dim.drawRect(0, 0, w, h);
    dim.endFill();

    var cardW = Math.min(560, w - 40);
    var cardH = Math.min(460, h - 40);
    var cardX = Math.round((w - cardW) / 2);
    var cardY = Math.round((h - cardH) / 2);
    var card = game.add.graphics(0, 0);
    card.fixedToCamera = true;
    card.beginFill(0x1b2838, 1);
    card.drawRect(cardX, cardY, cardW, cardH);
    card.endFill();
    card.lineStyle(4, 0xf2d48a, 1);
    card.drawRect(cardX, cardY, cardW, cardH);

    var title;
    if (data.draw) title = 'DRAW';
    else if (data.reason === 'domination') title = (data.winner.name + ' paints the world').toUpperCase();
    else title = (data.winner ? data.winner.name : 'Someone') + ' holds the map';

    var titleText = game.add.text(w / 2, cardY + 28, title, {
        font: 'bold 28px Arial',
        fill: '#f2d48a',
        align: 'center',
        wordWrap: true,
        wordWrapWidth: cardW - 40
    });
    titleText.anchor.setTo(0.5, 0);
    titleText.fixedToCamera = true;

    var reason = data.reason === 'domination'
        ? 'First to ' + data.winPercent + '% of the map.'
        : 'Most paint when the clock ran out.';
    if (data.draw) reason = 'Even paint when the clock ran out.';
    var reasonText = game.add.text(w / 2, cardY + 78, reason, {
        font: '16px Arial',
        fill: '#c5d4e4',
        align: 'center',
        wordWrap: true,
        wordWrapWidth: cardW - 48
    });
    reasonText.anchor.setTo(0.5, 0);
    reasonText.fixedToCamera = true;

    var standings = (data.standings || []).slice().sort(function (a, b) { return b.districts - a.districts; });
    standings.forEach(function (row, index) {
        var line = (index + 1) + '.  ' + row.name + '   ' + row.clrName + '   ' + row.percent.toFixed(1) + '%';
        var text = game.add.text(w / 2, cardY + 120 + index * 26, line, {
            font: '18px Arial',
            fill: data.winner && row.id === data.winner.id ? '#ffe08a' : '#e8eef7'
        });
        text.anchor.setTo(0.5, 0);
        text.fixedToCamera = true;
    });

    var bw = 220;
    var bh = 48;
    var bx = Math.round((w - bw) / 2);
    var by = cardY + cardH - 72;
    var bmd = game.add.bitmapData(bw, bh);
    var ctx = bmd.ctx;
    ctx.fillStyle = '#d3542f';
    ctx.fillRect(0, 0, bw, bh);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BACK TO LOBBY', bw / 2, bh / 2);
    bmd.dirty = true;
    var button = bmd.addToWorld(0, 0);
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
        game.money = new moneyManager();

        game.matchHud = game.add.text(16, game.camera.height - 28, '', {
            font: '16px Arial',
            fill: '#ffffff',
            stroke: '#000000',
            strokeThickness: 3
        });
        game.matchHud.fixedToCamera = true;
        game.matchDurationMs = window.matchInfo && window.matchInfo.durationMs;
        game.matchWinPercent = window.matchInfo && window.matchInfo.winPercent;

        game.gameServer = new gameServer();
    },

    update: function () {
        if (game.eventQueue) game.eventQueue.update();
        if (game.gameInputs) game.gameInputs.update();
        if (game.units) game.units.update();
        if (game.money) game.money.update();
        updateMatchHud();
    },

    render: function () {
        if (!game.gameBoardLayer) return;
        var rect = new Phaser.Rectangle(game.camera.x + (game.camera.width / 2) - 160, game.camera.y + 12, 340, 30);
        game.debug.geom(rect, 'rgba(55,55,55,1)');
        game.debug.text('fps:' + (game.time.fps || '--') + ' x:' + Math.round(game.camera.x) + ' y:' + Math.round(game.camera.y), (game.camera.width / 2) - 150, 32);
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

var game;

function bootPaint() {
    game = new Phaser.Game(window.innerWidth, window.innerHeight, Phaser.CANVAS, 'phaser_container');
    game.state.add('Lobby', LobbyState);
    game.state.add('Play', PlayState);
    game.state.start('Lobby');
    window.addEventListener('resize', resizeGame);
    connectLobby();
    setTimeout(function () { resizeReady = true; }, 400);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootPaint);
else bootPaint();
