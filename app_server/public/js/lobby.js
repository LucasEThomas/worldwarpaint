// Lobby state and the lobby socket. The socket stays up across matches.
var lobby = {
    ws: null,
    you: null,
    roster: [],
    rules: null,
    error: '',
    connected: false,
    boxes: {},
    startedMatchId: null
};
window.__lobby = lobby;

var lobbyUi = null;

function inLobby() {
    return typeof game !== 'undefined' && game.state && game.state.current === 'Lobby';
}

function sendLobby(payload) {
    if (lobby.ws && lobby.ws.readyState === 1) lobby.ws.send(JSON.stringify(payload));
}

function connectLobby() {
    openLobbySocket();
}

function setBetweenMatchesAd(visible) {
    var slot = document.getElementById('between-matches-ad');
    if (!slot) return;
    if (visible) slot.removeAttribute('hidden');
    else slot.setAttribute('hidden', '');
}

function openLobbySocket() {
    lobby.ws = new WebSocket(sameOriginWebSocket('/lobby'));
    lobby.ws.onopen = function () {
        lobby.connected = true;
        if (inLobby()) LobbyState.sync();
    };
    lobby.ws.onclose = function () {
        lobby.connected = false;
        if (inLobby()) LobbyState.sync();
    };
    lobby.ws.onmessage = function (message) {
        var data;
        try { data = JSON.parse(message.data); } catch (err) { return; }
        onLobbyMessage(data);
    };
}

function onLobbyMessage(data) {
    if (!data || !data.event) return;
    if (data.event === 'welcome') {
        lobby.you = data.you;
        lobby.roster = data.roster || [];
        lobby.rules = data.rules || null;
        var input = document.getElementById('nameInput');
        if (input && !input.dataset.touched) input.value = data.you.name || '';
        if (inLobby()) LobbyState.sync();
    } else if (data.event === 'roster') {
        lobby.roster = data.players || [];
        if (lobby.you) {
            var mine = lobby.roster.find(function (player) { return player.id === lobby.you.id; });
            if (mine) lobby.you = mine;
        }
        if (inLobby()) LobbyState.sync();
    } else if (data.event === 'error') {
        lobby.error = data.message || 'Something went wrong.';
        if (inLobby()) LobbyState.sync();
    } else if (data.event === 'startMatch') {
        if (lobby.startedMatchId === data.matchId && game.state.current === 'Play' && !game.matchOver) return;
        lobby.startedMatchId = data.matchId;
        lobby.error = '';
        window.matchInfo = data;
        window.matchInfo.youId = lobby.you ? lobby.you.id : null;
        game.state.start('Play');
    }
}

function rulesBlurb(matchRules) {
    if (!matchRules) return 'Connecting to the lobby…';
    var ms = matchRules.durationMs;
    var clock;
    if (ms >= 60000 && ms % 60000 === 0) clock = (ms / 60000) + ' min';
    else clock = Math.round(ms / 1000) + ' sec';
    var costs = matchRules.towerCosts || {};
    return 'First to own ' + matchRules.winPercent + '% of the map, or the most paint after ' + clock +
        '. Sprinkler $' + costs.sprinklerTower + ', sniper and healer $' + costs.sniperTower +
        '. You start with $' + matchRules.startingMoney + ', and the land you own pays income.';
}

function paintButton(bmd, label, fill) {
    var ctx = bmd.ctx;
    ctx.clearRect(0, 0, bmd.width, bmd.height);
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, bmd.width, bmd.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bmd.width / 2, bmd.height / 2);
    bmd.dirty = true;
}

function paintSwatch(bmd, hex, selected) {
    var ctx = bmd.ctx;
    ctx.clearRect(0, 0, bmd.width, bmd.height);
    ctx.fillStyle = selected ? '#f2d48a' : '#0e1520';
    ctx.fillRect(0, 0, bmd.width, bmd.height);
    ctx.fillStyle = hex;
    ctx.fillRect(4, 4, bmd.width - 8, bmd.height - 8);
    bmd.dirty = true;
}

