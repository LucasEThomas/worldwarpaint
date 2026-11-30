"use strict";

// Practice opponent for a one-player match. A later single-player campaign
// can reuse this same server-side opponent for escalating enemies. It only
// builds sprinklers, only on paint it already owns, and only when it can pay.
var BOT_NAME = 'Practice Bot';
var FIRST_TICKS = 4;
var BETWEEN_TICKS = 8;
var MIN_SEPARATION = 96;
var SNAP = 32;

function snapCoord(value) {
    return SNAP + value - (value % SNAP);
}

function tooClose(units, x, y, ownerId) {
    for (var i = 0; i < units.length; i++) {
        var unit = units[i];
        if (unit.ownerId !== ownerId) continue;
        if (Math.abs(unit.x - x) < MIN_SEPARATION && Math.abs(unit.y - y) < MIN_SEPARATION) {
            return true;
        }
    }
    return false;
}

// Grid search outward from spawn. The first cell that is owned and not
// crowded is the next build. Null means wait for paint to spread.
function nextBuildSpot(game, player) {
    if (!player || !player.spawn) return null;
    var originX = snapCoord(player.spawn.x);
    var originY = snapCoord(player.spawn.y);
    var map = game.rules.MAP_PIXELS;
    for (var radius = 0; radius <= 12; radius++) {
        for (var dx = -radius; dx <= radius; dx++) {
            for (var dy = -radius; dy <= radius; dy++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
                var x = originX + dx * SNAP;
                var y = originY + dy * SNAP;
                if (x < 0 || y < 0 || x >= map || y >= map) continue;
                if (!game.censusData.playerOwns(x, y, player.clrName)) continue;
                if (tooClose(game.units, x, y, player.id)) continue;
                return { x: x, y: y };
            }
        }
    }
    return null;
}

function PracticeBot(game, player) {
    this.game = game;
    this.player = player;
    this.cooldown = FIRST_TICKS;
}

PracticeBot.prototype.tick = function () {
    if (!this.game.startedAt || this.game.state !== 'playing') return;
    this.cooldown -= 1;
    if (this.cooldown > 0) return;
    var cost = this.game.rules.TOWER_COSTS.sprinklerTower;
    if (this.game.bank.balanceOf(this.player) < cost) {
        this.cooldown = BETWEEN_TICKS;
        return;
    }
    var spot = nextBuildSpot(this.game, this.player);
    if (!spot) {
        this.cooldown = BETWEEN_TICKS;
        return;
    }
    var before = this.game.units.length;
    this.game.onNewTower(this.player, spot.x, spot.y, 'sprinklerTower');
    this.cooldown = this.game.units.length > before ? BETWEEN_TICKS : 4;
};

module.exports = {
    BOT_NAME: BOT_NAME,
    PracticeBot: PracticeBot,
    nextBuildSpot: nextBuildSpot
};
