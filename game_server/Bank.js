"use strict";

var rules = require('./rules.js');

class Bank {
    constructor(censusResults) {
        this.accounts = [];
        this.censusResults = censusResults;
    }

    createAccount(player) {
        var account = new bankAccount(player);
        this.accounts.push(account);
        player.syncMoney(account.amount, account.rate);
        return account;
    }

    accountFor(player) {
        return this.accounts.find(function (account) { return account.player.id === player.id; });
    }

    balanceOf(player) {
        var account = this.accountFor(player);
        return account ? account.amount : 0;
    }

    trySpend(player, cost) {
        var account = this.accountFor(player);
        if (!account) return { ok: false, reason: 'no account' };
        if (typeof cost !== 'number' || !isFinite(cost) || cost < 0) {
            return { ok: false, reason: 'bad cost' };
        }
        if (account.amount < cost) {
            return { ok: false, reason: 'broke', amount: account.amount, rate: account.rate };
        }
        account.amount -= cost;
        return { ok: true, amount: account.amount, rate: account.rate };
    }

    removeAccount(player) {
        this.accounts = this.accounts.filter(function (account) {
            return account.player.id !== player.id;
        });
    }

    // rate is dollars per second. dtSeconds of 0 refreshes the rate without paying.
    updateBankAccounts(dtSeconds) {
        var dt = (typeof dtSeconds === 'number' && isFinite(dtSeconds) && dtSeconds > 0) ? dtSeconds : 0;
        var self = this;
        this.accounts.forEach(function (account) {
            var score = self.censusResults[account.player.clrName];
            var levelSum = (typeof score === 'number' && isFinite(score)) ? Math.max(0, score) : 0;
            var fullDistricts = levelSum / rules.FULL_DISTRICT_LEVEL;
            account.rate = fullDistricts * rules.INCOME_PER_DISTRICT_PER_SEC;
            account.amount += account.rate * dt;
        });
    }

    transmitBankStatements() {
        this.accounts.forEach(function (account) {
            account.player.syncMoney(account.amount, account.rate);
        });
    }
}

class bankAccount {
    constructor(player) {
        this.amount = rules.STARTING_MONEY;
        this.rate = 0;
        this.player = player;
    }
}

module.exports = Bank;