var LobbyState = {
    create: function () {
        game.stage.backgroundColor = '#14202b';
        game.stage.disableVisibilityChange = true;
        game.world.setBounds(0, 0, Math.max(game.width, 1), Math.max(game.height, 1));
        game.camera.x = 0;
        game.camera.y = 0;
        var input = document.getElementById('nameInput');
        if (input) input.style.display = 'block';
        setBetweenMatchesAd(true);
        this.layout();
    },

    shutdown: function () {
        setBetweenMatchesAd(false);
        var input = document.getElementById('nameInput');
        if (input) input.style.display = 'none';
        if (lobbyUi && lobbyUi.root) {
            lobbyUi.root.destroy(true);
            lobbyUi = null;
        }
    },

    layout: function () {
        if (lobbyUi && lobbyUi.root) lobbyUi.root.destroy(true);

        var w = game.width || window.innerWidth;
        var h = game.height || window.innerHeight;
        var cx = Math.round(w / 2);
        var top = Math.max(28, Math.round(h * 0.06));

        lobbyUi = { root: game.add.group(), swatches: {} };

        var title = game.add.text(cx, top, 'PAINT THE WORLD', {
            font: 'bold 42px Arial',
            fill: '#f2d48a'
        });
        title.anchor.setTo(0.5, 0);
        lobbyUi.root.add(title);

        var blurb = game.add.text(cx, top + 58, rulesBlurb(lobby.rules), {
            font: '16px Arial',
            fill: '#c5d4e4',
            align: 'center',
            wordWrap: true,
            wordWrapWidth: Math.min(720, w - 80)
        });
        blurb.anchor.setTo(0.5, 0);
        lobbyUi.root.add(blurb);
        lobbyUi.blurb = blurb;

        var nameY = top + 130;
        var nameLabel = game.add.text(cx - 250, nameY + 8, 'NAME', {
            font: 'bold 14px Arial',
            fill: '#8ea0b5'
        });
        lobbyUi.root.add(nameLabel);

        lobby.boxes.nameInput = { x: cx - 190, y: nameY, w: 440, h: 36 };
        this.positionNameInput();

        var colors = (typeof PaintColors !== 'undefined') ? PaintColors.COLORS : [];
        var sw = 48;
        var gap = 10;
        var rowW = colors.length * sw + (colors.length - 1) * gap;
        var colorX = Math.round(cx - rowW / 2);
        var colorY = nameY + 62;
        lobby.boxes.colors = {};
        colors.forEach(function (color, index) {
            var x = colorX + index * (sw + gap);
            var bmd = game.add.bitmapData(sw, sw);
            paintSwatch(bmd, color.hex, lobby.you && lobby.you.clrName === color.name);
            var sprite = bmd.addToWorld(x, colorY);
            sprite.inputEnabled = true;
            sprite.input.useHandCursor = true;
            sprite.events.onInputDown.add(function () { pickColor(color.name); });
            lobbyUi.root.add(sprite);
            lobbyUi.swatches[color.name] = { sprite: sprite, bmd: bmd, hex: color.hex };
            lobby.boxes.colors[color.name] = { x: x, y: colorY, w: sw, h: sw };
        });

        var buttonY = colorY + 74;
        var buttonW = 200;
        var buttonH = 48;
        lobby.boxes.ready = { x: cx - buttonW - 12, y: buttonY, w: buttonW, h: buttonH };
        lobby.boxes.start = { x: cx + 12, y: buttonY, w: buttonW, h: buttonH };

        lobbyUi.readyBmd = game.add.bitmapData(buttonW, buttonH);
        paintButton(lobbyUi.readyBmd, 'READY', '#2f6fed');
        lobbyUi.readySprite = lobbyUi.readyBmd.addToWorld(lobby.boxes.ready.x, lobby.boxes.ready.y);
        lobbyUi.readySprite.inputEnabled = true;
        lobbyUi.readySprite.input.useHandCursor = true;
        lobbyUi.readySprite.events.onInputDown.add(toggleReady);
        lobbyUi.root.add(lobbyUi.readySprite);

        lobbyUi.startBmd = game.add.bitmapData(buttonW, buttonH);
        paintButton(lobbyUi.startBmd, 'START GAME', '#d3542f');
        lobbyUi.startSprite = lobbyUi.startBmd.addToWorld(lobby.boxes.start.x, lobby.boxes.start.y);
        lobbyUi.startSprite.inputEnabled = true;
        lobbyUi.startSprite.input.useHandCursor = true;
        lobbyUi.startSprite.events.onInputDown.add(requestStart);
        lobbyUi.root.add(lobbyUi.startSprite);

        lobbyUi.listHeader = game.add.text(cx, buttonY + 72, 'PLAYERS', {
            font: 'bold 14px Arial',
            fill: '#8ea0b5'
        });
        lobbyUi.listHeader.anchor.setTo(0.5, 0);
        lobbyUi.root.add(lobbyUi.listHeader);

        lobbyUi.list = game.add.group();
        lobbyUi.root.add(lobbyUi.list);
        lobby.boxes.listX = cx - 250;
        lobby.boxes.listY = buttonY + 98;

        lobbyUi.status = game.add.text(cx, Math.min(h - 36, lobby.boxes.listY + 8 * 32 + 12), '', {
            font: '16px Arial',
            fill: '#e7eef6',
            align: 'center',
            wordWrap: true,
            wordWrapWidth: Math.min(680, w - 40)
        });
        lobbyUi.status.anchor.setTo(0.5, 0);
        lobbyUi.root.add(lobbyUi.status);

        this.sync();
    },

    positionNameInput: function () {
        var input = document.getElementById('nameInput');
        var box = lobby.boxes.nameInput;
        if (!input || !box || !game.canvas) return;
        var rect = game.canvas.getBoundingClientRect();
        input.style.display = inLobby() ? 'block' : 'none';
        input.style.left = (rect.left + box.x) + 'px';
        input.style.top = (rect.top + box.y) + 'px';
        input.style.width = box.w + 'px';
        input.style.height = box.h + 'px';
    },

    sync: function () {
        if (!lobbyUi) return;
        if (lobbyUi.blurb) lobbyUi.blurb.text = rulesBlurb(lobby.rules);

        var readyLabel = (lobby.you && lobby.you.ready) ? 'CANCEL' : 'READY';
        var readyFill = (lobby.you && lobby.you.ready) ? '#1e8c4a' : '#2f6fed';
        if (lobbyUi.readyBmd) paintButton(lobbyUi.readyBmd, readyLabel, readyFill);

        Object.keys(lobbyUi.swatches).forEach(function (name) {
            var swatch = lobbyUi.swatches[name];
            paintSwatch(swatch.bmd, swatch.hex, !!(lobby.you && lobby.you.clrName === name));
        });

        lobbyUi.list.removeAll(true);
        var rows = lobby.roster || [];
        if (lobbyUi.listHeader) lobbyUi.listHeader.text = 'PLAYERS (' + rows.length + ')';
        rows.forEach(function (player, index) {
            var y = lobby.boxes.listY + index * 30;
            var swatch = game.add.graphics(lobby.boxes.listX, y + 3);
            var hex = player.clr || '#888888';
            swatch.beginFill(parseInt(String(hex).replace('#', ''), 16));
            swatch.drawRect(0, 0, 16, 16);
            swatch.endFill();
            lobbyUi.list.add(swatch);

            var mine = lobby.you && player.id === lobby.you.id;
            var line = player.name + '   ' + player.clrName +
                (player.ready ? '   READY' : '   not ready') +
                (player.host ? '   HOST' : '');
            var text = game.add.text(lobby.boxes.listX + 26, y, line, {
                font: '18px Arial',
                fill: mine ? '#ffe08a' : '#e8eef7'
            });
            lobbyUi.list.add(text);
        });

        var status = lobby.error;
        var fill = '#ff8d7a';
        if (!status) {
            fill = '#9fb0c3';
            if (!lobby.connected) status = 'Connecting to the lobby…';
            else if (lobby.you && lobby.you.host) status = 'You are the host. START GAME pulls everyone into the match.';
            else status = 'Ready up. Anyone can start once every player is ready.';
        }
        if (lobbyUi.status) {
            lobbyUi.status.text = status;
            lobbyUi.status.fill = fill;
            lobbyUi.status.y = lobby.boxes.listY + Math.max(rows.length, 1) * 30 + 16;
        }
        this.positionNameInput();
    }
};

