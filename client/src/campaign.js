import { game } from './state.js';
import { setBetweenMatchesAd } from './lobby.js';
import { Game } from '../../shared/sim/Game.js';
import {
    campaignMaps,
    mapUnlocked,
    normalizeSave,
    settleRun,
    campaignHintText
} from '../../shared/sim/campaign.js';

var SAVE_KEY = 'wwp-campaign';

export function readCampaignSave() {
    try {
        var raw = window.localStorage.getItem(SAVE_KEY);
        return normalizeSave(raw ? JSON.parse(raw) : null);
    } catch (err) {
        return normalizeSave(null);
    }
}

export function writeCampaignSave(save) {
    try {
        window.localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch (err) { /* private mode still plays the run */ }
}

export function campaignHintTextForRun(run, towersPlaced) {
    return campaignHintText(run && run.map, towersPlaced);
}

export { campaignHintText };

var CLIENT_EVENTS = {
    initsyncClient: 1,
    'new tower': 1,
    'destroy tower': 1,
    'census vote': 1,
    'manual splatter': 1,
    'unit destination': 1,
    'tower destination': 1
};

export function createCampaignTransport(run) {
    var you = window.matchInfo.players[0];
    var map = run.map;
    var sim = new Game();
    var started = sim.begin([{
        id: you.id,
        name: you.name,
        clrName: you.clrName,
        spawn: map.spawn
    }], {
        practiceBot: map.practiceBot !== false,
        campaignMap: map,
        youId: you.id,
        rules: {
            WIN_TERRITORY_PERCENT: map.goalPercent || 100,
            MATCH_DURATION_MS: map.durationMs,
            OBJECTIVE: map.objective
        }
    });
    if (!started.ok) {
        sim.dispose();
        throw new Error(started.error || 'Could not start the campaign map.');
    }
    var transport = {
        readyState: 1,
        OPEN: 1,
        onmessage: null,
        onclose: null,
        sim: sim,
        player: null,
        on: function (event, fn) {
            if (event === 'close') this.onclose = fn;
        },
        send: function (raw) {
            var msg = JSON.parse(raw);
            if (CLIENT_EVENTS[msg.event]) {
                if (this.player) this.player.messageRxvd(msg);
            } else if (this.onmessage) {
                this.onmessage({ data: raw });
            }
        },
        close: function () {
            this.readyState = 3;
            sim.dispose();
            if (this.onclose) this.onclose();
        },
        start: function () {
            this.player = sim.bindSocket(this, you.id);
        }
    };
    run.transport = transport;
    return transport;
}

function closeCampaignSim() {
    var run = window.campaignRun;
    if (!run || !run.transport || !run.transport.close) return;
    var transport = run.transport;
    run.transport = null;
    try { transport.close(); } catch (err) { /* already stopped */ }
}

export function placeFlagMarker() {
    var run = window.campaignRun;
    if (!run || !run.map || !run.map.flag || !game || !game.iso || game.flagMarker) return;
    var flag = run.map.flag;
    var projected = game.iso.project({ x: flag.x, y: flag.y, z: 0 });
    var text = game.add.text(projected.x, projected.y - 28, 'FLAG', {
        font: 'bold 18px Arial',
        fill: '#f2d48a',
        stroke: '#000000',
        strokeThickness: 4
    });
    text.anchor.setTo(0.5, 1);
    game.flagMarker = text;
}

function paintCard(bmd, fill, label) {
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

export function openCampaign() {
    closeCampaignSim();
    window.campaignRun = null;
    game.state.start('Campaign');
}
window.openCampaign = openCampaign;

export function startCampaign(mapId) {
    var map = null;
    var maps = campaignMaps();
    for (var i = 0; i < maps.length; i++) if (maps[i].id === mapId) map = maps[i];
    if (!map) return;
    var save = readCampaignSave();
    if (!mapUnlocked(save, map.id)) return;
    closeCampaignSim();
    var you = (window.__lobby && window.__lobby.you) || { id: 'you', name: 'Painter', clrName: 'blue' };
    window.campaignRun = { map: map, youId: you.id };
    window.matchInfo = {
        youId: you.id,
        durationMs: map.durationMs,
        winPercent: map.goalPercent || 0,
        players: [{
            id: you.id,
            name: you.name || 'Painter',
            clrName: you.clrName || 'blue',
            spawn: map.spawn,
            rgb: null
        }]
    };
    game.state.start('Play');
}

export function showCampaignResult(data) {
    if (game.campaignSettled) return;
    game.campaignSettled = true;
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
    setBetweenMatchesAd(true);

    var map = window.campaignRun && window.campaignRun.map;
    var settled = settleRun(readCampaignSave(), map, !!data.won);
    writeCampaignSave(settled.save);

    var w = game.camera.width;
    var h = game.camera.height;
    var dim = game.add.graphics(0, 0);
    dim.fixedToCamera = true;
    dim.beginFill(0x070b10, 0.8);
    dim.drawRect(0, 0, w, h);
    dim.endFill();

    var cardW = Math.min(560, w - 32);
    var cardH = Math.min(420, h - 32);
    var cardX = Math.round((w - cardW) / 2);
    var cardY = Math.round((h - cardH) / 2);
    var card = game.add.graphics(0, 0);
    card.fixedToCamera = true;
    card.beginFill(0x1b2838, 1);
    card.drawRect(cardX, cardY, cardW, cardH);
    card.endFill();
    card.lineStyle(4, 0xf2d48a, 1);
    card.drawRect(cardX, cardY, cardW, cardH);

    var title = data.won ? (map.winTitle || 'Map clear') : (map.loseTitle || 'Not this time');
    var titleText = game.add.text(w / 2, cardY + 28, title, {
        font: 'bold 32px Arial',
        fill: data.won ? '#9dffb0' : '#ffb4a8',
        align: 'center',
        wordWrap: true,
        wordWrapWidth: cardW - 40
    });
    titleText.anchor.setTo(0.5, 0);
    titleText.fixedToCamera = true;

    var reason = data.won
        ? (data.reason === 'capture_flag' ? 'You held the flag.' : 'You hit the paint goal in time.')
        : 'The clock ran out first.';
    var reasonText = game.add.text(w / 2, cardY + 88, reason, {
        font: '16px Arial',
        fill: '#c5d4e4',
        align: 'center',
        wordWrap: true,
        wordWrapWidth: cardW - 48
    });
    reasonText.anchor.setTo(0.5, 0);
    reasonText.fixedToCamera = true;

    var bank = '+' + settled.pigment + ' pigment    bank ' + settled.save.pigment;
    var bankText = game.add.text(w / 2, cardY + 130, bank, {
        font: 'bold 20px Arial',
        fill: '#f2d48a'
    });
    bankText.anchor.setTo(0.5, 0);
    bankText.fixedToCamera = true;

    var extra = '';
    if (settled.unlocks.indexOf('stamp') !== -1) {
        extra = 'Stamp is unlocked. The workshop is still arguing about the ink.';
    }
    var extraText = game.add.text(w / 2, cardY + 168, extra, {
        font: '16px Arial',
        fill: '#e7eef6',
        align: 'center',
        wordWrap: true,
        wordWrapWidth: cardW - 48
    });
    extraText.anchor.setTo(0.5, 0);
    extraText.fixedToCamera = true;

    var maps = campaignMaps();
    var next = null;
    for (var i = 0; i < maps.length; i++) {
        if (maps[i].id === map.id && maps[i + 1] && mapUnlocked(settled.save, maps[i + 1].id)) next = maps[i + 1];
    }

    var buttons = [];
    function addButton(label, fill, x, y, action) {
        var bw = 200;
        var bh = 46;
        var bmd = game.add.bitmapData(bw, bh);
        paintCard(bmd, fill, label);
        var sprite = bmd.addToWorld(0, 0);
        sprite.fixedToCamera = true;
        sprite.cameraOffset.setTo(x, y);
        sprite.inputEnabled = true;
        sprite.input.useHandCursor = true;
        sprite.events.onInputDown.add(action);
        buttons.push({ x: x, y: y, w: bw, h: bh, label: label });
        return sprite;
    }

    var by = cardY + cardH - 70;
    if (next) {
        addButton('NEXT MAP', '#d3542f', Math.round(w / 2 - 210), by, function () { startCampaign(next.id); });
        addButton('LADDER', '#24507a', Math.round(w / 2 + 10), by, openCampaign);
    } else {
        addButton('LADDER', '#d3542f', Math.round((w - 200) / 2), by, openCampaign);
    }
    window.__campaignResult = {
        won: !!data.won,
        pigment: settled.pigment,
        bank: settled.save.pigment,
        unlocks: settled.unlocks,
        mapId: map.id
    };
    window.__campaignButtons = buttons;
}
window.showCampaignResult = showCampaignResult;

export var CampaignState = {
    create: function () {
        game.stage.backgroundColor = '#14202b';
        game.stage.disableVisibilityChange = true;
        game.world.setBounds(0, 0, Math.max(game.width, 1), Math.max(game.height, 1));
        game.camera.x = 0;
        game.camera.y = 0;
        setBetweenMatchesAd(true);
        this.layout();
    },
    shutdown: function () {
        setBetweenMatchesAd(false);
        if (this.root) this.root.destroy(true);
        this.root = null;
    },
    layout: function () {
        if (this.root) this.root.destroy(true);
        var save = readCampaignSave();
        var maps = campaignMaps();
        var w = game.width || window.innerWidth;
        var h = game.height || window.innerHeight;
        var cx = Math.round(w / 2);
        this.root = game.add.group();

        var title = game.add.text(cx, 36, 'CAMPAIGN', { font: 'bold 42px Arial', fill: '#f2d48a' });
        title.anchor.setTo(0.5, 0);
        this.root.add(title);

        var pigment = game.add.text(cx, 92, 'Pigment ' + save.pigment + '    the goo you keep between maps', {
            font: '16px Arial',
            fill: '#c5d4e4'
        });
        pigment.anchor.setTo(0.5, 0);
        this.root.add(pigment);

        var cards = [];
        var cardW = Math.min(640, w - 48);
        var cardH = 108;
        var top = 140;
        maps.forEach(function (map, index) {
            var unlocked = mapUnlocked(save, map.id);
            var y = top + index * (cardH + 16);
            var g = game.add.graphics(cx - cardW / 2, y);
            g.beginFill(unlocked ? 0x1b2838 : 0x121820, 1);
            g.drawRect(0, 0, cardW, cardH);
            g.endFill();
            g.lineStyle(3, map.cleared || save.cleared[map.id] ? 0x9dffb0 : 0xf2d48a, unlocked ? 1 : 0.35);
            g.drawRect(0, 0, cardW, cardH);
            this.root.add(g);

            var heading = (save.cleared[map.id] ? 'CLEARED  ' : '') + map.name;
            var head = game.add.text(cx - cardW / 2 + 18, y + 14, heading, {
                font: 'bold 22px Arial',
                fill: unlocked ? '#f4f7fb' : '#6d7c8d'
            });
            this.root.add(head);
            var body = game.add.text(cx - cardW / 2 + 18, y + 46, unlocked ? map.blurb : 'Clear the previous map to unstick this one.', {
                font: '15px Arial',
                fill: '#c5d4e4',
                wordWrap: true,
                wordWrapWidth: cardW - 160
            });
            this.root.add(body);
            var reward = map.reward.pigment + ' pigment' + (map.reward.unlocks ? ' + Stamp' : '');
            var pay = game.add.text(cx + cardW / 2 - 18, y + 16, reward, {
                font: 'bold 14px Arial',
                fill: '#f2d48a'
            });
            pay.anchor.setTo(1, 0);
            this.root.add(pay);

            if (unlocked) {
                g.inputEnabled = true;
                g.hitArea = new Phaser.Rectangle(0, 0, cardW, cardH);
                g.input.useHandCursor = true;
                g.events.onInputDown.add(function () { startCampaign(map.id); });
            }
            cards.push({ id: map.id, x: cx - cardW / 2, y: y, w: cardW, h: cardH, unlocked: unlocked });
        }, this);

        var back = game.add.bitmapData(200, 44);
        paintCard(back, '#24507a', 'BACK TO LOBBY');
        var backSprite = back.addToWorld(cx - 100, top + maps.length * (cardH + 16) + 8);
        backSprite.inputEnabled = true;
        backSprite.input.useHandCursor = true;
        backSprite.events.onInputDown.add(function () {
            window.campaignRun = null;
            game.state.start('Lobby');
        });
        this.root.add(backSprite);
        window.__campaignCards = cards;
        window.__campaignBack = { x: cx - 100, y: top + maps.length * (cardH + 16) + 8, w: 200, h: 44 };
        window.__campaignPigment = save.pigment;
    }
};
