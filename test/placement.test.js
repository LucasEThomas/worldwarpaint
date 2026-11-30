"use strict";
const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const Game = require('../shared/sim/Game.js').Game;
const rules = require('../shared/sim/rules.js').rules;

function fakeSocket() {
    return {
        OPEN: 1,
        readyState: 1,
        sent: [],
        handlers: {},
        on: function (event, fn) {
            this.handlers[event] = this.handlers[event] || [];
            this.handlers[event].push(fn);
        },
        send: function (data) { this.sent.push(JSON.parse(data)); },
        close: function () {
            this.readyState = 3;
            (this.handlers.close || []).forEach(function (fn) { fn(); });
        }
    };
}

describe('authoritative placement', function () {
    it('debits a tower on your paint and rejects one off your color', function () {
        var game = new Game();
        try {
            var started = game.begin([{ id: 'ada', name: 'Ada', clrName: 'blue' }]);
            assert.equal(started.ok, true);
            var ws = fakeSocket();
            var player = game.bindSocket(ws, 'ada');
            player.messageRxvd({ event: 'initsyncClient', playerID: 'ada' });

            var before = game.bank.balanceOf(player);
            assert.ok(before >= rules.TOWER_COSTS.sprinklerTower);
            assert.ok(player.spawn);
            game.onNewTower(player, player.spawn.x, player.spawn.y, 'sprinklerTower', 'not-the-server');
            assert.equal(game.units.length, 1);
            assert.equal(game.units[0].ownerId, 'ada');
            assert.equal(game.bank.balanceOf(player), before - rules.TOWER_COSTS.sprinklerTower);

            game.onNewTower(player, 8, 8, 'sprinklerTower');
            assert.equal(game.units.length, 1);
            assert.equal(game.bank.balanceOf(player), before - rules.TOWER_COSTS.sprinklerTower);

            var rejected = ws.sent.filter(function (msg) { return msg.event === 'actionRejected'; });
            assert.ok(rejected.length >= 1);
        } finally {
            game.dispose();
        }
    });
});
