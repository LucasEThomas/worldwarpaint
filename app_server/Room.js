"use strict";
var crypto = require('crypto');
var Player = require('./Player.js');
var PaintColors = require('../shared/colors.js');
var rules = require('../shared/sim/rules.js').rules;

class Room {
    constructor(options) {
        options = options || {};
        this.players = [];
        this.hostId = null;
        this.joinCount = 0;
        this.onStartMatch = options.onStartMatch || function () {
            return { ok: false, error: 'Match start is not configured.' };
        };
        this.maxPlayers = options.maxPlayers || rules.MAX_PLAYERS;
    }

    addConnection(ws) {
        if (this.players.length >= this.maxPlayers) {
            if (ws && ws.readyState === 1) {
                ws.send(JSON.stringify({ event: 'error', message: 'The lobby is full (8 players, one color each).' }));
                ws.close();
            }
            return null;
        }

        var self = this;
        var player = new Player(crypto.randomUUID(), ws, {
            onProfile: function (current, data) { self.setProfile(current, data); },
            onReady: function (current, data) { self.setReady(current, data); },
            onStart: function (current) { self.requestStart(current); },
            onRefresh: function (current) { self.sendWelcome(current); },
            onDisconnect: function (current) { self.playerDisconnected(current.id); }
        });

        this.joinCount += 1;
        player.name = 'Painter ' + this.joinCount;
        player.clrName = PaintColors.firstFree(this.players.map(function (current) { return current.clrName; }));
        player.clr = PaintColors.byName[player.clrName].hex;
        player.ready = false;
        if (!this.hostId) this.hostId = player.id;
        this.players.push(player);
        this.sendWelcome(player);
        this.broadcastRoster();
        return player;
    }

    view(player) {
        return {
            id: player.id,
            name: player.name,
            clr: player.clr,
            clrName: player.clrName,
            ready: !!player.ready,
            host: player.id === this.hostId
        };
    }

    roster() {
        var self = this;
        return this.players.map(function (player) { return self.view(player); });
    }

    rulesPayload() {
        return {
            durationMs: rules.MATCH_DURATION_MS,
            winPercent: rules.WIN_TERRITORY_PERCENT,
            startingMoney: rules.STARTING_MONEY,
            towerCosts: rules.TOWER_COSTS,
            maxPlayers: this.maxPlayers
        };
    }

    sendWelcome(player) {
        player.sendEvent({
            event: 'welcome',
            you: this.view(player),
            roster: this.roster(),
            rules: this.rulesPayload()
        });
    }

    broadcastRoster() {
        var payload = { event: 'roster', players: this.roster() };
        this.players.forEach(function (player) { player.sendEvent(payload); });
    }

    broadcast(payload) {
        this.players.forEach(function (player) { player.sendEvent(payload); });
    }

    setProfile(player, data) {
        if (!player) return;
        if (typeof data.name === 'string') {
            var name = data.name.trim().slice(0, 16);
            if (name) player.name = name;
        }
        if (typeof data.clrName === 'string') {
            var wanted = data.clrName.toLowerCase();
            if (PaintColors.byName[wanted]) {
                var taken = this.players.some(function (other) {
                    return other !== player && other.clrName === wanted;
                });
                if (taken && player.clrName !== wanted) {
                    player.sendEvent({ event: 'error', message: 'That color is already taken.' });
                } else {
                    player.clrName = wanted;
                    player.clr = PaintColors.byName[wanted].hex;
                }
            }
        }
        this.broadcastRoster();
    }

    setReady(player, data) {
        if (!player) return;
        player.ready = !!data.ready;
        this.broadcastRoster();
    }

    canStart(player) {
        if (!player || this.players.length < 1) {
            return { ok: false, error: 'Nobody is here.' };
        }
        if (player.id === this.hostId) return { ok: true };
        var allReady = this.players.every(function (current) { return current.ready; });
        if (!allReady) {
            return { ok: false, error: 'Only the host can start until everyone is ready.' };
        }
        return { ok: true };
    }

    requestStart(player) {
        var check = this.canStart(player);
        if (!check.ok) {
            player.sendEvent({ event: 'error', message: check.error });
            return check;
        }
        var roster = this.players.map(function (current) {
            return { id: current.id, name: current.name, clrName: current.clrName };
        });
        var result = this.onStartMatch(roster);
        var self = this;
        if (result && typeof result.then === 'function') {
            result.then(function (resolved) {
                self.finishStart(player, resolved);
            }).catch(function () {
                player.sendEvent({ event: 'error', message: 'Could not start the match.' });
            });
            return { ok: true, pending: true };
        }
        return this.finishStart(player, result);
    }

    finishStart(player, result) {
        if (!result || !result.ok) {
            var message = (result && result.error) || 'Could not start the match.';
            if (player) player.sendEvent({ event: 'error', message: message });
            return { ok: false, error: message };
        }
        this.players.forEach(function (current) { current.ready = false; });
        this.broadcast({
            event: 'startMatch',
            matchId: result.matchId,
            players: result.players,
            durationMs: result.durationMs,
            winPercent: result.winPercent,
            towerCosts: result.towerCosts,
            startingMoney: result.startingMoney
        });
        this.broadcastRoster();
        return result;
    }

    playerDisconnected(playerId) {
        this.players = this.players.filter(function (player) { return player.id !== playerId; });
        if (this.hostId === playerId) {
            this.hostId = this.players.length ? this.players[0].id : null;
        }
        this.broadcastRoster();
    }
}

module.exports = Room;
