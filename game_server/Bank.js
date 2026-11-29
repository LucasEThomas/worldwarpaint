"use strict";

// Sprinkler towers cost 45; sniper and healer cost 90. Income from owned
// land starts at 0, so a new account needs a grant or the player cannot build.
var STARTING_MONEY = 100;

class Bank {
    constructor(censusResults) {
        this.accounts = [];
        this.censusResults = censusResults;
    }
    createAccount(player) {
        let newAccount = new bankAccount(player)
        this.accounts.push(newAccount);
        player.syncMoney(newAccount.amount, newAccount.rate);
    }
    updateBankAccounts() {
        this.accounts.forEach((nAcnt) => {
            var score = this.censusResults[nAcnt.player.clrName];
            nAcnt.rate = (typeof score === 'number' && isFinite(score)) ? score : 0;
            nAcnt.amount += nAcnt.rate;
        });
    }
    transmitBankStatements() {
        this.accounts.forEach((nAccount, n) => {
            nAccount.player.syncMoney(nAccount.amount, nAccount.rate);
        });
    }
}
class bankAccount {
    constructor(player) {
        this.amount = STARTING_MONEY;
        this.rate = 0;
        this.player = player;
    }
}

module.exports = Bank;