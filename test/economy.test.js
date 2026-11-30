"use strict";
const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const Bank = require('../shared/sim/Bank.js').Bank;
const rules = require('../shared/sim/rules.js').rules;

function fakePlayer(id, clrName) {
    return {
        id: id,
        clrName: clrName,
        packets: [],
        syncMoney: function (amount, rate) {
            this.packets.push({ amount: amount, rate: rate });
        }
    };
}

describe('economy', function () {
    it('starts with a grant, debits a tower, and rejects what the player cannot afford', function () {
        var scores = { blue: 0 };
        var bank = new Bank(scores);
        var player = fakePlayer('ada', 'blue');
        bank.createAccount(player);
        assert.equal(bank.balanceOf(player), rules.STARTING_MONEY);

        var spent = bank.trySpend(player, rules.TOWER_COSTS.sprinklerTower);
        assert.equal(spent.ok, true);
        assert.equal(spent.amount, rules.STARTING_MONEY - 45);

        var broke = bank.trySpend(player, 90);
        assert.equal(broke.ok, false);
        assert.equal(bank.balanceOf(player), rules.STARTING_MONEY - 45);
        assert.equal(bank.trySpend(player, rules.TOWER_COSTS.healerTower).ok, false);
    });

    it('pays income from owned paint and ignores a bad census score', function () {
        var scores = { blue: 255 * 4 };
        var bank = new Bank(scores);
        var player = fakePlayer('ada', 'blue');
        bank.createAccount(player);
        bank.updateBankAccounts(2);
        var expectedRate = 4 * rules.INCOME_PER_DISTRICT_PER_SEC;
        assert.equal(bank.accountFor(player).rate, expectedRate);
        assert.equal(bank.balanceOf(player), rules.STARTING_MONEY + expectedRate * 2);

        scores.blue = undefined;
        bank.updateBankAccounts(1);
        assert.equal(bank.accountFor(player).rate, 0);
        assert.equal(Number.isFinite(bank.balanceOf(player)), true);

        scores.blue = NaN;
        var before = bank.balanceOf(player);
        bank.updateBankAccounts(1);
        assert.equal(bank.balanceOf(player), before);
    });

    it('stops paying a player who has left', function () {
        var scores = { red: 255 };
        var bank = new Bank(scores);
        var player = fakePlayer('bea', 'red');
        bank.createAccount(player);
        bank.removeAccount(player);
        bank.updateBankAccounts(5);
        assert.equal(bank.accountFor(player), undefined);
        assert.equal(player.packets.length, 1);
    });
});
