"use strict";
const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const Game = require('../shared/sim/Game.js').Game;
const { nextBuildSpot } = require('../shared/sim/Bot.js');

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

describe('practice bot', function () {
    it('joins a one-player match, paints a base, and builds on its own color', function () {
        var game = new Game();
        try {
            var started = game.begin([{ id: 'ada', name: 'Ada', clrName: 'blue' }]);
            assert.equal(started.ok, true);
            assert.equal(started.players.length, 2);
            var botSlot = started.players.find(function (player) { return player.bot; });
            var adaSlot = started.players.find(function (player) { return player.id === 'ada'; });
            assert.equal(botSlot.name, 'Practice Bot');
            assert.notEqual(botSlot.clrName, adaSlot.clrName);
            assert.equal(String(botSlot.id).indexOf('bot-'), 0);

            var ws = fakeSocket();
            assert.equal(game.bindSocket(ws, botSlot.id), null);
            var ada = game.bindSocket(ws, 'ada');
            ada.messageRxvd({ event: 'initsyncClient', playerID: 'ada' });

            var bot = game.players.find(function (player) { return player.isBot; });
            assert.ok(bot);
            assert.equal(bot.clrName, botSlot.clrName);
            assert.equal(game.censusData.playerOwns(bot.spawn.x, bot.spawn.y, bot.clrName), true);
            assert.ok(game.bank.balanceOf(bot) >= game.rules.TOWER_COSTS.sprinklerTower);

            var init = ws.sent.find(function (message) { return message.event === 'initsyncServer'; });
            assert.ok(init.players.some(function (player) { return player.id === bot.id; }));
            var paint = ws.sent.find(function (message) {
                return message.event === 'scheduleEvents' && message.schedule.some(function (bucket) {
                    return Array.isArray(bucket) && bucket.some(function (event) {
                        return event && event.type === 'manualSplatter' && event.ownerId === bot.id;
                    });
                });
            });
            assert.ok(paint, 'the human client is sent the bot opening paint');

            var spot = nextBuildSpot(game, bot);
            assert.ok(spot);
            assert.equal(game.censusData.playerOwns(spot.x, spot.y, bot.clrName), true);
            var before = game.units.length;
            game.onNewTower(bot, 8, 8, 'sprinklerTower');
            assert.equal(game.units.length, before);

            game.bots[0].cooldown = 0;
            game.gameLoop();
            var built = game.units.filter(function (unit) { return unit.ownerId === bot.id; });
            assert.equal(built.length, 1);
            assert.equal(built[0].type, 'sprinklerTower');
            assert.equal(game.censusData.playerOwns(built[0].x, built[0].y, bot.clrName), true);
            assert.ok(game.bank.balanceOf(bot) < game.rules.STARTING_MONEY);

            ws.close();
            assert.equal(game.state, 'ended');
        } finally {
            game.dispose();
        }
    });

    it('stays out of a match that already has two players', function () {
        var game = new Game();
        try {
            var started = game.begin([
                { id: 'ada', name: 'Ada', clrName: 'blue' },
                { id: 'bea', name: 'Bea', clrName: 'red' }
            ]);
            assert.equal(started.players.length, 2);
            assert.equal(started.players.some(function (player) { return player.bot; }), false);
            assert.equal(game.bots.length, 0);
        } finally {
            game.dispose();
        }
    });
});