function pickColor(name) {
    if (!lobby.you || lobby.you.clrName === name) return;
    lobby.you.clrName = name;
    lobby.error = '';
    var input = document.getElementById('nameInput');
    sendLobby({ event: 'setProfile', name: input ? input.value : lobby.you.name, clrName: name });
    if (inLobby()) LobbyState.sync();
}

function toggleReady() {
    if (!lobby.you) return;
    lobby.you.ready = !lobby.you.ready;
    lobby.error = '';
    var input = document.getElementById('nameInput');
    if (input && input.value && input.value !== lobby.you.name) {
        sendLobby({ event: 'setProfile', name: input.value, clrName: lobby.you.clrName });
    }
    sendLobby({ event: 'setReady', ready: lobby.you.ready });
    if (inLobby()) LobbyState.sync();
}

function requestStart() {
    if (!lobby.you) return;
    lobby.error = '';
    var input = document.getElementById('nameInput');
    if (input) {
        sendLobby({ event: 'setProfile', name: input.value, clrName: lobby.you.clrName });
    }
    sendLobby({ event: 'startMatch' });
    if (inLobby()) LobbyState.sync();
}

function bindNameInput() {
    var input = document.getElementById('nameInput');
    if (!input || input.dataset.bound) return;
    input.dataset.bound = '1';
    var timer = null;
    input.addEventListener('input', function () {
        input.dataset.touched = '1';
        if (!lobby.you) return;
        clearTimeout(timer);
        timer = setTimeout(function () {
            sendLobby({
                event: 'setProfile',
                name: input.value,
                clrName: lobby.you ? lobby.you.clrName : undefined
            });
        }, 180);
    });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindNameInput);
else bindNameInput();
