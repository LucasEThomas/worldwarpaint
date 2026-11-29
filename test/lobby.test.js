"use strict";
const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const Room = require('../app_server/Room.js');

function fakeSocket() {
    return {
        OPEN: 1,
        readyState: 1,
        sent: [],
        handlers: {},
        on: function (event, fn) { this.handlers[event] = fn; },
        send: function (data) { this.sent.push(JSON.parse(data)); },
        close: function () {
            this.readyState = 3;
            if (this.handlers.close) this.handlers.close();
        }
    };
}

function messages(ws, event) {
    return ws.sent.filter(function (msg) { return msg.event === event; });
}

function lastRoster(ws) {
    var lists = messages(ws, 'roster');
    return lists[lists.length - 1].players;
}

describe('lobby', function () {
    it('tracks only connected players, and keeps the name and a distinct color', function () {
        var room = new Room({ onStartMatch: function () { return { ok: false }; } });
        var ada = fakeSocket();
        var bea = fakeSocket();
        var adaPlayer = room.addConnection(ada);
        var beaPlayer = room.addConnection(bea);

        assert.equal(room.players.length, 2);
        assert.equal(adaPlayer.name, 'Painter 1');
        assert.notEqual(adaPlayer.clrName, beaPlayer.clrName);

        ada.handlers.message(Buffer.from(JSON.stringify({
            event: 'setProfile',
            name: 'Ada',
            clrName: 'blue'
        })));
        bea.handlers.message(Buffer.from(JSON.stringify({
            event: 'setProfile',
            name: 'Bea',
            clrName: 'blue'
        })));

        assert.equal(adaPlayer.name, 'Ada');
        assert.equal(adaPlayer.clrName, 'blue');
        assert.equal(adaPlayer.id.length > 8, true);
        assert.notEqual(beaPlayer.clrName, 'blue');
        var errors = messages(bea, 'error');
        assert.equal(errors[errors.length - 1].message, 'That color is already taken.');

        var roster = lastRoster(ada);
        assert.equal(roster.length, 2);
        assert.equal(roster[0].name, 'Ada');
        assert.equal(roster[0].host, true);
        assert.equal(roster[1].name, 'Bea');
    });

    it('lets the host start, and lets anyone start once every player is ready', function () {
        var started = [];
        var room = new Room({
            onStartMatch: function (roster) {
                started.push(roster);
                return {
                    ok: true,
                    matchId: 'match-1',
                    players: roster,
                    durationMs: 600000,
                    winPercent: 30
                };
            }
        });
        var hostSocket = fakeSocket();
        var otherSocket = fakeSocket();
        var host = room.addConnection(hostSocket);
        var other = room.addConnection(otherSocket);

        otherSocket.handlers.message(Buffer.from(JSON.stringify({ event: 'startMatch' })));
        assert.equal(started.length, 0);
        var denied = messages(otherSocket, 'error').pop();
        assert.match(denied.message, /host/);

        hostSocket.handlers.message(Buffer.from(JSON.stringify({ event: 'startMatch' })));
        assert.equal(started.length, 1);
        assert.equal(started[0][0].id, host.id);
        assert.equal(started[0][0].name, host.name);
        assert.equal(started[0][1].clrName, other.clrName);
        assert.equal(messages(otherSocket, 'startMatch').length, 1);
        assert.equal(host.ready, false);

        other.ready = false;
        host.ready = false;
        otherSocket.handlers.message(Buffer.from(JSON.stringify({ event: 'setReady', ready: true })));
        hostSocket.handlers.message(Buffer.from(JSON.stringify({ event: 'setReady', ready: true })));
        assert.equal(other.ready, true);
        otherSocket.handlers.message(Buffer.from(JSON.stringify({ event: 'startMatch' })));
        assert.equal(started.length, 2);
    });

    it('removes a disconnected player and passes the host along', function () {
        var room = new Room({ onStartMatch: function () { return { ok: false }; } });
        var hostSocket = fakeSocket();
        var otherSocket = fakeSocket();
        var host = room.addConnection(hostSocket);
        var other = room.addConnection(otherSocket);
        hostSocket.close();
        assert.equal(room.players.length, 1);
        assert.equal(room.hostId, other.id);
        assert.equal(lastRoster(otherSocket).length, 1);
        assert.equal(lastRoster(otherSocket)[0].host, true);
    });
});
