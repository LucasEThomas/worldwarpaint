"use strict";

function readClientMessage(data) {
    try {
        var text = typeof data === 'string' ? data : (Buffer.isBuffer(data) ? data.toString('utf8') : String(data));
        var parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object') return null;
        return parsed;
    } catch (err) {
        return null;
    }
}

class Player {
    constructor(id, ws, hooks) {
        this.id = id;
        this.ws = ws;
        this.hooks = hooks || {};
        this.name = '';
        this.clr = '';
        this.clrName = '';
        this.ready = false;

        if (ws) {
            var self = this;
            ws.on('close', function () {
                if (self.hooks.onDisconnect) self.hooks.onDisconnect(self);
            });
            ws.on('message', function (data) {
                var message = readClientMessage(data);
                if (!message) {
                    console.warn('ignoring malformed lobby message');
                    return;
                }
                try {
                    self.messageRxvd(message);
                } catch (err) {
                    console.warn('error handling lobby message:', err && err.message);
                }
            });
        }
    }

    messageRxvd(data) {
        if (data.event === 'setProfile') {
            if (this.hooks.onProfile) this.hooks.onProfile(this, data);
        } else if (data.event === 'setReady') {
            if (this.hooks.onReady) this.hooks.onReady(this, data);
        } else if (data.event === 'startMatch') {
            if (this.hooks.onStart) this.hooks.onStart(this);
        } else if (data.event === 'refresh') {
            if (this.hooks.onRefresh) this.hooks.onRefresh(this);
        }
    }

    sendEvent(payload) {
        if (!this.ws || this.ws.readyState !== 1) return;
        this.ws.send(JSON.stringify(payload), function () { /* ignore a closed socket */ });
    }
}

module.exports = Player;
